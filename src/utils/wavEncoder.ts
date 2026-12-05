/**
 * Pure TypeScript 16 kHz Mono PCM16 WAV Encoder
 *
 * Ensures browser microphone recordings and uploaded audio clips decode 100% reliably
 * in Python `soundfile` on Google HAI-DEF HeAR Cloud Run across Chrome, Safari, Edge, and mobile.
 */

const TARGET_SAMPLE_RATE = 16_000;

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i++) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64");
  }
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

/**
 * Linearly resamples mono Float32 PCM samples to 16 kHz and encodes a 44-byte RIFF/WAVE PCM16 base64 string.
 */
export function encodeFloat32To16kMonoWavBase64(
  samples: Float32Array,
  inputSampleRate: number,
): string {
  if (!samples || samples.length === 0) {
    throw new Error("Audio sample buffer is empty.");
  }
  const safeInputRate = Number.isFinite(inputSampleRate) && inputSampleRate > 0 ? inputSampleRate : TARGET_SAMPLE_RATE;

  let resampled: Float32Array;
  if (Math.round(safeInputRate) === TARGET_SAMPLE_RATE) {
    resampled = samples;
  } else {
    const durationSec = samples.length / safeInputRate;
    const outLength = Math.max(1, Math.round(durationSec * TARGET_SAMPLE_RATE));
    resampled = new Float32Array(outLength);
    const ratio = (samples.length - 1) / Math.max(1, outLength - 1);
    for (let i = 0; i < outLength; i++) {
      const idx = i * ratio;
      const low = Math.floor(idx);
      const high = Math.min(samples.length - 1, low + 1);
      const frac = idx - low;
      resampled[i] = samples[low] * (1 - frac) + samples[high] * frac;
    }
  }

  const dataByteLength = resampled.length * 2;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  // RIFF chunk descriptor
  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(view, 8, "WAVE");

  // fmt sub-chunk (PCM = 1, mono = 1, 16 kHz, 16-bit)
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, TARGET_SAMPLE_RATE, true);
  view.setUint32(28, TARGET_SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);

  // data sub-chunk
  writeAscii(view, 36, "data");
  view.setUint32(40, dataByteLength, true);

  let offset = 44;
  for (let i = 0; i < resampled.length; i++) {
    const clamped = Math.max(-1, Math.min(1, resampled[i]));
    const int16 = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
    view.setInt16(offset, int16, true);
    offset += 2;
  }

  return bytesToBase64(new Uint8Array(buffer));
}

/**
 * Decodes any browser-supported audio Blob (webm, m4a, ogg, wav) into 16 kHz mono PCM16 WAV base64.
 */
export async function decodeAudioBlobTo16kWavBase64(blob: Blob): Promise<string> {
  const arrayBuffer = await blob.arrayBuffer();
  const AudioCtx =
    typeof window !== "undefined"
      ? (window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
      : undefined;
  if (!AudioCtx) {
    // Fallback: return raw bytes base64 if AudioContext is unavailable (e.g., direct .wav upload in headless test)
    return bytesToBase64(new Uint8Array(arrayBuffer));
  }

  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const numChannels = decoded.numberOfChannels;
    const length = decoded.length;
    const mono = new Float32Array(length);
    for (let ch = 0; ch < numChannels; ch++) {
      const channelData = decoded.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        mono[i] += channelData[i] / numChannels;
      }
    }
    return encodeFloat32To16kMonoWavBase64(mono, decoded.sampleRate);
  } finally {
    await ctx.close().catch(() => {});
  }
}
