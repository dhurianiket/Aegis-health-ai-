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
    <section id="problem" className="py-9 sm:py-16 px-6">
      <div className="max-w-6xl mx-auto">
        <div className="max-w-2xl mb-7">
          <p className="text-sm font-medium text-teal-300 mb-2">Before &amp; after</p>
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
            40 numbers on a PDF. Which ones actually matter?
          </h2>
          <p className="mt-3 text-base text-slate-300 leading-relaxed">
            Pathology reports are written for lab machines, not families. Drag the slider to see how Aegis turns a confusing blood test into calm, plain words.
          </p>
        </div>

        {/* Interactive before/after comparison frame */}
        <div className="relative">
          <div
            ref={stageRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="relative overflow-hidden rounded-[28px] border border-white/[0.12] bg-[#071324] select-none touch-pan-y cursor-ew-resize min-h-[380px] sm:min-h-[360px] shadow-[0_24px_60px_-22px_rgba(0,0,0,0.7)]"
          >
            {/* UNDERLAY: AFTER — Plain-English Aegis card */}
            <div className="p-6 sm:p-8 h-full flex flex-col justify-between bg-gradient-to-br from-[#091A2E] via-[#071426] to-[#050E1B]">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                <span className="inline-flex items-center gap-2 rounded-full bg-teal-500/12 border border-teal-400/30 px-3 py-1 text-xs font-semibold text-teal-200">
                  With Aegis · Plain English
                </span>
                <span className="text-xs text-slate-400">Sample blood report</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl bg-amber-500/[0.07] border border-amber-400/25 p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="h-2 w-2 rounded-full bg-amber-400" />
                    <span className="text-xs font-semibold text-amber-200">
                      2 values to discuss with your doctor
                    </span>
                  </div>
                  <ul className="space-y-2.5 text-sm text-slate-200">
                    <li>
                      <strong className="text-white">HbA1c (5.8%):</strong> Slightly above the 5.7% usual mark. An early gentle nudge on 3-month blood sugar.
                    </li>
                    <li>
                      <strong className="text-white">LDL Cholesterol (142 mg/dL):</strong> Higher than the ideal heart-friendly range. Worth reviewing food and routine habits.
                    </li>
                  </ul>
                </div>

                <div className="space-y-3">
                  <div className="rounded-2xl bg-teal-500/[0.07] border border-teal-400/25 p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="h-2 w-2 rounded-full bg-teal-400" />
                      <span className="text-xs font-semibold text-teal-200">
                        3 values comfortably in range
                      </span>
                    </div>
                    <p className="text-sm text-slate-200 leading-relaxed">
                      Liver enzyme (ALT 34), kidney filter (Creatinine 0.9), and Hemoglobin (13.8) all look steady and inside usual limits.
                    </p>
                  </div>

                  <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-3.5 flex items-start gap-2.5">
                    <Stethoscope className="w-4 h-4 text-teal-300 shrink-0 mt-0.5" />
                    <p className="text-xs text-slate-300 leading-relaxed">
                      <strong className="text-white">Doctor Visit Prep ready:</strong> 2 clear questions saved for your next appointment.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* OVERLAY: BEFORE — Raw confusing lab PDF clipped by splitPct */}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-[#ECEFF4] text-slate-900 p-6 sm:p-8 flex flex-col justify-between"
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

            {/* Vertical divider & thumb */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 z-20"
              style={{ left: `${splitPct}%` }}
            >
              <div className="h-full w-px bg-teal-300/85 shadow-[0_0_16px_rgba(45,212,191,0.7)]" />
              <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 h-10 w-10 rounded-full bg-[#040B16] border border-teal-300/70 text-teal-200 shadow-lg flex items-center justify-center">
                <MoveHorizontal className="w-4 h-4" />
              </div>
            </div>
          </div>

          {/* Accessible keyboard & screen-reader range control */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
            <label htmlFor="problem-reveal-slider" className="text-xs text-slate-400">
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
                className="w-full accent-teal-400 cursor-pointer"
              />
              <span className="text-[11px] text-teal-300">After</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default ProblemReveal;
