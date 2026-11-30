import React, { useState } from 'react';
import { CheckCircle2, FileUp, Languages, Stethoscope, Volume2 } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';

interface StoryStep {
  id: 'upload' | 'translate' | 'prepare';
  number: string;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

const STEPS: ReadonlyArray<StoryStep> = [
  {
    id: 'upload',
    number: '01',
    title: 'Upload any lab report',
    description:
      'Drop a PDF or snap a clear phone photo from Thyrocare, Dr. Lal PathLabs, Metropolis, Apollo, SRL, or your neighbourhood lab.',
    icon: FileUp,
  },
  {
    id: 'translate',
    number: '02',
    title: 'Read or listen in plain words',
    description:
      'Every out-of-range and normal number is grouped by organ and explained clearly in English, Hindi, or Marathi — with spoken voice playback.',
    icon: Languages,
  },
  {
    id: 'prepare',
    number: '03',
    title: 'Walk into your doctor visit prepared',
    description:
      'Get a clean 1-page Doctor Visit Prep brief with what changed since your last test and focused questions for your consultation.',
    icon: Stethoscope,
  },
];

const EASE_OUT = [0.23, 1, 0.32, 1] as const;

export const HowItWorksStory: React.FC = () => {
  const [activeIndex, setActiveIndex] = useState(0);
  const prefersReducedMotion = useReducedMotion();
  const activeStep = STEPS[activeIndex];

  return (
    <section id="how-it-works" className="py-9 sm:py-16 px-6">
      <div className="max-w-6xl mx-auto">
        <div className="max-w-2xl mb-7">
          <p className="text-sm font-medium text-teal-300 mb-2">How it works</p>
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
            Three quiet steps from PDF to peace of mind.
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Step selector column */}
          <div
            role="tablist"
            aria-label="How Aegis works steps"
            className="lg:col-span-5 space-y-3"
          >
            {STEPS.map((step, idx) => {
              const Icon = step.icon;
              const isSelected = idx === activeIndex;

              return (
                <button
                  key={step.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveIndex(idx)}
                  className={`w-full text-left rounded-[22px] p-5 border transition-[background-color,border-color,transform] duration-200 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${
                    isSelected
                      ? 'bg-[#091A2E] border-teal-400/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                      : 'bg-[#061121]/70 border-white/[0.08] hover:border-white/[0.16] hover:bg-[#081629]'
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <div
                      className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 border ${
                        isSelected
                          ? 'bg-teal-400/15 border-teal-400/35 text-teal-300'
                          : 'bg-white/[0.04] border-white/10 text-slate-400'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono text-teal-300/90">{step.number}</span>
                        <h3 className="text-base font-bold text-white">{step.title}</h3>
                      </div>
                      <p className="mt-1.5 text-sm text-slate-300 leading-relaxed">
                        {step.description}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Interactive visual stage */}
          <div className="lg:col-span-7">
            <motion.div
              key={activeStep.id}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, ease: EASE_OUT }}
              className="aegis-hairline-surface rounded-[28px] p-6 sm:p-8 min-h-[320px] flex flex-col justify-between"
            >
              {activeStep.id === 'upload' && (
                <>
                  <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/10">
                    <span className="text-xs font-medium text-teal-300">Step 01 · Upload</span>
                    <span className="text-xs text-slate-400">PDF or phone photo</span>
                  </div>

                  <div className="my-6 rounded-2xl border border-dashed border-teal-400/35 bg-teal-500/[0.04] p-6 text-center">
                    <div className="mx-auto h-12 w-12 rounded-2xl bg-teal-400/15 border border-teal-400/30 flex items-center justify-center text-teal-300 mb-3">
                      <FileUp className="w-6 h-6" />
                    </div>
                    <p className="text-base font-semibold text-white">
                      Drop your blood test PDF or take a clear photo
                    </p>
                    <p className="text-xs text-slate-400 mt-1.5">
                      Handles multi-page panels, different lab units, and phone camera snapshots
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {['Thyrocare', 'Dr. Lal PathLabs', 'Metropolis', 'Apollo', 'SRL / Agilus', 'Local labs'].map(
                      (lab) => (
                        <span
                          key={lab}
                          className="rounded-full bg-white/[0.04] border border-white/10 px-3 py-1 text-xs text-slate-300"
                        >
                          {lab}
                        </span>
                      ),
                    )}
                  </div>
                </>
              )}

              {activeStep.id === 'translate' && (
                <>
                  <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/10">
                    <span className="text-xs font-medium text-teal-300">
                      Step 02 · Plain-language breakdown
                    </span>
                    <span className="text-xs text-slate-400">English · हिन्दी · मराठी</span>
                  </div>

                  <div className="my-5 space-y-3">
                    <div className="rounded-2xl bg-amber-500/[0.07] border border-amber-400/25 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-white">HbA1c · 5.8%</span>
                        <span className="rounded-full bg-amber-500/15 border border-amber-400/30 px-2.5 py-0.5 text-[11px] text-amber-200">
                          Pay attention
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm text-slate-200 leading-relaxed">
                        Shows your 3-month blood sugar average. Slightly above 5.7% — worth a calm chat with your doctor.
                      </p>
                    </div>

                    <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-4 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <span className="h-9 w-9 rounded-full bg-teal-400/15 border border-teal-400/30 flex items-center justify-center text-teal-300 shrink-0">
                          <Volume2 className="w-4 h-4" />
                        </span>
                        <div>
                          <p className="text-sm font-medium text-white">
                            Spoken summary for parents &amp; elders
                          </p>
                          <p className="text-xs text-slate-400">
                            Listen in natural Indian English, Hindi, or Marathi
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {activeStep.id === 'prepare' && (
                <>
                  <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/10">
                    <span className="text-xs font-medium text-teal-300">
                      Step 03 · Doctor Visit Prep
                    </span>
                    <span className="text-xs text-slate-400">Ready for your 7-minute OPD visit</span>
                  </div>

                  <div className="my-5 space-y-3">
                    <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-4 space-y-2.5">
                      <p className="text-xs font-semibold text-teal-300">
                        Questions to ask your doctor
                      </p>
                      <div className="flex items-start gap-2 text-sm text-slate-200">
                        <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
                        <span>
                          My HbA1c moved from 6.2% to 5.8% over 4 months — should we recheck in 90 days?
                        </span>
                      </div>
                      <div className="flex items-start gap-2 text-sm text-slate-200">
                        <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
                        <span>
                          What LDL cholesterol target fits my age and family history?
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-slate-400 leading-relaxed">
                      Built to help you have a clearer conversation — Aegis never diagnoses or prescribes.
                    </p>
                  </div>
                </>
              )}
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default HowItWorksStory;
