// @vitest-environment node
import { describe, it, expect, vi } from "vitest";
import { createGuardedVertexSseStream, splitAtSafeSentenceBoundary, type SseStreamSummary } from "../sseStream";
import { SAFE_DOSING_REPLY } from "../dosingGuard";

function streamFromSseEvents(events: Array<Record<string, unknown>>): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const evt of events) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(evt)}\n\n`));
      }
      controller.close();
    },
  });
}

async function readAllSseEvents(stream: ReadableStream<Uint8Array>): Promise<Array<Record<string, unknown>>> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let raw = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    raw += decoder.decode(value, { stream: true });
  }
  raw += decoder.decode();
  const events: Array<Record<string, unknown>> = [];
  for (const line of raw.split(/\r?\n/)) {
    if (!line.startsWith("data:")) continue;
    const body = line.slice(5).trim();
    if (!body || body === "[DONE]") continue;
    events.push(JSON.parse(body));
  }
  return events;
}

describe("Vertex AI SSE Stream Transformer & Sentence-Buffered Specialist Dosing Guard", () => {
  it("splits at sentence boundaries while keeping decimals like 7.9 intact", () => {
    expect(splitAtSafeSentenceBoundary("Your HbA1c is 7.9")).toEqual(["", "Your HbA1c is 7.9"]);
    expect(splitAtSafeSentenceBoundary("Your HbA1c is 7.9%. Next ")).toEqual([
      "Your HbA1c is 7.9%. ",
      "Next ",
    ]);
  });

  it("streams non-specialist tokens immediately and strips internal thought parts", async () => {
    const onComplete = vi.fn();
    const upstream = streamFromSseEvents([
      { candidates: [{ content: { parts: [{ text: "internal reasoning...", thought: true }, { text: "Hello " }] } }] },
      {
        candidates: [{ content: { parts: [{ text: "world!" }] }, finishReason: "STOP" }],
        usageMetadata: { promptTokenCount: 25, candidatesTokenCount: 12, cachedContentTokenCount: 10 },
      },
    ]);

    const guarded = createGuardedVertexSseStream(upstream, {
      applyLoungeGuard: false,
      requestContents: "Hi",
      onComplete,
    });

    const events = await readAllSseEvents(guarded);
    const fullText = events.map((e: any) => e.candidates?.[0]?.content?.parts?.[0]?.text || "").join("");
    expect(fullText).toBe("Hello world!");
    expect(fullText).not.toContain("internal reasoning");
    expect(onComplete).toHaveBeenCalledWith(
      expect.objectContaining({
        promptTokens: 25,
        outputTokens: 12,
        cachedTokens: 10,
        outputGuard: "off",
      } satisfies Partial<SseStreamSummary>),
    );
  });

  it("blocks patient-directed dosing mid-stream on Specialist Lounge and emits aegisReplace=true", async () => {
    const onComplete = vi.fn();
    const upstream = streamFromSseEvents([
      { candidates: [{ content: { parts: [{ text: "Your fasting glucose is elevated. " }] } }] },
      { candidates: [{ content: { parts: [{ text: "You should increase Metformin to 1000 mg " }] } }] },
      { candidates: [{ content: { parts: [{ text: "twice daily starting tonight." }] }, finishReason: "STOP" }] },
    ]);

    const guarded = createGuardedVertexSseStream(upstream, {
      applyLoungeGuard: true,
      requestContents: [{ role: "user", parts: [{ text: "My fasting sugar is 160 mg/dL" }] }],
      onComplete,
    });

    const events = await readAllSseEvents(guarded);
    const allTexts = events.map((e: any) => e.candidates?.[0]?.content?.parts?.[0]?.text || "");
    expect(allTexts.join(" ")).not.toContain("1000 mg");

    const replaceEvent = events.find((e) => e.aegisReplace === true);
    expect(replaceEvent).toBeDefined();
    expect((replaceEvent as any).candidates?.[0]?.content?.parts?.[0]?.text).toBe(SAFE_DOSING_REPLY);
    expect(onComplete).toHaveBeenCalledWith(
      expect.objectContaining({ outputGuard: "replaced" }),
    );
  });

  it("allows safe educational specialist replies restating doses already in patient records", async () => {
    const onComplete = vi.fn();
    const upstream = streamFromSseEvents([
      { candidates: [{ content: { parts: [{ text: "Your record lists Metformin 500 mg daily. " }] } }] },
      {
        candidates: [{ content: { parts: [{ text: "Please discuss your HbA1c trend with your doctor." }] }, finishReason: "STOP" }],
        usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 28 },
      },
    ]);

    const guarded = createGuardedVertexSseStream(upstream, {
      applyLoungeGuard: true,
      requestContents: [{ role: "user", parts: [{ text: "<patient_data>Current meds: Metformin 500 mg OD</patient_data>" }] }],
      onComplete,
    });

    const events = await readAllSseEvents(guarded);
    expect(events.some((e) => e.aegisReplace === true)).toBe(false);
    const fullText = events.map((e: any) => e.candidates?.[0]?.content?.parts?.[0]?.text || "").join("");
    expect(fullText).toContain("Metformin 500 mg daily");
    expect(fullText).toContain("discuss your HbA1c trend");
    expect(onComplete).toHaveBeenCalledWith(
      expect.objectContaining({ outputGuard: "pass", promptTokens: 100, outputTokens: 28 }),
    );
  });
});
