import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  getOrCreateVertexContextCache,
  clearVertexContextCacheForTests,
} from "../contextCacheService";
import { setAuthTokenProvider } from "../../../lib/authTokenProvider";
import { VERTEX_VERIFIED_MODELS } from "../modelRegistry";

describe("Vertex Context Cache Client Service", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    clearVertexContextCacheForTests();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    setAuthTokenProvider(async () => "synthetic-firebase-id-token");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    clearVertexContextCacheForTests();
  });

  it("skips cache creation for small prompts (< 4000 chars) to avoid unnecessary overhead", async () => {
    const res = await getOrCreateVertexContextCache({
      cacheKey: "short-prompt",
      model: VERTEX_VERIFIED_MODELS.ARGON,
      systemInstruction: "Short prompt",
    });
    expect(res).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("creates and memoizes a Vertex context cache for large clinical contexts", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        name: "projects/aegis-health-app-90697/locations/global/cachedContents/cache-abc",
        expireTime: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      }),
    } as unknown as Response);

    const largeGuidelineContext = "ICMR 2024 clinical guideline context. ".repeat(150);

    const first = await getOrCreateVertexContextCache({
      cacheKey: "cardiology-v1",
      model: VERTEX_VERIFIED_MODELS.ARGON,
      systemInstruction: largeGuidelineContext,
      ttlSeconds: 1800,
    });
    expect(first).toBe("projects/aegis-health-app-90697/locations/global/cachedContents/cache-abc");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Second call with same key should hit memory cache with 0 network calls
    const second = await getOrCreateVertexContextCache({
      cacheKey: "cardiology-v1",
      model: VERTEX_VERIFIED_MODELS.ARGON,
      systemInstruction: largeGuidelineContext,
      ttlSeconds: 1800,
    });
    expect(second).toBe(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("fails open cleanly (returns null) when Edge returns an error", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 503 } as unknown as Response);
    const largeText = "Longitudinal lab history entry. ".repeat(200);
    const res = await getOrCreateVertexContextCache({
      cacheKey: "fail-open-test",
      model: VERTEX_VERIFIED_MODELS.HYDROGEN,
      systemInstruction: largeText,
    });
    expect(res).toBeNull();
  });
});
