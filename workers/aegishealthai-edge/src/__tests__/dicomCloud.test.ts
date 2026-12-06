import { describe, it, expect } from "vitest";
import {
  buildDicomOwnershipTransaction,
  buildHealthcareDicomBaseUrl,
  buildStowRsMultipartBody,
  extractBasicDicomMetadata,
  extractFirstInstanceFromDicomMetadata,
  extractStudyUidFromStowResponse,
  isValidDicomUid,
  parseOwnedDicomStudiesFromFhirBundle,
  summarizeDicomStudyMetadata,
  uint8ArrayToBase64,
  validateDicomPart10Bytes,
} from "../dicomCloud";

/** Builds a minimal valid Explicit-VR Little-Endian DICOM Part 10 byte buffer for tests. */
function makeMinimalDicomBytes(tags: Array<{ group: number; element: number; vr: string; value: string }>): Uint8Array {
  const chunks: Uint8Array[] = [];
  const preamble = new Uint8Array(132);
  preamble[128] = 0x44; // D
  preamble[129] = 0x49; // I
  preamble[130] = 0x43; // C
  preamble[131] = 0x4d; // M
  chunks.push(preamble);

  const enc = new TextEncoder();
  for (const tag of tags) {
    let valBytes = enc.encode(tag.value);
    if (valBytes.length % 2 === 1) {
      const padded = new Uint8Array(valBytes.length + 1);
      padded.set(valBytes);
      padded[valBytes.length] = tag.vr === "UI" ? 0x00 : 0x20;
      valBytes = padded;
    }
    const header = new Uint8Array(8);
    const dv = new DataView(header.buffer);
    dv.setUint16(0, tag.group, true);
    dv.setUint16(2, tag.element, true);
    header[4] = tag.vr.charCodeAt(0);
    header[5] = tag.vr.charCodeAt(1);
    dv.setUint16(6, valBytes.length, true);
    chunks.push(header, valBytes);
  }

  const total = chunks.reduce((acc, c) => acc + c.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

describe("Cloud Healthcare DICOM Store Helpers (dicomCloud)", () => {
  it("builds valid Mumbai Cloud Healthcare DICOMweb base URL and rejects traversal segments", () => {
    const url = buildHealthcareDicomBaseUrl(
      "aegis-health-app-90697",
      "asia-south1",
      "aegis-health-india",
      "aegis-dicom-store",
    );
    expect(url).toBe(
      "https://healthcare.googleapis.com/v1/projects/aegis-health-app-90697/locations/asia-south1/datasets/aegis-health-india/dicomStores/aegis-dicom-store/dicomWeb",
    );
    expect(() =>
      buildHealthcareDicomBaseUrl("aegis-health-app-90697", "asia-south1", "../evil", "store"),
    ).toThrow();
  });

  it("validates DICOM UID OID format strictly", () => {
    expect(isValidDicomUid("1.2.840.113619.2.55.3.604688119.868")).toBe(true);
    expect(isValidDicomUid("1.2.3/../../other")).toBe(false);
    expect(isValidDicomUid("not-a-uid")).toBe(false);
    expect(isValidDicomUid("1.".repeat(40) + "1")).toBe(false);
  });

  it("validates Part 10 DICM magic bytes and extracts non-PHI metadata safely", () => {
    expect(validateDicomPart10Bytes(new Uint8Array(100)).ok).toBe(false);
    const badMagic = new Uint8Array(140);
    expect(validateDicomPart10Bytes(badMagic).ok).toBe(false);

    const dcm = makeMinimalDicomBytes([
      { group: 0x0008, element: 0x0020, vr: "DA", value: "20261205" },
      { group: 0x0008, element: 0x0060, vr: "CS", value: "CR" },
      { group: 0x0008, element: 0x1030, vr: "LO", value: "CHEST PA VIEW" },
      { group: 0x0010, element: 0x0010, vr: "PN", value: "SENSITIVE^PATIENT" },
      { group: 0x0020, element: 0x000d, vr: "UI", value: "1.2.840.10008.5.1.4.1.1.1" },
    ]);

    expect(validateDicomPart10Bytes(dcm).ok).toBe(true);
    const meta = extractBasicDicomMetadata(dcm);
    expect(meta.studyInstanceUid).toBe("1.2.840.10008.5.1.4.1.1.1");
    expect(meta.modality).toBe("CR");
    expect(meta.studyDate).toBe("20261205");
    expect(meta.studyDescription).toBe("CHEST PA VIEW");
    expect(JSON.stringify(meta)).not.toContain("SENSITIVE");
  });

  it("encodes STOW-RS multipart/related payload and parses StudyInstanceUID from response", () => {
    const dcm = makeMinimalDicomBytes([
      { group: 0x0020, element: 0x000d, vr: "UI", value: "1.2.840.10008.1.2.1" },
    ]);
    const body = buildStowRsMultipartBody(dcm, "test-boundary");
    const textPrefix = new TextDecoder().decode(body.slice(0, 64));
    expect(textPrefix).toContain("--test-boundary\r\nContent-Type: application/dicom\r\n\r\n");

    const uid = extractStudyUidFromStowResponse({
      "00081199": {
        vr: "SQ",
        Value: [
          {
            "00081190": {
              vr: "UR",
              Value: [
                "https://healthcare.googleapis.com/v1/projects/p/locations/l/datasets/d/dicomStores/s/dicomWeb/studies/1.2.840.999.1/series/1.2/instances/1.3",
              ],
            },
          },
        ],
      },
    });
    expect(uid).toBe("1.2.840.999.1");
  });

  it("binds and filters tenant ownership strictly by Patient/{tenantPrefix}-self (zero-IDOR)", async () => {
    const tx = await buildDicomOwnershipTransaction({
      tenantPrefix: "u-abc1234567890def",
      patientId: "u-abc1234567890def-self",
      studyInstanceUid: "1.2.840.10008.5.1.4.1.1.1",
      modality: "DX",
      studyDate: "20261205",
      studyDescription: "PA Chest Radiograph",
      fileName: "chest_pa.dcm",
      uploadedAt: "2026-12-05T12:00:00.000Z",
    });

    const ownedDocRef = (tx.transactionBundle as { entry: Array<{ resource: Record<string, unknown> }> }).entry[1].resource;
    const foreignDocRef = {
      ...ownedDocRef,
      id: "u-other-dcm-999",
      subject: { reference: "Patient/u-other-self" },
    };

    const studies = parseOwnedDicomStudiesFromFhirBundle(
      {
        resourceType: "Bundle",
        entry: [{ resource: ownedDocRef }, { resource: foreignDocRef }],
      },
      "u-abc1234567890def-self",
    );

    expect(studies).toHaveLength(1);
    expect(studies[0].studyInstanceUid).toBe("1.2.840.10008.5.1.4.1.1.1");
    expect(studies[0].modality).toBe("DX");
    expect(studies[0].studyDate).toBe("2026-12-05");
  });

  it("summarizes DICOMweb metadata cleanly without echoing PHI", () => {
    const summary = summarizeDicomStudyMetadata([
      {
        "00080060": { vr: "CS", Value: ["CT"] },
        "00080020": { vr: "DA", Value: ["20261201"] },
        "00081030": { vr: "LO", Value: ["HRCT THORAX"] },
        "00180015": { vr: "CS", Value: ["CHEST"] },
        "00280010": { vr: "US", Value: [512] },
        "00280011": { vr: "US", Value: [512] },
        "00100010": { vr: "PN", Value: [{ Alphabetic: "PRIVATE^NAME" }] },
      },
    ]);
    expect(summary).toEqual({
      instanceCount: 1,
      modalities: ["CT"],
      studyDate: "20261201",
      studyDescription: "HRCT THORAX",
      bodyPartExamined: "CHEST",
      rows: 512,
      columns: 512,
    });
  });

  it("extracts first valid series & SOP UIDs for WADO-RS rendering and base64-encodes frames safely", () => {
    const inst = extractFirstInstanceFromDicomMetadata([
      {
        "0020000E": { vr: "UI", Value: ["1.2.840.10008.10.1"] },
        "00080018": { vr: "UI", Value: ["1.2.840.10008.10.2"] },
        "00080060": { vr: "CS", Value: ["CR"] },
      },
    ]);
    expect(inst).toEqual({
      seriesInstanceUid: "1.2.840.10008.10.1",
      sopInstanceUid: "1.2.840.10008.10.2",
      modality: "CR",
    });
    expect(extractFirstInstanceFromDicomMetadata([{ "0020000E": { vr: "UI", Value: ["bad"] } }])).toBeNull();

    const sample = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    expect(uint8ArrayToBase64(sample)).toBe("/9j/4AAQ");
  });
});
