import { isPlainObject } from "./payloadSecurity";

export const MAX_DICOM_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB
const SEGMENT_PATTERN = /^[a-zA-Z0-9._-]{1,64}$/;
const DICOM_UID_PATTERN = /^[0-9]+(\.[0-9]+){1,32}$/;
const DICOM_DOC_TYPE_SYSTEM = "https://aegishealthai.co.in/fhir/doc-type";
const DICOM_DOC_TYPE_CODE = "dicom-study";

export interface BasicDicomMetadata {
  studyInstanceUid?: string;
  seriesInstanceUid?: string;
  sopInstanceUid?: string;
  modality?: string;
  studyDate?: string;
  studyDescription?: string;
}

export interface OwnedDicomStudy {
  docRefId: string;
  studyInstanceUid: string;
  modality: string;
  studyDate?: string;
  studyDescription: string;
  fileName: string;
  uploadedAt: string;
}

/**
 * Builds the Google Cloud Healthcare API v1 DICOMweb base URL after validating every path segment.
 */
export function buildHealthcareDicomBaseUrl(
  projectId: string,
  location: string,
  datasetId: string,
  dicomStoreId: string,
): string {
  const parts = [projectId, location, datasetId, dicomStoreId];
  for (const part of parts) {
    if (!SEGMENT_PATTERN.test(part)) {
      throw new Error("Invalid Cloud Healthcare DICOM configuration identifier");
    }
  }
  return `https://healthcare.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/locations/${encodeURIComponent(location)}/datasets/${encodeURIComponent(datasetId)}/dicomStores/${encodeURIComponent(dicomStoreId)}/dicomWeb`;
}

/**
 * Validates a DICOM UID (OID format per DICOM PS3.5 UI VR, max 64 characters).
 */
export function isValidDicomUid(uid: unknown): uid is string {
  if (typeof uid !== "string") return false;
  const trimmed = uid.trim();
  return trimmed.length >= 3 && trimmed.length <= 64 && DICOM_UID_PATTERN.test(trimmed);
}

/**
 * Validates that raw bytes conform to DICOM Part 10 preamble + "DICM" magic bytes at offset 128..131.
 */
export function validateDicomPart10Bytes(
  bytes: Uint8Array,
): { ok: true } | { ok: false; error: string } {
  if (bytes.byteLength < 132) {
    return { ok: false, error: "File is too small to be a valid DICOM Part 10 (.dcm) file." };
  }
  if (bytes.byteLength > MAX_DICOM_UPLOAD_BYTES) {
    return {
      ok: false,
      error: `DICOM file exceeds maximum allowed size of ${Math.round(MAX_DICOM_UPLOAD_BYTES / (1024 * 1024))} MB.`,
    };
  }
  const hasMagic =
    bytes[128] === 0x44 && // 'D'
    bytes[129] === 0x49 && // 'I'
    bytes[130] === 0x43 && // 'C'
    bytes[131] === 0x4d; // 'M'
  if (!hasMagic) {
    return {
      ok: false,
      error: "Invalid DICOM header: missing Part 10 'DICM' magic bytes at offset 128.",
    };
  }
  return { ok: true };
}

const EXPLICIT_LONG_VRS = new Set(["OB", "OD", "OF", "OL", "OW", "SQ", "UC", "UN", "UR", "UT"]);
const ASCII_TEXT_VRS = new Set(["UI", "CS", "DA", "LO", "SH", "PN", "AE", "DS", "IS", "TM"]);

function readAsciiString(bytes: Uint8Array, start: number, length: number): string {
  const end = Math.min(bytes.byteLength, start + length);
  let out = "";
  for (let i = start; i < end; i++) {
    const c = bytes[i];
    if (c === 0) break; // DICOM UI VR pads odd lengths with NUL
    if (c >= 0x20 && c <= 0x7e) {
      out += String.fromCharCode(c);
    }
  }
  return out.trim();
}

/**
 * Lightweight, bounded Explicit-VR Little-Endian header parser for non-PHI study identifiers.
 * Intentionally skips PatientName (0010,0010), PatientID (0010,0020), and PixelData (7FE0,0010).
 */
