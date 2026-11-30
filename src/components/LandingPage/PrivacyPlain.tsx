import React from 'react';
import { Lock, ShieldCheck, UserCheck } from 'lucide-react';

const PROMISES = [
  {
    icon: Lock,
    title: 'Your reports stay yours',
    description:
      'We never sell, rent, or share your family health reports with insurers, advertisers, or third-party data brokers.',
  },
  {
    icon: ShieldCheck,
    title: 'Private & stored in India',
    description:
      'Every report lives in your own encrypted private vault hosted in Mumbai. Export or delete any file — or your entire account — whenever you wish.',
  },
  {
    icon: UserCheck,
    title: 'A clear guide, never a replacement for your doctor',
    description:
      'Aegis translates confusing lab numbers and helps you prepare questions. Diagnoses and treatment decisions always belong to your doctor.',
  },
] as const;

export const PrivacyPlain: React.FC = () => {
  return (
    <section id="privacy" className="py-9 sm:py-16 px-6">
      <div className="max-w-6xl mx-auto">
        <div className="max-w-2xl mb-7">
          <p className="text-sm font-medium text-teal-300 mb-2">Privacy &amp; safety</p>
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
            Health records are deeply personal. We treat them that way.
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {PROMISES.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="aegis-hairline-surface rounded-[24px] p-6 flex flex-col gap-3"
              >
                <div className="h-10 w-10 rounded-xl bg-teal-400/12 border border-teal-400/25 flex items-center justify-center text-teal-300">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-white">{item.title}</h3>
                <p className="text-sm text-slate-300 leading-relaxed">{item.description}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default PrivacyPlain;
