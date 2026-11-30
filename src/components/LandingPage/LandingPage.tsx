import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Github,
  Linkedin,
  Mail,
  MapPin,
  Menu,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion, useScroll, useSpring } from 'motion/react';
import { useAuth } from '../../context/AuthContext';
import { ErrorBoundary } from '../ErrorBoundary';
import LegalModal from './LegalModal';
import { AuthLoginModal } from '../Auth/AuthLoginModal';
import {
  BODY_ATLAS_MARKERS,
  getMarkerById,
  type AtlasLanguage,
  type BodyAtlasMarker,
} from './bodyAtlasData';
import { HeroReportExplainer } from './HeroReportExplainer';
import { ProblemReveal } from './ProblemReveal';
import { HowItWorksStory } from './HowItWorksStory';
import { OutcomeCards } from './OutcomeCards';
import { PrivacyPlain } from './PrivacyPlain';
import { ForTechnicalReaders } from './ForTechnicalReaders';
import { Faq } from './Faq';

const BodyAtlas3D = lazy(() =>
  import('./BodyAtlas3D').then((m) => ({ default: m.BodyAtlas3D })),
);

const EASE_OUT = [0.23, 1, 0.32, 1] as const;

const NAV_LINKS = [
  { href: '#how-it-works', label: 'How it works' },
  { href: '#outcomes', label: 'What you get' },
  { href: '#privacy', label: 'Privacy' },
  { href: '#pricing', label: 'Free' },
  { href: '#faq', label: 'FAQ' },
] as const;

const GUIDE_LINKS = [
  { title: 'How It Works', href: '/how-it-works.html' },
  { title: 'HbA1c Blood Sugar Guide', href: '/blog-hba1c.html' },
  { title: 'CBC Blood Test Explainer', href: '/blog-cbc.html' },
  { title: 'About Us', href: '/about.html' },
  { title: 'Security First', href: '/security.html' },
  { title: 'Engineering Playbook', href: '/engineering-playbook.html' },
] as const;

const FREE_ACCESS_COLUMNS = [
  {
    heading: 'Clear report explanations',
    points: [
      'Upload blood & lab PDFs or phone photos',
      'Plain-language breakdown of every number',
      'English, Hindi & Marathi reading and voice',
    ],
  },
  {
    heading: 'Family & long-term tracking',
    points: [
      'Separate profiles for you and your parents',
      'Compare results across labs over months',
      'Medicine notes alongside your lab values',
    ],
  },
  {
    heading: 'Ready for your doctor',
    points: [
      '1-page Doctor Visit Prep summary',
      'Focused questions to ask in clinic',
      'Export or delete your data anytime',
    ],
  },
] as const;

const AtlasLoadingShell: React.FC = () => (
  <div className="w-full h-[320px] sm:h-[410px] lg:h-[490px] rounded-[28px] bg-[#061121] border border-white/[0.11] flex items-center justify-center">
    <div className="text-center space-y-2">
      <div className="mx-auto h-10 w-10 rounded-full border border-teal-400/35 bg-teal-400/10 flex items-center justify-center">
        <ShieldCheck className="w-5 h-5 text-teal-300" />
      </div>
      <p className="text-xs text-slate-400">Preparing interactive 3D body…</p>
    </div>
  </div>
);