export function extractBasicDicomMetadata(bytes: Uint8Array): BasicDicomMetadata {
  const result: BasicDicomMetadata = {};
  if (!validateDicomPart10Bytes(bytes).ok) return result;

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const scanLimit = Math.min(bytes.byteLength, 64 * 1024);
  let offset = 132;
  let elementsScanned = 0;

  while (offset + 8 <= scanLimit && elementsScanned < 256) {
    elementsScanned++;
    const group = view.getUint16(offset, true);
    const element = view.getUint16(offset + 2, true);
    offset += 4;

    // Stop before pixel data or undefined-length item delimiters.
    if (group === 0x7fe0 || group === 0xfffe) break;

    const vr = String.fromCharCode(bytes[offset], bytes[offset + 1]);
    const isUpperAsciiVr =
      bytes[offset] >= 0x41 &&
      bytes[offset] <= 0x5a &&
      bytes[offset + 1] >= 0x41 &&
      bytes[offset + 1] <= 0x5a;

    let length = 0;
    if (isUpperAsciiVr) {
      if (EXPLICIT_LONG_VRS.has(vr)) {
        if (offset + 8 > scanLimit) break;
        length = view.getUint32(offset + 4, true);
        offset += 8;
      } else {
        length = view.getUint16(offset + 2, true);
        offset += 4;
      }
    } else {
      // Implicit VR Little Endian fallback (4-byte length immediately after tag)
      length = view.getUint32(offset, true);
      offset += 4;
    }

    // Undefined length (0xFFFFFFFF) — stop safely rather than guessing nested sequence bounds.
    if (length === 0xffffffff || length > scanLimit || offset + length > bytes.byteLength) {
      break;
    }

    const canReadText = !isUpperAsciiVr || ASCII_TEXT_VRS.has(vr);
    if (canReadText && length > 0 && length <= 128) {
      if (group === 0x0020 && element === 0x000d) {
        const uid = readAsciiString(bytes, offset, length);
        if (isValidDicomUid(uid)) result.studyInstanceUid = uid;
      } else if (group === 0x0020 && element === 0x000e) {
        const uid = readAsciiString(bytes, offset, length);
        if (isValidDicomUid(uid)) result.seriesInstanceUid = uid;
      } else if (group === 0x0008 && element === 0x0018) {
        const uid = readAsciiString(bytes, offset, length);
        if (isValidDicomUid(uid)) result.sopInstanceUid = uid;
      } else if (group === 0x0008 && element === 0x0060) {
        result.modality = readAsciiString(bytes, offset, length).slice(0, 16);
      } else if (group === 0x0008 && element === 0x0020) {
        result.studyDate = readAsciiString(bytes, offset, length).slice(0, 16);
      } else if (group === 0x0008 && element === 0x1030) {
        result.studyDescription = readAsciiString(bytes, offset, length).slice(0, 120);
      }
    }

    offset += length;
  }

  return result;
}

/**
 * Encodes raw DICOM Part 10 bytes into a DICOMweb STOW-RS multipart/related request payload.
 */
export function buildStowRsMultipartBody(
  dicomBytes: Uint8Array,
  boundary: string,
): Uint8Array {
  const encoder = new TextEncoder();
  const preamble = encoder.encode(
    `--${boundary}\r\nContent-Type: application/dicom\r\n\r\n`,
  );
  const epilogue = encoder.encode(`\r\n--${boundary}--\r\n`);
  const combined = new Uint8Array(
    preamble.byteLength + dicomBytes.byteLength + epilogue.byteLength,
  );
  combined.set(preamble, 0);
  combined.set(dicomBytes, preamble.byteLength);
  combined.set(epilogue, preamble.byteLength + dicomBytes.byteLength);
  return combined;
}

/**
 * Extracts the authoritative StudyInstanceUID from a Cloud Healthcare STOW-RS JSON response.
 */
export function extractStudyUidFromStowResponse(
  stowJson: unknown,
  fallbackUid?: string,
): string | null {
  if (isPlainObject(stowJson)) {
    const seq = stowJson["00081199"];
    if (isPlainObject(seq) && Array.isArray(seq.Value)) {
      for (const item of seq.Value) {
        if (!isPlainObject(item)) continue;
        const retrieveTag = item["00081190"];
        if (isPlainObject(retrieveTag) && Array.isArray(retrieveTag.Value)) {
          const urlStr = retrieveTag.Value[0];
          if (typeof urlStr === "string") {
            const match = urlStr.match(/\/studies\/([0-9.]{3,64})(?:\/|$)/);
            if (match && isValidDicomUid(match[1])) {
              return match[1];
            }
          }
        }
      }
    }
    const studyTag = stowJson["0020000D"];
    if (isPlainObject(studyTag) && Array.isArray(studyTag.Value)) {
      const candidate = studyTag.Value[0];
      if (isValidDicomUid(candidate)) return candidate;
    }
  }
  return isValidDicomUid(fallbackUid) ? fallbackUid : null;
}

/**
 * Derives a deterministic, FHIR-safe DocumentReference ID for a tenant's DICOM study ownership record.
 */
export async function deriveDicomOwnershipDocId(
  tenantPrefix: string,
  studyInstanceUid: string,
): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`${tenantPrefix}:${studyInstanceUid}`),
  );
  const hex = Array.from(new Uint8Array(digest).slice(0, 10))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `${tenantPrefix}-dcm-${hex}`.slice(0, 64);
}

