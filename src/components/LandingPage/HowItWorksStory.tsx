import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, FileUp, Languages, Sparkles, Stethoscope, Volume2 } from 'lucide-react';
import { motion, useReducedMotion, useScroll } from 'motion/react';

interface StoryStep {
  id: 'upload' | 'translate' | 'prepare';
  number: string;
  title: string;
  description: string;
  accentText: string;
  accentBg: string;
  accentGlow: string;
  icon: React.ComponentType<{ className?: string }>;
}

const STEPS: ReadonlyArray<StoryStep> = [
  {
    id: 'upload',
    number: '01',
    title: 'Upload any lab report',
    description:
      'Drop a PDF or snap a clear phone photo from Thyrocare, Dr. Lal PathLabs, Metropolis, Apollo, SRL, or your neighbourhood lab.',
    accentText: 'text-teal-300',
    accentBg: 'bg-teal-500/18 border-teal-400/40 text-teal-200',
    accentGlow: 'rgba(45, 212, 191, 0.28)',
    icon: FileUp,
  },
  {
    id: 'translate',
    number: '02',
    title: 'Explore your 3D body & listen',
    description:
      'Every normal and out-of-range result lights up its matching organ and explains itself clearly in English, Hindi, or Marathi.',
    accentText: 'text-sky-300',
    accentBg: 'bg-sky-500/18 border-sky-400/40 text-sky-200',
    accentGlow: 'rgba(56, 189, 248, 0.28)',
    icon: Languages,
  },
  {
    id: 'prepare',
    number: '03',
    title: 'Walk into your doctor visit prepared',
    description:
      'Bring a tidy 1-page Doctor Visit Prep sheet showing what changed since your last test and focused questions for your doctor.',
    accentText: 'text-indigo-300',
    accentBg: 'bg-indigo-500/18 border-indigo-400/40 text-indigo-200',
    accentGlow: 'rgba(129, 140, 248, 0.30)',
    icon: Stethoscope,
  },
];

const EASE_OUT = [0.23, 1, 0.32, 1] as const;

