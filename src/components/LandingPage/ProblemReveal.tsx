import React, { useCallback, useRef, useState } from 'react';
import { MoveHorizontal, Stethoscope } from 'lucide-react';

const RAW_LAB_ROWS = [
  { code: 'GLYCOSYLATED HB (HbA1c)', method: 'HPLC', value: '5.8 %', ref: '4.0 – 5.6', flag: 'H' },
  { code: 'LDL CHOLESTEROL, DIRECT', method: 'Enzymatic', value: '142.0 mg/dL', ref: '< 100.0', flag: 'H' },
  { code: 'ALANINE AMINOTRANSFERASE (ALT)', method: 'IFCC', value: '34 U/L', ref: '7 – 56', flag: '' },
  { code: 'SERUM CREATININE', method: 'Jaffe', value: '0.90 mg/dL', ref: '0.70 – 1.20', flag: '' },
  { code: 'HAEMOGLOBIN (CYANMET)', method: 'Photometry', value: '13.8 g/dL', ref: '13.5 – 17.5', flag: '' },
];

export const ProblemReveal: React.FC = () => {
  const [splitPct, setSplitPct] = useState(50);
  const stageRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  const updateFromClientX = useCallback((clientX: number) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplitPct(Math.round(Math.max(12, Math.min(88, pct))));
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    updateFromClientX(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      // ignore if already released
    }
  };

  return (
    <section id="problem" className="py-10 sm:py-18 px-6">
      <div className="max-w-6xl mx-auto">
        <div className="max-w-2xl mb-8">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-300 mb-2">
            Before &amp; after
          </p>
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
            40 numbers on a PDF.{' '}
            <span className="aegis-aurora-text">Which ones actually matter?</span>
          </h2>
          <p className="mt-3 text-sm sm:text-base text-slate-300 leading-relaxed">
            Pathology printouts are built for lab analyzers, not families. Drag the glowing divider to see how Aegis turns a stressful blood test into calm clarity.
          </p>
        </div>

        <div className="relative">
          <div
            ref={stageRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="relative overflow-hidden rounded-[28px] border border-white/[0.14] bg-[#081434] select-none touch-pan-y cursor-ew-resize min-h-[380px] sm:min-h-[360px] shadow-[0_26px_68px_-20px_rgba(2,6,23,0.85),0_0_50px_-24px_rgba(56,189,248,0.3)]"
          >
            {/* UNDERLAY: AFTER — Luminous Aurora Aegis Summary */}
            <div className="p-6 sm:p-8 h-full flex flex-col justify-between bg-gradient-to-br from-[#10224F] via-[#091538] to-[#060E25]">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                <span className="inline-flex items-center gap-2 rounded-full bg-teal-500/18 border border-teal-400/35 px-3 py-1 text-xs font-semibold text-teal-200">
                  With Aegis · Plain English
                </span>
                <span className="text-xs text-sky-200/80">Sample blood report</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl bg-amber-500/[0.10] border border-amber-400/30 p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-400 shadow-[0_0_10px_#F59E0B]" />
                    <span className="text-xs font-semibold text-amber-200">
                      2 values to discuss with your doctor
                    </span>
                  </div>
                  <ul className="space-y-2.5 text-sm text-slate-100">
                    <li>
                      <strong className="text-white">HbA1c (5.8%):</strong> Slightly above the 5.7% usual mark. An early gentle nudge on 3-month blood sugar.
                    </li>
                    <li>
                      <strong className="text-white">LDL Cholesterol (142 mg/dL):</strong> Higher than the ideal heart-friendly range. Worth reviewing food and routine habits.
                    </li>
                  </ul>
                </div>

                <div className="space-y-3">
                  <div className="rounded-2xl bg-emerald-500/[0.10] border border-emerald-400/30 p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_10px_#34D399]" />
                      <span className="text-xs font-semibold text-emerald-200">
                        3 values comfortably in range
                      </span>
                    </div>
                    <p className="text-sm text-slate-100 leading-relaxed">
                      Liver enzyme (ALT 34), kidney filter (Creatinine 0.9), and Hemoglobin (13.8) all look steady and inside usual limits.
                    </p>
                  </div>

                  <div className="rounded-2xl bg-indigo-500/[0.12] border border-indigo-400/30 p-3.5 flex items-start gap-2.5">
                    <Stethoscope className="w-4 h-4 text-indigo-300 shrink-0 mt-0.5" />
                    <p className="text-xs text-slate-200 leading-relaxed">
                      <strong className="text-white">Doctor Visit Prep ready:</strong> 2 clear questions saved for your next appointment.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* OVERLAY: BEFORE — Raw confusing lab printout */}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-[#EEF2F7] text-slate-900 p-6 sm:p-8 flex flex-col justify-between"
              style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-300">
                <span className="inline-flex items-center rounded-full bg-slate-900 text-white px-3 py-1 text-xs font-semibold">
                  Raw lab printout
                </span>
                <span className="font-mono text-[11px] text-slate-600">
                  PATHOLOGY BIOCHEMISTRY PANEL · PAGE 1 OF 4
                </span>
              </div>

              <div className="my-4 overflow-hidden rounded-lg border border-slate-300 bg-white">
                <div className="grid grid-cols-12 gap-2 px-3 py-2 bg-slate-200/80 text-[10px] font-mono font-bold text-slate-700 uppercase">
                  <span className="col-span-5">TEST DESCRIPTION</span>
                  <span className="col-span-3 text-right">OBSERVED</span>
                  <span className="col-span-3 text-right">BIOLOGICAL REF</span>
                  <span className="col-span-1 text-right">FLG</span>
                </div>
                <div className="divide-y divide-slate-200 font-mono text-[11px] sm:text-xs">
                  {RAW_LAB_ROWS.map((row) => (
                    <div key={row.code} className="grid grid-cols-12 gap-2 px-3 py-2 items-center">
                      <div className="col-span-5 truncate">
                        <div className="font-semibold text-slate-900 truncate">{row.code}</div>
                        <div className="text-[10px] text-slate-500">Method: {row.method}</div>
                      </div>
                      <div className="col-span-3 text-right font-bold tabular-nums text-slate-900">
                        {row.value}
                      </div>
                      <div className="col-span-3 text-right tabular-nums text-slate-600">
                        {row.ref}
                      </div>
                      <div className="col-span-1 text-right font-bold text-amber-700">
                        {row.flag}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <p className="font-mono text-[10px] text-slate-500">
                * Correlate clinically with patient history. Values outside biological reference interval marked H/L.
              </p>
            </div>

            {/* Glowing Aurora Divider & Handle */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 z-20"
              style={{ left: `${splitPct}%` }}
            >
              <div className="h-full w-[2px] bg-gradient-to-b from-teal-300 via-sky-300 to-indigo-400 shadow-[0_0_20px_rgba(56,189,248,0.85)]" />
              <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 h-10 w-10 rounded-full bg-[#060E26] border border-sky-300/80 text-sky-200 shadow-[0_0_24px_rgba(56,189,248,0.65)] flex items-center justify-center">
                <MoveHorizontal className="w-4 h-4" />
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
            <label htmlFor="problem-reveal-slider" className="text-xs text-slate-300">
              Slide to compare raw printout ({splitPct}%) vs plain explanation ({100 - splitPct}%)
            </label>
            <div className="flex items-center gap-3 w-full sm:w-64">
              <span className="text-[11px] text-slate-400">Before</span>
              <input
                id="problem-reveal-slider"
                type="range"
                min={12}
                max={88}
                value={splitPct}
                onChange={(e) => setSplitPct(Number(e.target.value))}
                aria-label="Compare raw pathology report and plain-English explanation"
                className="w-full accent-sky-400 cursor-pointer"
              />
              <span className="text-[11px] text-teal-300 font-semibold">After</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default ProblemReveal;
