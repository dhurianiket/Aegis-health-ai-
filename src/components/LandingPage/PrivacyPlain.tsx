import React from 'react';
import { Lock, ShieldCheck, UserCheck } from 'lucide-react';
import { TiltSurface3D } from './TiltSurface3D';

const PROMISES = [
  {
    icon: Lock,
    accentClass: 'bg-teal-500/18 border-teal-400/35 text-teal-300',
    glow: 'rgba(45, 212, 191, 0.22)',
    title: 'Your reports stay yours',
    description:
      'We never sell, rent, or share your family health reports with insurers, advertisers, or third-party data brokers.',
  },
  {
    icon: ShieldCheck,
    accentClass: 'bg-sky-500/18 border-sky-400/35 text-sky-300',
    glow: 'rgba(56, 189, 248, 0.22)',
    title: 'Private & stored in India',
    description:
      'Every report lives in your own encrypted private vault hosted in Mumbai. Export or delete any file — or your entire account — whenever you wish.',
  },
  {
    icon: UserCheck,
    accentClass: 'bg-indigo-500/18 border-indigo-400/35 text-indigo-300',
    glow: 'rgba(129, 140, 248, 0.22)',
    title: 'A clear guide, never a replacement for your doctor',
    description:
      'Aegis translates confusing lab numbers and helps you prepare questions. Diagnoses and treatment decisions always belong to your doctor.',
  },
] as const;

export const PrivacyPlain: React.FC = () => {
  return (
    <section id="privacy" className="py-12 sm:py-18 px-6">
      <div className="max-w-6xl mx-auto">
        <div className="max-w-2xl mb-8">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-sky-300 mb-2">
            Privacy &amp; safety
          </p>
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
            Health records are deeply personal.{' '}
            <span className="aegis-aurora-text">We treat them that way.</span>
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {PROMISES.map((item) => {
            const Icon = item.icon;
            return (
              <TiltSurface3D
                key={item.title}
                maxTilt={3.5}
                glowColor={item.glow}
                className="rounded-[24px] p-6 flex flex-col gap-3"
              >
                <div
                  className={`h-10 w-10 rounded-xl border flex items-center justify-center ${item.accentClass}`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-white">{item.title}</h3>
                <p className="text-sm text-slate-300 leading-relaxed">{item.description}</p>
              </TiltSurface3D>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default PrivacyPlain;
