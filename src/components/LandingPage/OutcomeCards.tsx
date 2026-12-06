import React, { useState } from 'react';
import {
  Calculator,
  Camera,
  Mic,
  Pill,
  ScanLine,
  Stethoscope,
  TrendingDown,
  Users,
  Volume2,
  Watch,
  Wind,
} from 'lucide-react';
import { TiltSurface3D } from './TiltSurface3D';

const FAMILY_PROFILES = [
  { id: 'self', label: 'You', reports: '4 reports', note: 'HbA1c improving (6.4% → 5.8%)' },
  { id: 'mom', label: 'Mom', reports: '6 reports', note: 'Thyroid & Vitamin D tracked cleanly' },
  { id: 'dad', label: 'Dad', reports: '5 reports', note: 'Cholesterol & kidney markers steady' },
] as const;

export const OutcomeCards: React.FC = () => {
  const [selectedProfile, setSelectedProfile] = useState<(typeof FAMILY_PROFILES)[number]['id']>('mom');
  const activeProfile = FAMILY_PROFILES.find((p) => p.id === selectedProfile) ?? FAMILY_PROFILES[0];

  return (
    <section id="outcomes" className="py-12 sm:py-20 px-6">
      <div className="max-w-6xl mx-auto">
        <div className="max-w-2xl mb-9">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-sky-300 mb-2">
            Everything inside the dashboard
          </p>
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
            Designed to feel{' '}
            <span className="aegis-aurora-text">calm, colourful, and unmistakable.</span>
          </h2>
          <p className="mt-3 text-sm sm:text-base text-slate-300 leading-relaxed">
            The same live workspace you get inside the app — uniting lab photos, multi-month trends, medicine checks, smartwatch vitals, and family profiles.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {/* Featured Wide Card 1: Lab Report Vision & Trend Mapping */}
          <TiltSurface3D
            maxTilt={3.5}
            glowColor="rgba(45, 212, 191, 0.22)"
            className="rounded-[26px] p-6 sm:p-7 lg:col-span-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-teal-400/18 border border-teal-400/35 flex items-center justify-center text-teal-300">
                  <Camera className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-teal-300">
                    Lab Report Vision
                  </span>
                  <h3 className="text-lg font-bold text-white">
                    Upload any PDF or phone photo — track progress over months
                  </h3>
                </div>
              </div>
              <span className="rounded-full bg-emerald-500/15 border border-emerald-400/30 px-3 py-1 text-xs font-semibold text-emerald-200 tabular-nums">
                6.4% → 5.8%
              </span>
            </div>

            <p className="text-sm text-slate-300 leading-relaxed mb-5 max-w-2xl">
              Even when you switch between Thyrocare, Dr. Lal PathLabs, Metropolis, Apollo, or a local clinic, Aegis aligns every unit and plots your multi-month curve automatically.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="rounded-2xl bg-[#060E24]/85 border border-white/[0.09] p-4">
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="text-slate-200 font-medium">HbA1c over 3 checkups</span>
                  <TrendingDown className="w-4 h-4 text-teal-300" />
                </div>
                <svg
                  viewBox="0 0 260 64"
                  className="w-full h-14 overflow-visible"
                  role="img"
                  aria-label="Sample HbA1c trend improving from 6.4 percent to 5.8 percent"
                >
                  <defs>
                    <linearGradient id="aegisTrendStroke" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#F59E0B" />
                      <stop offset="55%" stopColor="#38BDF8" />
                      <stop offset="100%" stopColor="#2DD4BF" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M 14 14 C 72 18, 120 34, 134 36 C 182 42, 210 48, 246 50"
                    fill="none"
                    stroke="url(#aegisTrendStroke)"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />
                  <circle cx="14" cy="14" r="4.2" fill="#F59E0B" />
                  <circle cx="134" cy="36" r="4.2" fill="#38BDF8" />
                  <circle cx="246" cy="50" r="4.8" fill="#2DD4BF" />
                  <text x="14" y="62" fill="#94A3B8" fontSize="10">Jan · 6.4%</text>
                  <text x="110" y="62" fill="#94A3B8" fontSize="10">May · 6.0%</text>
                  <text x="198" y="62" fill="#5EEAD4" fontSize="10">Sep · 5.8%</text>
                </svg>
              </div>

              <div className="rounded-2xl bg-[#060E24]/85 border border-white/[0.09] p-4 flex flex-col justify-between gap-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-200 font-medium">Vitamin D (25-OH)</span>
                  <span className="font-semibold text-amber-300 tabular-nums">18 ng/mL · Low</span>
                </div>
                <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
                  <div className="h-full w-[30%] rounded-full bg-gradient-to-r from-amber-400 to-orange-400" />
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <span className="rounded-full bg-teal-500/15 border border-teal-400/30 px-2.5 py-0.5 text-[11px] text-teal-200">
                    HbA1c 5.8%
                  </span>
                  <span className="rounded-full bg-amber-500/15 border border-amber-400/30 px-2.5 py-0.5 text-[11px] text-amber-200">
                    Vit D 18
                  </span>
                  <span className="rounded-full bg-sky-500/15 border border-sky-400/30 px-2.5 py-0.5 text-[11px] text-sky-200">
                    ALT 34
                  </span>
                </div>
              </div>
            </div>
          </TiltSurface3D>

          {/* Card 2: Smartwatch & Readiness Vitals (Sky Accent) */}
          <TiltSurface3D
            maxTilt={4}
            glowColor="rgba(56, 189, 248, 0.24)"
            className="rounded-[26px] p-6"
          >
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="h-10 w-10 rounded-xl bg-sky-500/18 border border-sky-400/35 flex items-center justify-center text-sky-300">
                <Watch className="w-5 h-5" />
              </div>
              <span className="rounded-full bg-sky-500/15 border border-sky-400/30 px-2.5 py-0.5 text-[11px] font-semibold text-sky-200">
                Wearables Sync
              </span>
            </div>
            <h3 className="text-lg font-bold text-white mb-2">Smartwatch &amp; Readiness</h3>
            <p className="text-sm text-slate-300 leading-relaxed mb-5">
              See your daily Resting HR, HRV, and SpO2 right beside your lab results — matching the dashboard readiness ring.
            </p>
            <div className="grid grid-cols-3 gap-2 rounded-2xl bg-[#060E24]/85 border border-white/[0.09] p-3 text-center">
              <div>
                <div className="text-[10px] text-slate-400 uppercase">HR</div>
                <div className="text-sm font-bold text-sky-300 tabular-nums">64 bpm</div>
              </div>
              <div className="border-x border-white/10">
                <div className="text-[10px] text-slate-400 uppercase">SpO2</div>
                <div className="text-sm font-bold text-emerald-300 tabular-nums">98%</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400 uppercase">HRV</div>
                <div className="text-sm font-bold text-indigo-300 tabular-nums">62 ms</div>
              </div>
            </div>
          </TiltSurface3D>

          {/* Card 3: Medicine & Lab Safety Guard (Rose Accent) */}
          <TiltSurface3D
            maxTilt={4}
            glowColor="rgba(251, 113, 133, 0.24)"
            className="rounded-[26px] p-6"
          >
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="h-10 w-10 rounded-xl bg-rose-500/18 border border-rose-400/35 flex items-center justify-center text-rose-300">
                <Pill className="w-5 h-5" />
              </div>
              <span className="rounded-full bg-rose-500/15 border border-rose-400/30 px-2.5 py-0.5 text-[11px] font-semibold text-rose-200">
                TxGemma 9B Safety
              </span>
            </div>
            <h3 className="text-lg font-bold text-white mb-2">Medicine &amp; Lab Checks</h3>
            <p className="text-sm text-slate-300 leading-relaxed mb-5">
              Cross-check daily medicines against kidney, liver, and electrolyte labs with Google HAI-DEF TxGemma 9B pharmacology checks and deterministic CYP450/renal rules.
            </p>
            <div className="rounded-2xl bg-rose-500/[0.08] border border-rose-400/30 p-3.5 text-xs">
              <div className="flex items-center justify-between text-rose-200 font-semibold mb-1">
                <span>Check with doctor</span>
                <span>Sample note</span>
              </div>
              <p className="text-slate-200">
                BP medicine + Potassium reading — highlighted automatically for your next clinic review.
              </p>
            </div>
          </TiltSurface3D>

          {/* Card 4: Spoken Explanations in 3 Languages (Violet Accent) */}
          <TiltSurface3D
            maxTilt={4}
            glowColor="rgba(167, 139, 250, 0.24)"
            className="rounded-[26px] p-6"
          >
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="h-10 w-10 rounded-xl bg-violet-500/18 border border-violet-400/35 flex items-center justify-center text-violet-300">
                <Volume2 className="w-5 h-5" />
              </div>
              <span className="rounded-full bg-violet-500/15 border border-violet-400/30 px-2.5 py-0.5 text-[11px] font-semibold text-violet-200">
                EN · हिन्दी · मराठी
              </span>
            </div>
            <h3 className="text-lg font-bold text-white mb-2">Read or listen comfortably</h3>
            <p className="text-sm text-slate-300 leading-relaxed mb-5">
              Parents and elders don&apos;t have to squint at tiny medical fonts — tap Listen for calm voice explanations in their language.
            </p>
            <div className="rounded-2xl bg-[#060E24]/85 border border-white/[0.09] p-3.5 flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-violet-200">
                Natural Indian voice playback
              </span>
              <div className="flex items-end gap-1 h-4" aria-hidden="true">
                <span className="w-1 h-2 rounded-full bg-teal-300" />
                <span className="w-1 h-4 rounded-full bg-sky-300" />
                <span className="w-1 h-3 rounded-full bg-indigo-300" />
                <span className="w-1 h-4 rounded-full bg-violet-300" />
                <span className="w-1 h-2 rounded-full bg-teal-300" />
              </div>
            </div>
          </TiltSurface3D>

          {/* Card 5: Family Vault & Doctor Visit Prep (Emerald + Indigo) */}
          <TiltSurface3D
            maxTilt={4}
            glowColor="rgba(52, 211, 153, 0.22)"
            className="rounded-[26px] p-6"
          >
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="h-10 w-10 rounded-xl bg-emerald-500/18 border border-emerald-400/35 flex items-center justify-center text-emerald-300">
                <Users className="w-5 h-5" />
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/15 border border-indigo-400/30 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-200">
                <Stethoscope className="w-3 h-3" />
                Doctor Visit Prep
              </span>
            </div>
            <h3 className="text-lg font-bold text-white mb-2">Care for parents &amp; family</h3>
            <p className="text-sm text-slate-300 leading-relaxed mb-4">
              Separate timelines and 1-page Doctor Visit Prep summaries for every family member — zero hunting through WhatsApp chats.
            </p>
            <div className="rounded-2xl bg-[#060E24]/85 border border-white/[0.09] p-3.5">
              <div className="flex items-center gap-1.5 mb-2.5" role="group" aria-label="Preview family profiles">
                {FAMILY_PROFILES.map((profile) => {
                  const active = profile.id === selectedProfile;
                  return (
                    <button
                      key={profile.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelectedProfile(profile.id)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${
                        active
                          ? 'bg-emerald-400/20 text-emerald-200 border-emerald-400/40'
                          : 'bg-white/[0.04] text-slate-300 border-white/10 hover:text-white'
                      }`}
                    >
                      {profile.label}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center justify-between text-xs gap-2">
                <span className="text-white font-medium truncate">{activeProfile.note}</span>
                <span className="text-emerald-300 shrink-0 font-mono">{activeProfile.reports}</span>
              </div>
            </div>
          </TiltSurface3D>

          {/* Card 6: Medical Scan Visual Triage & Respiratory Wellness (Cyan + Teal) */}
          <TiltSurface3D
            maxTilt={4}
            glowColor="rgba(34, 211, 238, 0.24)"
            className="rounded-[26px] p-6"
          >
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="h-10 w-10 rounded-xl bg-cyan-500/18 border border-cyan-400/35 flex items-center justify-center text-cyan-300">
                <ScanLine className="w-5 h-5" />
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/15 border border-cyan-400/30 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-200">
                <Wind className="w-3 h-3" />
                Scan &amp; Breath AI
              </span>
            </div>
            <h3 className="text-lg font-bold text-white mb-2">Scan Triage &amp; Cough Wellness</h3>
            <p className="text-sm text-slate-300 leading-relaxed mb-4">
              Compare Chest X-rays, skin photos, or ECG strips alongside a prior scan, and run a 10-second cough/breath wellness check paired with your city&apos;s live AQI.
            </p>
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              <span className="rounded-full bg-cyan-500/15 border border-cyan-400/30 px-2.5 py-0.5 text-cyan-200">
                Chest X-Ray &amp; Skin
              </span>
              <span className="rounded-full bg-teal-500/15 border border-teal-400/30 px-2.5 py-0.5 text-teal-200">
                Follow-up Comparison
              </span>
              <span className="rounded-full bg-sky-500/15 border border-sky-400/30 px-2.5 py-0.5 text-sky-200">
                AQI + Breath Check
              </span>
            </div>
          </TiltSurface3D>

          {/* Card 7: Ambient Doctor Visit Scribe & Instant Calculators (Amber + Indigo) */}
          <TiltSurface3D
            maxTilt={3.5}
            glowColor="rgba(245, 158, 11, 0.22)"
            className="rounded-[26px] p-6 sm:p-7 lg:col-span-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-amber-400/18 border border-amber-400/35 flex items-center justify-center text-amber-300">
                  <Mic className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                    Visit Scribe &amp; Clinical Calculators
                  </span>
                  <h3 className="text-lg font-bold text-white">
                    Speak your visit notes in Hindi, Marathi, or Hinglish — plus instant kidney &amp; liver scores
                  </h3>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/15 border border-indigo-400/30 px-3 py-1 text-xs font-semibold text-indigo-200">
                <Calculator className="w-3.5 h-3.5" />
                Indian Cutoffs Built-In
              </span>
            </div>

            <p className="text-sm text-slate-300 leading-relaxed mb-4 max-w-2xl">
              Record a quick post-clinic voice note to build a structured follow-up sheet automatically, while built-in formula calculators compute your kidney filtration (eGFR), liver fibrosis index, insulin resistance, and South Asian BMI with zero math guesswork.
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="rounded-xl bg-[#060E24]/85 border border-white/[0.09] p-3">
                <div className="text-[10px] uppercase text-slate-400">Kidney Score</div>
                <div className="font-bold text-teal-300 mt-0.5">eGFR (CKD-EPI)</div>
              </div>
              <div className="rounded-xl bg-[#060E24]/85 border border-white/[0.09] p-3">
                <div className="text-[10px] uppercase text-slate-400">Liver Screen</div>
                <div className="font-bold text-sky-300 mt-0.5">FIB-4 Index</div>
              </div>
              <div className="rounded-xl bg-[#060E24]/85 border border-white/[0.09] p-3">
                <div className="text-[10px] uppercase text-slate-400">Metabolic</div>
                <div className="font-bold text-amber-300 mt-0.5">HOMA-IR &amp; BMI</div>
              </div>
              <div className="rounded-xl bg-[#060E24]/85 border border-white/[0.09] p-3">
                <div className="text-[10px] uppercase text-slate-400">OPD Scribe</div>
                <div className="font-bold text-indigo-300 mt-0.5">HI · MR · EN Voice</div>
              </div>
            </div>
          </TiltSurface3D>
        </div>
      </div>
    </section>
  );
};

export default OutcomeCards;
