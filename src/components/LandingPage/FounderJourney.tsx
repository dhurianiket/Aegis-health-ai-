import React, { useRef } from 'react';
import {
  ArrowUpRight,
  Award,
  Building2,
  Cpu,
  Github,
  Linkedin,
  MapPin,
  Rocket,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { TiltSurface3D } from './TiltSurface3D';

export interface FounderMilestone {
  id: string;
  date: string;
  tag: string;
  title: string;
  detail: string;
  dotColor: string;
  badgeClass: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const FOUNDER_MILESTONES: ReadonlyArray<FounderMilestone> = [
  {
    id: 'founded',
    date: 'May 2026',
    tag: 'Launched',
    title: 'Aegis Health AI launched in Mumbai',
    detail: 'aegishealthai.co.in launched May 13, 2026 to turn dense Indian lab PDFs into calm, plain-language family explanations.',
    dotColor: '#2DD4BF',
    badgeClass: 'bg-teal-500/15 text-teal-200 border-teal-400/35',
    icon: Rocket,
  },
  {
    id: 'msme',
    date: 'June 2026',
    tag: 'Registered',
    title: 'MSME Udyam & AWS Activate',
    detail: 'Incorporated June 1, 2026; Govt. of India MSME Udyam (UDYAM-MH-33-0782403) registered June 5; AWS Activate approved June 9.',
    dotColor: '#38BDF8',
    badgeClass: 'bg-sky-500/15 text-sky-200 border-sky-400/35',
    icon: Building2,
  },
  {
    id: 'programs',
    date: 'Nov 2026',
    tag: 'Global Programs',
    title: 'NVIDIA Inception & Google Cloud',
    detail: 'Accepted into NVIDIA Inception (Nov 5) and Google for Startups Cloud Program (Nov 24), alongside Microsoft for Startups Founders Hub (2026).',
    dotColor: '#34D399',
    badgeClass: 'bg-emerald-500/15 text-emerald-200 border-emerald-400/35',
    icon: Award,
  },
  {
    id: 'platform',
    date: 'Nov 2026',
    tag: 'Live Product',
    title: '3D Twins, 4-Model HAI-DEF L4 GPUs & Voice Scribe',
    detail: 'NIH 3D anatomy, EN / हिन्दी / मराठी audio MP3 briefs, zero-login clinical calculators (/tools), Mumbai DICOM/FHIR vaults, and live scale-to-zero Google HAI-DEF MedGemma 2 26B-A4B, TxGemma 9B pharmacology, MedSigLIP-448, and HeAR.',
    dotColor: '#818CF8',
    badgeClass: 'bg-indigo-500/15 text-indigo-200 border-indigo-400/35',
    icon: Cpu,
  },
  {
    id: 'abdm',
    date: 'In Progress',
    tag: 'Roadmap',
    title: 'ABDM Interoperability Milestones',
    detail: 'Engineering toward Ayushman Bharat Digital Mission (ABDM M1–M3) and clinic handoff readiness.',
    dotColor: '#A78BFA',
    badgeClass: 'bg-violet-500/15 text-violet-200 border-violet-400/35',
    icon: ShieldCheck,
  },
];

export const FounderJourney: React.FC = () => {
  const sectionRef = useRef<HTMLElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start 0.85', 'end 0.55'],
  });
  const lineScaleX = useTransform(scrollYProgress, [0, 1], [0.15, 1]);

  return (
    <section id="founder" ref={sectionRef} className="py-12 sm:py-20 px-6 relative">
      <div className="max-w-6xl mx-auto space-y-10">
        {/* Section Heading */}
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-300 mb-2">
            Founder &amp; Milestones
          </p>
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
            Engineered in Mumbai for{' '}
            <span className="aegis-aurora-text">every Indian household.</span>
          </h2>
        </div>

        {/* Heroic Aurora Founder Card */}
        <TiltSurface3D
          maxTilt={3}
          glowColor="rgba(56, 189, 248, 0.22)"
          className="aegis-conic-border rounded-[30px] p-6 sm:p-9"
        >
          <div className="flex flex-col lg:flex-row items-center lg:items-start gap-7 lg:gap-9">
            {/* Portrait framed in luminous aurora ring */}
            <div className="relative shrink-0">
              <div
                aria-hidden="true"
                className="absolute -inset-2 rounded-full opacity-70 blur-xl"
                style={{
                  background:
                    'linear-gradient(135deg, rgba(45,212,191,0.55), rgba(56,189,248,0.45), rgba(129,140,248,0.55))',
                }}
              />
              <div className="relative p-1 rounded-full bg-gradient-to-br from-teal-300 via-sky-400 to-indigo-400 shadow-2xl">
                <img
                  src="/founder-aniket.webp"
                  alt="Aniket Rajesh Dhuri — Founder & Lead Systems Architect of Aegis Health AI"
                  width={160}
                  height={160}
                  loading="lazy"
                  className="w-32 h-32 sm:w-40 sm:h-40 rounded-full object-cover object-[center_30%] bg-[#081434]"
                />
              </div>
            </div>

            <div className="flex-1 text-center lg:text-left">
              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2 mb-3">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-500/15 border border-teal-400/35 px-3 py-1 text-xs font-semibold text-teal-200">
                  <Sparkles className="w-3.5 h-3.5 text-teal-300" />
                  Founder &amp; Lead AI Systems Architect
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/15 border border-sky-400/35 px-3 py-1 text-xs font-semibold text-sky-200">
                  <MapPin className="w-3.5 h-3.5 text-sky-300" />
                  Mumbai, Maharashtra, India
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] border border-white/15 px-3 py-1 text-xs font-mono text-slate-200">
                  MSME: UDYAM-MH-33-0782403
                </span>
              </div>

              <h3 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
                Aniket Rajesh Dhuri
              </h3>

              <p className="mt-3 text-sm sm:text-base text-slate-200 leading-relaxed max-w-3xl">
                I built Aegis Health AI in Mumbai after seeing how stressful it is for Indian families to decipher multi-page blood tests right before a short doctor consultation. Our mission is simple: turn confusing numbers into calm, plain-language understanding in English, Hindi, and Marathi — completely free for families.
              </p>

              <blockquote className="mt-4 border-l-2 border-teal-400/70 pl-4 py-1 text-left text-xs sm:text-sm italic text-sky-100/90 bg-sky-500/[0.06] rounded-r-xl max-w-2xl mx-auto lg:mx-0">
                &ldquo;When parents understand what their lab numbers actually mean, fear turns into calm, prepared conversations with their doctor.&rdquo;
              </blockquote>

              <div className="mt-5 flex flex-wrap items-center justify-center lg:justify-start gap-2.5">
                <a
                  href="https://aniket.aegishealthai.co.in/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-teal-400/20 to-sky-400/20 hover:from-teal-400/30 hover:to-sky-400/30 border border-teal-400/40 px-4 py-2 text-xs font-bold text-teal-100 transition-colors duration-150"
                >
                  <Sparkles className="w-3.5 h-3.5 text-teal-300" />
                  <span>Founder Portfolio</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-teal-300" />
                </a>
                <a
                  href="https://www.linkedin.com/in/aniket-dhuri-273094225"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-full bg-sky-500/18 hover:bg-sky-500/28 border border-sky-400/40 px-4 py-2 text-xs font-bold text-sky-100 transition-colors duration-150"
                >
                  <Linkedin className="w-3.5 h-3.5 text-sky-300" />
                  <span>LinkedIn</span>
                </a>
                <a
                  href="https://github.com/dhurianiket/Aegis-health-ai-"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-full bg-indigo-500/18 hover:bg-indigo-500/28 border border-indigo-400/40 px-4 py-2 text-xs font-bold text-indigo-100 transition-colors duration-150"
                >
                  <Github className="w-3.5 h-3.5 text-indigo-300" />
                  <span>GitHub</span>
                </a>
              </div>
            </div>
          </div>
        </TiltSurface3D>

        {/* Scroll-Animated Milestone Journey */}
        <div className="relative pt-2">
          {/* Animated desktop progress beam */}
          <div
            aria-hidden="true"
            className="hidden lg:block absolute top-[26px] left-8 right-8 h-[2px] bg-white/10 rounded-full overflow-hidden"
          >
            <motion.div
              style={prefersReducedMotion ? undefined : { scaleX: lineScaleX }}
              className="h-full origin-left bg-gradient-to-r from-teal-400 via-sky-400 via-indigo-400 to-violet-400"
            />
          </div>

          <ol className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
            {FOUNDER_MILESTONES.map((item) => {
              const Icon = item.icon;
              return (
                <li
                  key={item.id}
                  className="relative aegis-hairline-surface rounded-[22px] p-4.5 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="h-8 w-8 rounded-xl flex items-center justify-center border border-white/15 bg-[#07112B]"
                        style={{ boxShadow: `0 0 20px -4px ${item.dotColor}80` }}
                      >
                        <Icon className="w-4 h-4 text-white" />
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider border ${item.badgeClass}`}
                      >
                        {item.date}
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-white leading-snug">{item.title}</h3>
                    <p className="text-xs text-slate-300 leading-relaxed">{item.detail}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
};

export default FounderJourney;
