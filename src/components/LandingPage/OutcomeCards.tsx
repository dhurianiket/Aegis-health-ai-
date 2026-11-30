import React, { useState } from 'react';
import { FileText, Stethoscope, TrendingDown, Users } from 'lucide-react';
import { TiltSurface3D } from './TiltSurface3D';

const FAMILY_PROFILES = [
  { id: 'self', label: 'You', reports: '4 reports', note: 'HbA1c improving (6.2% -> 5.8%)' },
  { id: 'mom', label: 'Mom', reports: '6 reports', note: 'Thyroid & Vitamin D tracked cleanly' },
  { id: 'dad', label: 'Dad', reports: '5 reports', note: 'Cholesterol & kidney markers steady' },
] as const;

export const OutcomeCards: React.FC = () => {
  const [selectedProfile, setSelectedProfile] = useState<(typeof FAMILY_PROFILES)[number]['id']>('mom');
  const activeProfile = FAMILY_PROFILES.find((p) => p.id === selectedProfile) ?? FAMILY_PROFILES[0];

  return (
    <section id="outcomes" className="py-9 sm:py-16 px-6">
      <div className="max-w-6xl mx-auto">
        <div className="max-w-2xl mb-7">
          <p className="text-sm font-medium text-teal-300 mb-2">What you get</p>
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
            Built for real Indian families, not hospital software teams.
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Card 1: Understand every number */}
          <TiltSurface3D maxTilt={4} glowColor="rgba(45, 212, 191, 0.14)" className="rounded-[26px] p-6 sm:p-7">
            <div className="flex items-center gap-3 mb-4">
              <div className="h-10 w-10 rounded-xl bg-teal-400/12 border border-teal-400/25 flex items-center justify-center text-teal-300">
                <FileText className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-white">Understand every report</h3>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed mb-5">
              See which results are safely in range and which ones deserve a conversation — explained without intimidating medical jargon.
            </p>
            <div className="rounded-2xl bg-[#040B16]/75 border border-white/[0.08] p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-200 font-medium">Vitamin D (25-OH)</span>
                <span className="font-semibold text-amber-300 tabular-nums">18 ng/mL · Low</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                <div className="h-full w-[28%] rounded-full bg-amber-400" />
              </div>
              <p className="text-xs text-slate-400">
                Common across India — ask your doctor about sunlight and safe replenishment.
              </p>
            </div>
          </TiltSurface3D>

          {/* Card 2: Track trends over months */}
          <TiltSurface3D maxTilt={4} glowColor="rgba(45, 212, 191, 0.14)" className="rounded-[26px] p-6 sm:p-7">
            <div className="flex items-center gap-3 mb-4">
              <div className="h-10 w-10 rounded-xl bg-teal-400/12 border border-teal-400/25 flex items-center justify-center text-teal-300">
                <TrendingDown className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-white">See progress over months</h3>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed mb-5">
              Even when you switch labs between checkups, Aegis lines up your past reports so you can see whether things are moving the right way.
            </p>
            <div className="rounded-2xl bg-[#040B16]/75 border border-white/[0.08] p-4">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="text-slate-200 font-medium">HbA1c over 3 checkups</span>
                <span className="text-teal-300 font-semibold tabular-nums">6.4% → 5.8%</span>
              </div>
              <svg
                viewBox="0 0 260 64"
                className="w-full h-14 overflow-visible"
                role="img"
                aria-label="Sample HbA1c trend improving from 6.4 percent to 5.8 percent"
              >
                <path
                  d="M 14 14 C 72 18, 120 34, 134 36 C 182 42, 210 48, 246 50"
                  fill="none"
                  stroke="#2DD4BF"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <circle cx="14" cy="14" r="4" fill="#F59E0B" />
                <circle cx="134" cy="36" r="4" fill="#2DD4BF" />
                <circle cx="246" cy="50" r="4.5" fill="#2DD4BF" />
                <text x="14" y="62" fill="#94A3B8" fontSize="10">Jan · 6.4%</text>
                <text x="112" y="62" fill="#94A3B8" fontSize="10">May · 6.0%</text>
                <text x="202" y="62" fill="#5EEAD4" fontSize="10">Sep · 5.8%</text>
              </svg>
            </div>
          </TiltSurface3D>

          {/* Card 3: Doctor Visit Prep */}
          <TiltSurface3D maxTilt={4} glowColor="rgba(45, 212, 191, 0.14)" className="rounded-[26px] p-6 sm:p-7">
            <div className="flex items-center gap-3 mb-4">
              <div className="h-10 w-10 rounded-xl bg-teal-400/12 border border-teal-400/25 flex items-center justify-center text-teal-300">
                <Stethoscope className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-white">Walk in ready for your doctor</h3>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed mb-5">
              Appointments go by fast. Bring a tidy 1-page Doctor Visit Prep sheet showing what changed, your active medicines, and the top questions to ask.
            </p>
            <div className="rounded-2xl bg-[#040B16]/75 border border-white/[0.08] p-4 space-y-2 text-xs text-slate-300">
              <div className="flex items-center justify-between text-slate-400 pb-1.5 border-b border-white/[0.07]">
                <span className="font-medium text-white">Doctor Visit Prep summary</span>
                <span>1 page · printable</span>
              </div>
              <p>• Key change: HbA1c down 0.6% since January</p>
              <p>• Ask doctor: Should we check Vitamin B12 alongside Vitamin D?</p>
            </div>
          </TiltSurface3D>

          {/* Card 4: Care for parents & family */}
          <TiltSurface3D maxTilt={4} glowColor="rgba(45, 212, 191, 0.14)" className="rounded-[26px] p-6 sm:p-7">
            <div className="flex items-center gap-3 mb-4">
              <div className="h-10 w-10 rounded-xl bg-teal-400/12 border border-teal-400/25 flex items-center justify-center text-teal-300">
                <Users className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-white">Care for parents &amp; family</h3>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed mb-5">
              Keep your parents&apos; reports neatly separated from your own — no digging through old WhatsApp chats at the clinic desk.
            </p>
            <div className="rounded-2xl bg-[#040B16]/75 border border-white/[0.08] p-4">
              <div className="flex items-center gap-1.5 mb-3" role="group" aria-label="Preview family profiles">
                {FAMILY_PROFILES.map((profile) => {
                  const active = profile.id === selectedProfile;
                  return (
                    <button
                      key={profile.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelectedProfile(profile.id)}
                      className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${
                        active
                          ? 'bg-teal-400/18 text-teal-200 border-teal-400/35'
                          : 'bg-white/[0.03] text-slate-300 border-white/10 hover:text-white'
                      }`}
                    >
                      {profile.label}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-white font-medium">{activeProfile.note}</span>
                <span className="text-slate-400 shrink-0 ml-2">{activeProfile.reports}</span>
              </div>
            </div>
          </TiltSurface3D>
        </div>
      </div>
    </section>
  );
};

export default OutcomeCards;
