import React from 'react';
import { Cloud, Cpu, Layers, Sparkles } from 'lucide-react';
import { TiltSurface3D } from './TiltSurface3D';

export interface StartupProgram {
  id: 'nvidia' | 'google' | 'aws' | 'microsoft';
  name: string;
  relation: string;
  verifiedDate: string;
  description: string;
  accentText: string;
  borderGlow: string;
  glowColor: string;
  pillBg: string;
  href: string;
  badgeSrc?: string;
  badgeAlt?: string;
  badgeWidth?: number;
  badgeHeight?: number;
  icon: React.ComponentType<{ className?: string }>;
}

export const STARTUP_PROGRAMS: ReadonlyArray<StartupProgram> = [
  {
    id: 'nvidia',
    name: 'NVIDIA Inception',
    relation: 'Member of NVIDIA Inception',
    verifiedDate: 'Nov 2026',
    description: 'NVIDIA L4 GPU acceleration & real-time Nemotron specialist safety auditing.',
    accentText: 'text-[#9ce827]',
    borderGlow: 'hover:border-[#76B900]/55',
    glowColor: 'rgba(118, 185, 0, 0.22)',
    pillBg: 'bg-[#76B900]/15 border-[#76B900]/40 text-[#b7f357]',
    href: 'https://www.nvidia.com/en-us/startups/',
    badgeSrc: '/nvidia-inception-badge.svg',
    badgeAlt: 'Member of the NVIDIA Inception program',
    badgeWidth: 118,
    badgeHeight: 32,
    icon: Cpu,
  },
  {
    id: 'google',
    name: 'Google for Startups',
    relation: 'Supported by Google for Startups Cloud Program',
    verifiedDate: 'Nov 2026',
    description: 'Vertex AI Gemini, HAI-DEF MedGemma 2 26B-A4B / TxGemma 9B / MedSigLIP-448 / HeAR medical models & Indian voice synthesis.',
    accentText: 'text-sky-300',
    borderGlow: 'hover:border-sky-400/55',
    glowColor: 'rgba(56, 189, 248, 0.24)',
    pillBg: 'bg-sky-500/15 border-sky-400/35 text-sky-200',
    href: 'https://cloud.google.com/startup',
    icon: Sparkles,
  },
  {
    id: 'aws',
    name: 'AWS Activate',
    relation: 'AWS Activate Startup Member',
    verifiedDate: 'Jun 2026',
    description: 'Mumbai Bedrock multi-model clinical consensus & Comprehend Medical ontology normalization.',
    accentText: 'text-amber-300',
    borderGlow: 'hover:border-amber-400/55',
    glowColor: 'rgba(245, 158, 11, 0.22)',
    pillBg: 'bg-amber-500/15 border-amber-400/35 text-amber-200',
    href: 'https://aws.amazon.com/activate/',
    icon: Cloud,
  },
  {
    id: 'microsoft',
    name: 'Microsoft for Startups',
    relation: 'Microsoft for Startups Founders Hub',
    verifiedDate: '2026',
    description: 'Enterprise developer ecosystem & AI scaling tools.',
    accentText: 'text-indigo-300',
    borderGlow: 'hover:border-indigo-400/55',
    glowColor: 'rgba(129, 140, 248, 0.24)',
    pillBg: 'bg-indigo-500/15 border-indigo-400/35 text-indigo-200',
    href: 'https://www.microsoft.com/en-us/startups',
    icon: Layers,
  },
];

export const ProgramsShowcase: React.FC = () => {
  return (
    <section
      id="programs"
      aria-label="Startup ecosystem and cloud programs"
      className="py-10 sm:py-14 px-6"
    >
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-sky-300 mb-1.5">
              Startup Ecosystem &amp; Cloud Recognition
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Built with{' '}
              <span className="aegis-aurora-text">global startup programs.</span>
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-300 max-w-md">
            Cloud infrastructure credits and startup support help us keep Aegis 100% free (₹0) for Indian families without selling personal health data.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {STARTUP_PROGRAMS.map((prog) => {
            const Icon = prog.icon;
            return (
              <a
                key={prog.id}
                href={prog.href}
                target="_blank"
                rel="noopener noreferrer"
                className="group block rounded-[24px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
              >
                <TiltSurface3D
                  maxTilt={4}
                  glowColor={prog.glowColor}
                  className={`rounded-[24px] p-5 h-full flex flex-col justify-between gap-4 ${prog.borderGlow}`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      {prog.badgeSrc ? (
                        <div className="inline-flex items-center rounded-xl bg-white px-3 py-2 border border-slate-200/90 shadow-md">
                          <img
                            src={prog.badgeSrc}
                            alt={prog.badgeAlt ?? prog.relation}
                            width={prog.badgeWidth ?? 118}
                            height={prog.badgeHeight ?? 32}
                            className="h-8 w-auto object-contain"
                          />
                        </div>
                      ) : (
                        <div
                          className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 border text-xs font-bold ${prog.pillBg}`}
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          <span>{prog.name}</span>
                        </div>
                      )}
                      <span className="shrink-0 rounded-full bg-white/[0.06] border border-white/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-200">
                        {prog.verifiedDate}
                      </span>
                    </div>

                    <div>
                      <h3 className={`text-sm font-bold ${prog.accentText}`}>
                        {prog.relation}
                      </h3>
                      <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
                        {prog.description}
                      </p>
                    </div>
                  </div>
                </TiltSurface3D>
              </a>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default ProgramsShowcase;