/**
 * Builds an atomic FHIR R4 transaction Bundle binding a DICOM StudyInstanceUID to Patient/{tenantPrefix}-self.
 * This provides strict zero-IDOR tenant ownership verification without requiring external KV/DO state.
 */
export async function buildDicomOwnershipTransaction(params: {
  tenantPrefix: string;
  patientId: string;
  studyInstanceUid: string;
  modality?: string;
  studyDate?: string;
  studyDescription?: string;
  fileName?: string;
  uploadedAt?: string;
}): Promise<{
  docRefId: string;
  transactionBundle: Record<string, unknown>;
}> {
  const docRefId = await deriveDicomOwnershipDocId(
    params.tenantPrefix,
    params.studyInstanceUid,
  );
  const patientRef = `Patient/${params.patientId}`;
  const modality = (params.modality || "OT").trim().slice(0, 16) || "OT";
  const description = (params.studyDescription || "Uploaded DICOM Imaging Study")
    .trim()
    .slice(0, 120);
  const safeFileName = (params.fileName || "study.dcm")
    .replace(/[^a-zA-Z0-9._ -]/g, "_")
    .slice(0, 120);
  const uploadedAt = params.uploadedAt || new Date().toISOString();

  const docRef: Record<string, unknown> = {
    resourceType: "DocumentReference",
    id: docRefId,
    status: "current",
    type: {
      coding: [
        {
          system: DICOM_DOC_TYPE_SYSTEM,
          code: DICOM_DOC_TYPE_CODE,
          display: "DICOM Imaging Study",
        },
      ],
      text: modality,
    },
    masterIdentifier: {
      system: "urn:dicom:uid",
      value: `urn:oid:${params.studyInstanceUid}`,
    },
    subject: {
      reference: patientRef,
    },
    date: uploadedAt,
    description,
    content: [
      {
        attachment: {
          contentType: "application/dicom",
          title: safeFileName,
          ...(params.studyDate ? { creation: formatDicomDateToIso(params.studyDate) } : {}),
        },
      },
    ],
  };

  return {
    docRefId,
    transactionBundle: {
      resourceType: "Bundle",
      type: "transaction",
      entry: [
        {
          fullUrl: patientRef,
          resource: {
            resourceType: "Patient",
            id: params.patientId,
            active: true,
          },
          request: {
            method: "PUT",
            url: patientRef,
          },
        },
        {
          fullUrl: `DocumentReference/${docRefId}`,
          resource: docRef,
          request: {
            method: "PUT",
            url: `DocumentReference/${docRefId}`,
          },
        },
      ],
    },
  };
}

function formatDicomDateToIso(rawDate: string): string | undefined {
  const clean = rawDate.replace(/\D/g, "");
  if (clean.length === 8) {
    return `${clean.slice(0, 4)}-${clean.slice(4, 6)}-${clean.slice(6, 8)}T00:00:00Z`;
  }
  return undefined;
}

/**
 * Extracts tenant-owned DICOM studies from a FHIR R4 DocumentReference search Bundle.
 */
export function parseOwnedDicomStudiesFromFhirBundle(
  fhirBundle: unknown,
  expectedPatientId: string,
): OwnedDicomStudy[] {
  if (!isPlainObject(fhirBundle) || !Array.isArray(fhirBundle.entry)) {
    return [];
  }
  const expectedRef = `Patient/${expectedPatientId}`;
  const out: OwnedDicomStudy[] = [];

  for (const entry of fhirBundle.entry) {
    if (!isPlainObject(entry) || !isPlainObject(entry.resource)) continue;
    const res = entry.resource;
    if (res.resourceType !== "DocumentReference") continue;
    if (!isPlainObject(res.subject) || res.subject.reference !== expectedRef) continue;

    // Verify DocumentReference is a DICOM study pointer
    const typeObj = isPlainObject(res.type) ? res.type : null;
    const codings = Array.isArray(typeObj?.coding) ? typeObj.coding : [];
    const isDicomPointer = codings.some(
      (c) =>
        isPlainObject(c) &&
        c.system === DICOM_DOC_TYPE_SYSTEM &&
        c.code === DICOM_DOC_TYPE_CODE,
    );
    if (!isDicomPointer) continue;

    const masterId = isPlainObject(res.masterIdentifier) ? res.masterIdentifier : null;
    const rawOid = typeof masterId?.value === "string" ? masterId.value : "";
    const studyUid = rawOid.startsWith("urn:oid:") ? rawOid.slice("urn:oid:".length) : rawOid;
    if (!isValidDicomUid(studyUid)) continue;

    const firstContent =
      Array.isArray(res.content) && isPlainObject(res.content[0]) ? res.content[0] : null;
    const attachment =
      firstContent && isPlainObject(firstContent.attachment) ? firstContent.attachment : null;

    out.push({
      docRefId: typeof res.id === "string" ? res.id : "",
      studyInstanceUid: studyUid,
      modality:
        typeof typeObj?.text === "string" && typeObj.text.trim() ? typeObj.text.trim() : "OT",
      studyDate:
        typeof attachment?.creation === "string" ? attachment.creation.slice(0, 10) : undefined,
      studyDescription:
        typeof res.description === "string" && res.description.trim()
          ? res.description.trim()
          : "DICOM Imaging Study",
      fileName:
        typeof attachment?.title === "string" && attachment.title.trim()
          ? attachment.title.trim()
          : "study.dcm",
      uploadedAt: typeof res.date === "string" ? res.date : new Date().toISOString(),
    });
  }

  return out;
}

