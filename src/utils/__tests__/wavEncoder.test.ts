// @vitest-environment node
import { describe, it, expect } from "vitest";
import { encodeFloat32To16kMonoWavBase64 } from "../wavEncoder";

describe("wavEncoder — 16 kHz Mono PCM16 WAV Encoding for HeAR", () => {
  it("writes a valid 44-byte RIFF/WAVE PCM16 header at 16 kHz mono", () => {
    const samples = new Float32Array(16_000);
    for (let i = 0; i < samples.length; i++) {
      samples[i] = Math.sin((2 * Math.PI * 440 * i) / 16_000) * 0.5;
    }

    const b64 = encodeFloat32To16kMonoWavBase64(samples, 16_000);
    const buf = Buffer.from(b64, "base64");

    expect(buf.toString("ascii", 0, 4)).toBe("RIFF");
    expect(buf.toString("ascii", 8, 12)).toBe("WAVE");
    expect(buf.toString("ascii", 12, 16)).toBe("fmt ");
    expect(buf.readUInt16LE(20)).toBe(1); // PCM
    expect(buf.readUInt16LE(22)).toBe(1); // Mono
    expect(buf.readUInt32LE(24)).toBe(16_000); // 16 kHz
    expect(buf.readUInt16LE(34)).toBe(16); // 16-bit
    expect(buf.toString("ascii", 36, 40)).toBe("data");
    expect(buf.readUInt32LE(40)).toBe(16_000 * 2);
    expect(buf.length).toBe(44 + 16_000 * 2);
  });

  it("resamples 48 kHz input cleanly down to 16 kHz mono", () => {
    const samples48k = new Float32Array(48_000);
    samples48k.fill(0.25);

    const b64 = encodeFloat32To16kMonoWavBase64(samples48k, 48_000);
    const buf = Buffer.from(b64, "base64");

    expect(buf.readUInt32LE(24)).toBe(16_000);
    expect(buf.readUInt32LE(40)).toBe(16_000 * 2);
    // PCM16 value for 0.25 ≈ 8192
    const sampleVal = buf.readInt16LE(44);
    expect(sampleVal).toBeGreaterThan(8000);
    expect(sampleVal).toBeLessThan(8300);
  });

  it("throws on empty sample buffer", () => {
    expect(() => encodeFloat32To16kMonoWavBase64(new Float32Array(0), 16_000)).toThrow(/empty/i);
  });
});
