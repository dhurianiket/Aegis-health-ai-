import { getAuthToken } from "../../lib/authTokenProvider";
import { getEdgeApiBaseUrl, isAbortError } from "../../lib/geminiClient";

export interface CloudDicomStudy {
  docRefId: string;
  studyInstanceUid: string;
  modality: string;
  studyDate?: string;
  studyDescription: string;
  fileName: string;
  uploadedAt: string;
}

export interface CloudDicomListResponse {
  configured: boolean;
  region: string;
  datasetId: string;
  dicomStoreId: string;
  patientId: string;
  studies: CloudDicomStudy[];
  count: number;
  request_id?: string;
}

export interface CloudDicomUploadResult {
  status: string;
  region: string;
  datasetId: string;
  dicomStoreId: string;
  studyInstanceUid: string;
  docRefId: string;
  modality: string;
  studyDate?: string;
  studyDescription: string;
  fileName: string;
  uploadedAt: string;
  request_id?: string;
}

export interface CloudDicomMetadataResponse {
  region: string;
  dicomStoreId: string;
  studyInstanceUid: string;
  fileName: string;
  uploadedAt: string;
  summary: {
    instanceCount: number;
    modalities: string[];
    studyDate?: string;
    studyDescription?: string;
    bodyPartExamined?: string;
    rows?: number;
    columns?: number;
  };
  request_id?: string;
}

export interface CloudDicomRenderedResponse {
  region: string;
  dicomStoreId: string;
  studyInstanceUid: string;
  seriesInstanceUid: string;
  sopInstanceUid: string;
  modality: string;
  mimeType: string;
  imageBase64: string;
  byteLength: number;
  request_id?: string;
}

export interface CloudDicomRequestOptions {
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  baseUrlOverride?: string;
}

async function executeDicomRequest<T>(
  path: string,
  method: "GET" | "POST" | "DELETE",
  bodyObj?: Record<string, unknown>,
  options: CloudDicomRequestOptions = {},
): Promise<T> {
  const token = (await getAuthToken())?.trim() || "";
  if (!token) {
    throw new Error("Sign in to access your Mumbai Cloud Healthcare DICOM Vault.");
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const baseUrl = (options.baseUrlOverride || getEdgeApiBaseUrl()).replace(/\/$/, "");
  const requestId =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `dcm-${Date.now()}`;

  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), 30_000);
  const onCallerAbort = () => controller.abort();
  options.signal?.addEventListener("abort", onCallerAbort, { once: true });

  try {
    const res = await fetchImpl(`${baseUrl}${path}`, {
      method,
      headers: {
        ...(bodyObj ? { "Content-Type": "application/json" } : {}),
        Authorization: `Bearer ${token}`,
        "X-Request-Id": requestId,
      },
      ...(bodyObj ? { body: JSON.stringify(bodyObj) } : {}),
      signal: controller.signal,
    });

    if (!res.ok) {
      let msg = `Cloud Healthcare DICOM request failed (HTTP ${res.status})`;
      try {
        const err = (await res.json()) as { message?: unknown; error?: unknown };
        if (typeof err.message === "string" && err.message) msg = err.message;
        else if (typeof err.error === "string" && err.error) msg = err.error;
      } catch {
        // Ignore JSON parse error
      }
      throw new Error(msg);
    }

    return (await res.json()) as T;
  } catch (err) {
    if (isAbortError(err)) {
      throw new Error("DICOM store request timed out.");
    }
    throw err;
  } finally {
    clearTimeout(timeoutHandle);
    options.signal?.removeEventListener("abort", onCallerAbort);
  }
}

export async function fileToDicomBase64(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export async function listCloudDicomStudies(
  options?: CloudDicomRequestOptions,
): Promise<CloudDicomListResponse> {
  return executeDicomRequest<CloudDicomListResponse>("/api/dicom/studies", "GET", undefined, options);
}

export async function uploadCloudDicomStudy(
  params: {
    dicomBase64: string;
    fileName: string;
    modality?: string;
    studyDescription?: string;
  },
  options?: CloudDicomRequestOptions,
): Promise<CloudDicomUploadResult> {
  return executeDicomRequest<CloudDicomUploadResult>(
    "/api/dicom/studies",
    "POST",
    params,
    options,
  );
}

export async function getCloudDicomStudyMetadata(
  studyInstanceUid: string,
  options?: CloudDicomRequestOptions,
): Promise<CloudDicomMetadataResponse> {
  return executeDicomRequest<CloudDicomMetadataResponse>(
    `/api/dicom/studies/${encodeURIComponent(studyInstanceUid)}/metadata`,
    "GET",
    undefined,
    options,
  );
}

export async function getCloudDicomRenderedFrame(
  studyInstanceUid: string,
  options?: CloudDicomRequestOptions,
): Promise<CloudDicomRenderedResponse> {
  return executeDicomRequest<CloudDicomRenderedResponse>(
    `/api/dicom/studies/${encodeURIComponent(studyInstanceUid)}/rendered`,
    "GET",
    undefined,
    options,
  );
}

export async function deleteCloudDicomStudy(
  studyInstanceUid: string,
  options?: CloudDicomRequestOptions,
): Promise<{ status: string; studyInstanceUid: string }> {
  return executeDicomRequest<{ status: string; studyInstanceUid: string }>(
    `/api/dicom/studies/${encodeURIComponent(studyInstanceUid)}`,
    "DELETE",
    undefined,
    options,
  );
}