export const HowItWorksStory: React.FC = () => {
  const sectionRef = useRef<HTMLElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [userClicked, setUserClicked] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start 0.72', 'end 0.55'],
  });

  // Gently advance step highlight as the user scrolls past the section (stops overriding if user explicitly clicked)
  useEffect(() => {
    if (prefersReducedMotion || userClicked) return;
    return scrollYProgress.on('change', (v) => {
      if (v < 0.34) setActiveIndex(0);
      else if (v < 0.68) setActiveIndex(1);
      else setActiveIndex(2);
    });
  }, [scrollYProgress, prefersReducedMotion, userClicked]);

  const activeStep = STEPS[activeIndex];

  return (
    <section id="how-it-works" ref={sectionRef} className="py-12 sm:py-20 px-6">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-9">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-300 mb-2">
              How it works
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
              Three effortless steps from{' '}
              <span className="aegis-aurora-text">PDF to peace of mind.</span>
            </h2>
          </div>

          {/* Step progress pills */}
          <div className="inline-flex items-center gap-2 rounded-full bg-[#07122D]/90 border border-white/12 px-3.5 py-1.5 text-xs font-mono text-slate-300 self-start">
            <Sparkles className="w-3.5 h-3.5 text-sky-300" />
            <span>Step 0{activeIndex + 1} / 03</span>
          </div>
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
                  onClick={() => {
                    setUserClicked(true);
                    setActiveIndex(idx);
                  }}
                  className={`w-full text-left rounded-[22px] p-5 border transition-[background-color,border-color,transform] duration-200 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${
                    isSelected
                      ? 'bg-gradient-to-br from-[#10214E]/95 via-[#0B1739]/95 to-[#07112B]/95 border-sky-400/45 shadow-[0_14px_40px_-16px_rgba(56,189,248,0.45)]'
                      : 'bg-[#07112B]/70 border-white/[0.09] hover:border-white/[0.2] hover:bg-[#0A183B]'
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <div
                      className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 border ${
                        isSelected ? step.accentBg : 'bg-white/[0.04] border-white/10 text-slate-400'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className={`text-xs font-mono font-bold ${step.accentText}`}>
                          {step.number}
                        </span>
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

          {/* Sticky Aurora Visual Stage */}
          <div className="lg:col-span-7 lg:sticky lg:top-24">
            <motion.div
              key={activeStep.id}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 12, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.32, ease: EASE_OUT }}
              className="aegis-hairline-surface aegis-conic-border rounded-[28px] p-6 sm:p-8 min-h-[340px] flex flex-col justify-between relative overflow-hidden"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-20 -right-20 h-56 w-56 rounded-full blur-3xl opacity-55"
                style={{ backgroundColor: activeStep.accentGlow }}
              />

              {activeStep.id === 'upload' && (
                <div className="relative z-10 flex flex-col justify-between h-full gap-5">
                  <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/10">
                    <span className="text-xs font-semibold text-teal-300">Step 01 · Instant Upload</span>
                    <span className="text-xs text-slate-300">PDF or phone camera</span>
                  </div>

                  <div className="rounded-2xl border border-dashed border-teal-400/45 bg-gradient-to-br from-teal-500/[0.09] via-sky-500/[0.05] to-indigo-500/[0.08] p-6 text-center">
                    <div className="mx-auto h-12 w-12 rounded-2xl bg-teal-400/20 border border-teal-300/40 flex items-center justify-center text-teal-200 mb-3 shadow-[0_0_24px_rgba(45,212,191,0.35)]">
                      <FileUp className="w-6 h-6" />
                    </div>
                    <p className="text-base font-bold text-white">
                      Drop your blood test PDF or snap a clear photo
                    </p>
                    <p className="text-xs text-slate-300 mt-1.5">
                      Handles multi-page panels, mixed lab units, and mobile gallery snapshots
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {['Thyrocare', 'Dr. Lal PathLabs', 'Metropolis', 'Apollo', 'SRL / Agilus', 'Local labs'].map(
                      (lab) => (
                        <span
                          key={lab}
                          className="rounded-full bg-white/[0.06] border border-white/12 px-3 py-1 text-xs text-slate-200"
                        >
                          {lab}
                        </span>
                      ),
                    )}
                  </div>
                </div>
              )}

              {activeStep.id === 'translate' && (
                <div className="relative z-10 flex flex-col justify-between h-full gap-5">
                  <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/10">
                    <span className="text-xs font-semibold text-sky-300">
                      Step 02 · Visual &amp; Spoken Clarity
                    </span>
                    <span className="text-xs text-slate-300">English · हिन्दी · मराठी</span>
                  </div>

                  <div className="space-y-3">
                    <div className="rounded-2xl bg-gradient-to-r from-amber-500/12 to-orange-500/8 border border-amber-400/35 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-white">HbA1c · 5.8% · Pancreas</span>
                        <span className="rounded-full bg-amber-500/20 border border-amber-400/40 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">
                          Pay attention
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm text-slate-200 leading-relaxed">
                        Shows your 3-month blood sugar average. Slightly above 5.7% — an early friendly nudge to mention to your doctor.
                      </p>
                    </div>

                    <div className="rounded-2xl bg-gradient-to-r from-sky-500/12 via-indigo-500/12 to-violet-500/12 border border-sky-400/30 p-4 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <span className="h-10 w-10 rounded-full bg-sky-400/20 border border-sky-300/40 flex items-center justify-center text-sky-200 shrink-0">
                          <Volume2 className="w-5 h-5" />
                        </span>
                        <div>
                          <p className="text-sm font-bold text-white">
                            Spoken summary for parents &amp; elders
                          </p>
                          <p className="text-xs text-slate-300">
                            Calm natural voice playback in Indian English, Hindi, or Marathi
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeStep.id === 'prepare' && (
                <div className="relative z-10 flex flex-col justify-between h-full gap-5">
                  <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/10">
                    <span className="text-xs font-semibold text-indigo-300">
                      Step 03 · Doctor Visit Prep
                    </span>
                    <span className="text-xs text-slate-300">Ready for your OPD visit</span>
                  </div>

                  <div className="space-y-3">
                    <div className="rounded-2xl bg-gradient-to-br from-indigo-500/14 via-[#091538] to-teal-500/10 border border-indigo-400/35 p-4 space-y-2.5">
                      <p className="text-xs font-bold text-indigo-200 uppercase tracking-wider">
                        Focused questions for your doctor
                      </p>
                      <div className="flex items-start gap-2 text-sm text-slate-100">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        <span>
                          My HbA1c moved from 6.4% to 5.8% over 4 months — should we recheck in 90 days?
                        </span>
                      </div>
                      <div className="flex items-start gap-2 text-sm text-slate-100">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        <span>
                          What LDL cholesterol target fits my age and family history?
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed">
                      Designed to help you walk in calm and organized — Aegis never diagnoses or prescribes.
                    </p>
                  </div>
                </div>
              )}
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default HowItWorksStory;