export default function LandingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();

  const [activeMarkerId, setActiveMarkerId] = useState<BodyAtlasMarker['id']>(
    BODY_ATLAS_MARKERS[0].id,
  );
  const [language, setLanguage] = useState<AtlasLanguage>('en');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [legalModalOpen, setLegalModalOpen] = useState(false);
  const [legalModalType, setLegalModalType] = useState<'privacy' | 'terms'>('privacy');

  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 30,
    restDelta: 0.001,
  });

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const handleOpenApp = (e?: React.MouseEvent) => {
    if (user) {
      if (!e) navigate('/dashboard');
      return;
    }
    if (e) e.preventDefault();
    setMobileMenuOpen(false);
    setIsLoginModalOpen(true);
  };

  const activeMarker = getMarkerById(activeMarkerId);

  return (
    <ErrorBoundary>
      <div
        data-landing-dark="true"
        className="min-h-screen bg-[#040B16] text-slate-50 font-sans relative overflow-x-clip selection:bg-teal-500/30"
      >
        {/* Subtle top scroll hairline */}
        {!prefersReducedMotion && (
          <motion.div
            aria-hidden="true"
            style={{ scaleX: smoothProgress }}
            className="fixed top-0 left-0 right-0 h-[2px] origin-left bg-teal-400/80 z-50 pointer-events-none"
          />
        )}

        {/* Quiet ambient obsidian light + whisper film grain */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0"
          style={{
            background:
              'radial-gradient(75% 45% at 50% 0%, rgba(45, 212, 191, 0.09) 0%, rgba(15, 118, 110, 0.03) 45%, transparent 75%)',
          }}
        />
        <div
          aria-hidden="true"
          className="aegis-film-grain pointer-events-none fixed inset-0 z-0 opacity-[0.03]"
        />

        {/* ─── NAVIGATION ─── */}
        <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#040B16]/82 backdrop-blur-xl">
          <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
            <a
              href="#hero"
              className="inline-flex items-center gap-2.5 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 rounded-lg"
            >
              <ShieldCheck className="w-6 h-6 text-teal-400" strokeWidth={2} />
              <span className="font-bold tracking-[0.16em] text-base">AEGIS</span>
            </a>

            <nav aria-label="Primary" className="hidden md:flex items-center gap-7">
              {NAV_LINKS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="text-sm text-slate-300 hover:text-white transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 rounded-md px-1 py-0.5"
                >
                  {item.label}
                </a>
              ))}
            </nav>

            <div className="hidden md:flex items-center gap-3">
              {!user && (
                <button
                  type="button"
                  onClick={() => setIsLoginModalOpen(true)}
                  className="px-3.5 py-2 text-sm font-medium text-slate-300 hover:text-white transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 rounded-full"
                >
                  Sign in
                </button>
              )}
              <Link
                to="/dashboard"
                onClick={handleOpenApp}
                className="inline-flex items-center gap-1.5 rounded-full bg-teal-400 hover:bg-teal-300 text-[#040B16] font-semibold text-sm px-4 py-2 transition-[background-color,transform] duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#040B16]"
              >
                <span>{user ? 'Open app' : 'Upload a report'}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              className="md:hidden inline-flex items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] p-2 text-slate-200 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>

          {mobileMenuOpen && (
            <div className="md:hidden border-t border-white/10 bg-[#050F1E] px-6 py-4 space-y-3">
              <nav aria-label="Mobile" className="flex flex-col space-y-2">
                {NAV_LINKS.map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="py-2 text-sm text-slate-200 hover:text-teal-300"
                  >
                    {item.label}
                  </a>
                ))}
              </nav>
              <div className="pt-2 border-t border-white/10 flex flex-col gap-2">
                <Link
                  to="/dashboard"
                  onClick={handleOpenApp}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-teal-400 text-[#040B16] font-semibold text-sm px-4 py-2.5"
                >
                  <span>{user ? 'Open app' : 'Upload a report — free'}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          )}
        </header>

        <main className="relative z-10">
          {/* ─── HERO: PLAIN PROMISE + INTERACTIVE 3D BODY ATLAS ─── */}
          <section id="hero" className="pt-6 pb-8 sm:pt-8 sm:pb-10 px-6">
            <div className="max-w-6xl mx-auto">
              {/* Concise consumer headline & dual CTA */}
              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: EASE_OUT }}
                className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-6 sm:mb-7"
              >
                <div className="max-w-2xl">
                  <p className="inline-flex items-center gap-2 rounded-full border border-teal-400/25 bg-teal-500/[0.08] px-3 py-1 text-xs font-medium text-teal-200 mb-3.5">
                    Free health report companion for Indian families
                  </p>

                  <h1 className="text-[2.15rem] sm:text-5xl lg:text-[3.25rem] font-bold tracking-[-0.03em] leading-[1.05] text-white">
                    <span className="block">Your blood report,</span>
                    <span className="block text-teal-300">explained in plain words.</span>
                  </h1>

                  <p className="mt-3 text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
                    Upload any lab PDF or phone photo. See what each test means on an interactive 3D body, listen in English, Hindi, or Marathi, and get a tidy Doctor Visit Prep summary.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0 lg:pb-1">
                  <Link
                    to="/dashboard"
                    onClick={handleOpenApp}
                    className="inline-flex items-center gap-2 rounded-full bg-teal-400 hover:bg-teal-300 text-[#040B16] font-semibold text-sm px-5 py-3 transition-[background-color,transform] duration-150 active:scale-[0.97] shadow-[0_10px_30px_-8px_rgba(45,212,191,0.5)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#040B16]"
                  >
                    <span>Upload your report — free</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>

                  <a
                    href="#body-atlas"
                    className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] hover:bg-white/[0.08] text-slate-100 font-medium text-sm px-4 py-3 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
                  >
                    <span>Try the sample report</span>
                  </a>
                </div>
              </motion.div>

              {/* Interactive 3D Body Atlas + Sample Blood Report Explainer */}
              <div
                id="body-atlas"
                className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-stretch"
              >
                <div className="lg:col-span-6">
                  <Suspense fallback={<AtlasLoadingShell />}>
                    <BodyAtlas3D
                      activeMarker={activeMarker}
                      onSelectMarker={setActiveMarkerId}
                    />
                  </Suspense>
                </div>

                <div className="lg:col-span-6 flex">
                  <div className="w-full">
                    <HeroReportExplainer
                      activeMarker={activeMarker}
                      onSelectMarker={setActiveMarkerId}
                      language={language}
                      onSelectLanguage={setLanguage}
                    />
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* ─── SLIM VERIFIABLE TRUST STRIP ─── */}
          <section aria-label="Key facts and startup programs" className="px-6 pb-8">
            <div className="max-w-6xl mx-auto rounded-2xl border border-white/[0.09] bg-[#061121]/75 px-5 py-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs sm:text-sm text-slate-200">
                <span className="inline-flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-teal-400" />
                  Free for families (₹0)
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-teal-400" />
                  English, Hindi &amp; Marathi
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-teal-400" />
                  Private · Stored in India
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <a
                  href="https://www.nvidia.com/en-us/startups/"
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Aegis Health AI is a member of the NVIDIA Inception program"
                  className="inline-flex items-center rounded-lg bg-white px-2 py-1 border border-slate-200/80"
                >
                  <img
                    src="/nvidia-inception-badge.svg"
                    alt="Member of NVIDIA Inception"
                    width={92}
                    height={24}
                    className="h-5 w-auto object-contain"
                  />
                </a>
                <span className="text-xs text-slate-300 border border-white/10 rounded-lg px-2.5 py-1 bg-white/[0.03]">
                  Google for Startups Cloud Program
                </span>
              </div>
            </div>
          </section>

          {/* ─── BEFORE / AFTER REVEAL ─── */}
          <ProblemReveal />

          {/* ─── HOW IT WORKS (3 QUIET STEPS) ─── */}
          <HowItWorksStory />

          {/* ─── WHAT YOU GET (4 PLAIN OUTCOMES) ─── */}
          <OutcomeCards />

          {/* ─── PRIVACY IN PLAIN WORDS + COLLAPSED TECHNICAL DISCLOSURE ─── */}
          <PrivacyPlain />
          <ForTechnicalReaders />

          {/* ─── FREE ACCESS (#pricing) ─── */}
          <section id="pricing" className="py-9 sm:py-16 px-6">
            <div className="max-w-6xl mx-auto">
              <div className="aegis-hairline-surface rounded-[30px] p-7 sm:p-10">
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-white/10">
                  <div className="max-w-2xl">
                    <p className="text-sm font-medium text-teal-300 mb-2">
                      100% Free for Families
                    </p>
                    <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
                      Everything included. ₹0, no credit card.
                    </h2>
                    <p className="mt-3 text-sm sm:text-base text-slate-300 leading-relaxed">
                      Understanding your own blood test shouldn&apos;t sit behind a paywall. Sign in only when you want to upload and keep your family&apos;s reports private.
                    </p>
                  </div>

                  <div className="shrink-0">
                    <Link
                      to="/dashboard"
                      onClick={handleOpenApp}
                      className="inline-flex items-center gap-2 rounded-full bg-teal-400 hover:bg-teal-300 text-[#040B16] font-semibold text-sm sm:text-base px-6 py-3 transition-[background-color,transform] duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300"
                    >
                      <span>Open your free workspace</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-8">
                  {FREE_ACCESS_COLUMNS.map((col) => (
                    <div key={col.heading} className="space-y-3">
                      <h3 className="text-base font-bold text-white">{col.heading}</h3>
                      <ul className="space-y-2.5">
                        {col.points.map((point) => (
                          <li key={point} className="flex items-start gap-2.5 text-sm text-slate-300">
                            <Check className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
                            <span>{point}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* ─── FAQ ─── */}
          <Faq />

          {/* ─── COMPACT FOUNDER NOTE & FINAL CTA ─── */}
          <section className="py-9 sm:py-16 px-6">
            <div className="max-w-4xl mx-auto space-y-12">
              <div className="aegis-hairline-surface rounded-[28px] p-6 sm:p-8">
                <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
                  <img
                    src="/founder-aniket.webp"
                    alt="Aniket Rajesh Dhuri, Founder of Aegis Health AI"
                    width={128}
                    height={128}
                    loading="lazy"
                    className="w-28 h-28 sm:w-32 sm:h-32 shrink-0 rounded-full object-cover object-[center_32%] border border-teal-400/40 bg-slate-900"
                  />
                  <div className="text-center sm:text-left">
                    <p className="text-xs font-medium text-teal-300 mb-1">
                      Built in Maharashtra, India
                    </p>
                    <h2 className="text-xl font-bold text-white">
                      A note from Aniket Rajesh Dhuri
                    </h2>
                    <p className="mt-2.5 text-sm text-slate-300 leading-relaxed">
                      I built Aegis Health AI in Dombivli, Thane after seeing how hard it is for families to make sense of multi-page blood tests before a short clinic visit. Our goal is simple: turn stressful pathology numbers into calm, plain-language clarity in your own language.
                    </p>
                    <div className="mt-4 flex flex-wrap items-center justify-center sm:justify-start gap-3 text-xs">
                      <a
                        href="https://aniket.aegishealthai.co.in/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] hover:bg-white/[0.08] px-3 py-1.5 text-slate-200 transition-colors duration-150"
                      >
                        <span>Portfolio</span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-teal-300" />
                      </a>
                      <a
                        href="https://www.linkedin.com/in/aniket-dhuri-273094225"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] hover:bg-white/[0.08] px-3 py-1.5 text-slate-200 transition-colors duration-150"
                      >
                        <Linkedin className="w-3.5 h-3.5 text-teal-300" />
                        <span>LinkedIn</span>
                      </a>
                      <a
                        href="https://github.com/dhurianiket/Aegis-health-ai-"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] hover:bg-white/[0.08] px-3 py-1.5 text-slate-200 transition-colors duration-150"
                      >
                        <Github className="w-3.5 h-3.5 text-teal-300" />
                        <span>GitHub</span>
                      </a>
                      <span className="text-slate-400 font-mono">
                        MSME: UDYAM-MH-33-0782403
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="text-center space-y-4">
                <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
                  Ready to make sense of your next report?
                </h2>
                <p className="text-sm sm:text-base text-slate-300 max-w-lg mx-auto">
                  Upload a blood test PDF or phone photo in seconds — free for you and your family.
                </p>
                <div className="pt-1">
                  <Link
                    to="/dashboard"
                    onClick={handleOpenApp}
                    className="inline-flex items-center gap-2 rounded-full bg-white hover:bg-teal-50 text-[#040B16] font-semibold text-sm sm:text-base px-7 py-3.5 transition-[background-color,transform] duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300"
                  >
                    <span>Open Aegis Health AI</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            </div>
          </section>

          {/* ─── FOOTER ─── */}
          <footer className="border-t border-white/10 pt-14 pb-12 px-6 bg-[#030811]">
            <div className="max-w-6xl mx-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-8 pb-10 border-b border-white/10">
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <ShieldCheck className="w-5 h-5 text-teal-400" />
                    <span className="font-bold tracking-[0.16em] text-white text-base">AEGIS</span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed max-w-xs">
                    Plain-language lab report explanations and Doctor Visit Prep for Indian families.
                  </p>
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-white uppercase tracking-wider mb-3">
                    Product &amp; Guides
                  </h3>
                  <ul className="space-y-2 text-xs">
                    <li>
                      <Link
                        to="/dashboard"
                        onClick={handleOpenApp}
                        className="text-teal-300 hover:text-teal-200 font-medium"
                      >
                        Open Workspace
                      </Link>
                    </li>
                    {GUIDE_LINKS.map((item) => (
                      <li key={item.href}>
                        <Link
                          to={item.href}
                          className="text-slate-400 hover:text-teal-300 transition-colors duration-150"
                        >
                          {item.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-white uppercase tracking-wider mb-3">
                    Contact
                  </h3>
                  <ul className="space-y-2 text-xs text-slate-400">
                    <li>
                      <a
                        href="mailto:founder@aegishealthai.co.in"
                        className="inline-flex items-center gap-1.5 hover:text-teal-300 transition-colors duration-150"
                      >
                        <Mail className="w-3.5 h-3.5 shrink-0" />
                        <span>founder@aegishealthai.co.in</span>
                      </a>
                    </li>
                    <li>
                      <a
                        href="mailto:support@aegishealthai.co.in"
                        className="inline-flex items-center gap-1.5 hover:text-teal-300 transition-colors duration-150"
                      >
                        <Mail className="w-3.5 h-3.5 shrink-0" />
                        <span>support@aegishealthai.co.in</span>
                      </a>
                    </li>
                    <li className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span>Dombivli West, Thane 421202</span>
                    </li>
                    <li className="font-mono text-[11px]">MSME: UDYAM-MH-33-0782403</li>
                  </ul>
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-white uppercase tracking-wider mb-3">
                    Legal
                  </h3>
                  <ul className="space-y-2 text-xs">
                    <li>
                      <Link
                        to="/privacy-policy"
                        onClick={(e) => {
                          e.preventDefault();
                          setLegalModalType('privacy');
                          setLegalModalOpen(true);
                        }}
                        className="text-slate-400 hover:text-teal-300 underline underline-offset-4 decoration-white/20"
                      >
                        Privacy Policy
                      </Link>
                    </li>
                    <li>
                      <Link
                        to="/terms-of-service"
                        onClick={(e) => {
                          e.preventDefault();
                          setLegalModalType('terms');
                          setLegalModalOpen(true);
                        }}
                        className="text-slate-400 hover:text-teal-300 underline underline-offset-4 decoration-white/20"
                      >
                        Terms &amp; Medical Disclaimer
                      </Link>
                    </li>
                  </ul>
                </div>
              </div>

              <div className="pt-8 space-y-3 text-center text-[11px] text-slate-400 leading-relaxed max-w-4xl mx-auto">
                <p className="text-slate-300">
                  <strong className="text-white">Medical Disclaimer:</strong> Aegis Health AI is an educational health-information and Doctor Visit Prep tool. It does not provide medical diagnosis, treatment, or prescriptions. Always consult a qualified doctor regarding your lab reports or health decisions.
                </p>
                <p>
                  3D human anatomy model derived from the{' '}
                  <a
                    href="https://humanatlas.io/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-teal-300 hover:underline"
                  >
                    NIH Human Reference Atlas (Visible Human)
                  </a>
                  , licensed under{' '}
                  <a
                    href="https://creativecommons.org/licenses/by/4.0/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-teal-300 hover:underline"
                  >
                    CC BY 4.0
                  </a>
                  .
                </p>
                <p>
                  &copy; {new Date().getFullYear()} Aegis Health AI. Essential session cookies only — no advertising trackers. NVIDIA and NVIDIA Inception are trademarks of NVIDIA Corporation. Google Cloud, Vertex AI, and Google for Startups are trademarks of Google LLC. Protected by reCAPTCHA (
                  <a
                    href="https://policies.google.com/privacy"
                    target="_blank"
                    rel="noreferrer"
                    className="text-teal-300 hover:underline"
                  >
                    Privacy
                  </a>
                  {' · '}
                  <a
                    href="https://policies.google.com/terms"
                    target="_blank"
                    rel="noreferrer"
                    className="text-teal-300 hover:underline"
                  >
                    Terms
                  </a>
                  ).
                </p>
              </div>
            </div>
          </footer>
        </main>

        <AuthLoginModal isOpen={isLoginModalOpen} onClose={() => setIsLoginModalOpen(false)} />

        <LegalModal
          isOpen={legalModalOpen}
          onClose={() => setLegalModalOpen(false)}
          type={legalModalType}
        />
      </div>
    </ErrorBoundary>
  );
}