/**
 * Extracts concise, non-PHI study-level summary fields from a QIDO-RS / metadata DICOM JSON array.
 */
export function summarizeDicomStudyMetadata(
  dicomJson: unknown,
): {
  instanceCount: number;
  modalities: string[];
  studyDate?: string;
  studyDescription?: string;
  bodyPartExamined?: string;
  rows?: number;
  columns?: number;
} {
  if (!Array.isArray(dicomJson)) {
    return { instanceCount: 0, modalities: [] };
  }
  const modalities = new Set<string>();
  let studyDate: string | undefined;
  let studyDescription: string | undefined;
  let bodyPartExamined: string | undefined;
  let rows: number | undefined;
  let columns: number | undefined;

  for (const item of dicomJson) {
    if (!isPlainObject(item)) continue;
    const readFirstStr = (tag: string): string | undefined => {
      const t = item[tag];
      if (!isPlainObject(t) || !Array.isArray(t.Value) || t.Value.length === 0) return undefined;
      const v = t.Value[0];
      return typeof v === "string" ? v.trim() : undefined;
    };
    const readFirstNum = (tag: string): number | undefined => {
      const t = item[tag];
      if (!isPlainObject(t) || !Array.isArray(t.Value) || t.Value.length === 0) return undefined;
      const v = Number(t.Value[0]);
      return Number.isFinite(v) ? v : undefined;
    };

    const mod = readFirstStr("00080060");
    if (mod) modalities.add(mod);
    if (!studyDate) studyDate = readFirstStr("00080020");
    if (!studyDescription) studyDescription = readFirstStr("00081030");
    if (!bodyPartExamined) bodyPartExamined = readFirstStr("00180015");
    if (rows === undefined) rows = readFirstNum("00280010");
    if (columns === undefined) columns = readFirstNum("00280011");
  }

  return {
    instanceCount: dicomJson.length,
    modalities: Array.from(modalities),
    ...(studyDate ? { studyDate } : {}),
    ...(studyDescription ? { studyDescription } : {}),
    ...(bodyPartExamined ? { bodyPartExamined } : {}),
    ...(rows !== undefined ? { rows } : {}),
    ...(columns !== undefined ? { columns } : {}),
  };
}

/**
 * Extracts the first valid SeriesInstanceUID and SOPInstanceUID from a DICOM JSON metadata array
 * for WADO-RS rendered frame retrieval.
 */
export function extractFirstInstanceFromDicomMetadata(
  dicomJson: unknown,
): { seriesInstanceUid: string; sopInstanceUid: string; modality?: string } | null {
  if (!Array.isArray(dicomJson)) return null;
  for (const item of dicomJson) {
    if (!isPlainObject(item)) continue;
    const readStr = (tag: string): string | undefined => {
      const t = item[tag];
      if (!isPlainObject(t) || !Array.isArray(t.Value) || t.Value.length === 0) return undefined;
      const v = t.Value[0];
      return typeof v === "string" ? v.trim() : undefined;
    };
    const seriesUid = readStr("0020000E");
    const sopUid = readStr("00080018");
    const modality = readStr("00080060");
    if (isValidDicomUid(seriesUid) && isValidDicomUid(sopUid)) {
      return {
        seriesInstanceUid: seriesUid,
        sopInstanceUid: sopUid,
        ...(modality ? { modality: modality.slice(0, 16) } : {}),
      };
    }
  }
  return null;
}

/**
 * Safely encodes a Uint8Array to base64 in 32 KiB chunks to prevent call-stack overflow on large DICOM frames.
 */
export function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.byteLength; i += chunkSize) {
    const chunk = bytes.subarray(i, Math.min(i + chunkSize, bytes.byteLength));
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}
