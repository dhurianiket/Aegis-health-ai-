import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  Mail,
  MapPin,
  Menu,
  Play,
  ShieldCheck,
  Sparkles,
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
import { getOrganKnowledgeByMarkerId } from './organKnowledge';
import { HeroReportExplainer } from './HeroReportExplainer';
import { ProgramsShowcase } from './ProgramsShowcase';
import { ProblemReveal } from './ProblemReveal';
import { HowItWorksStory } from './HowItWorksStory';
import { OutcomeCards } from './OutcomeCards';
import { FounderJourney } from './FounderJourney';
import { PrivacyPlain } from './PrivacyPlain';
import { ForTechnicalReaders } from './ForTechnicalReaders';
import { Faq } from './Faq';
import { trackLandingEvent } from '../../lib/landingAnalytics';
import type { AnatomySex } from '../../lib/three/anatomy';

const BodyAtlas3D = lazy(() =>
  import('./BodyAtlas3D').then((m) => ({ default: m.BodyAtlas3D })),
);

const EASE_OUT = [0.23, 1, 0.32, 1] as const;

const NAV_LINKS = [
  { href: '#body-atlas', label: '3D Twin' },
  { href: '#how-it-works', label: 'How it works' },
  { href: '#outcomes', label: 'Features' },
  { href: '#founder', label: 'Founder' },
  { href: '#pricing', label: 'Free' },
  { href: '#faq', label: 'FAQ' },
] as const;

const GUIDE_LINKS = [
  { title: 'Free Lab Calculators', href: '/tools' },
  { title: 'All Clinical Guides', href: '/blogs' },
  { title: 'How It Works', href: '/how-it-works.html' },
  { title: 'HbA1c Blood Sugar Guide', href: '/blog-hba1c.html' },
  { title: 'Vitamin D nmol/L Guide', href: '/blog-vitamin-d-india' },
  { title: 'CBC Blood Test Explainer', href: '/blog-cbc.html' },
  { title: 'About Us', href: '/about.html' },
  { title: 'Security First', href: '/security.html' },
  { title: 'Engineering Playbook', href: '/engineering-playbook.html' },
] as const;

const FREE_ACCESS_COLUMNS = [
  {
    heading: 'Clear report explanations',
    accent: 'text-teal-300',
    points: [
      'Upload blood & lab PDFs or phone photos',
      'Plain-language breakdown of every number',
      'English, Hindi & Marathi reading and voice',
    ],
  },
  {
    heading: 'Family & long-term tracking',
    accent: 'text-sky-300',
    points: [
      'Separate profiles for you and your parents',
      'Compare results across labs over months',
      'Medicine notes alongside your lab values',
    ],
  },
  {
    heading: 'Ready for your doctor',
    accent: 'text-indigo-300',
    points: [
      '1-page Doctor Visit Prep summary',
      'Focused questions to ask in clinic',
      'Export or delete your data anytime',
    ],
  },
] as const;

const AtlasLoadingShell: React.FC = () => (
  <div className="w-full h-[370px] sm:h-[460px] lg:h-[560px] rounded-[32px] bg-gradient-to-b from-[#0E1E4A]/55 via-[#07112B]/65 to-[#050B1F]/80 border border-white/[0.10] flex items-center justify-center">
    <div className="text-center space-y-2">
      <div className="mx-auto h-11 w-11 rounded-full border border-sky-400/40 bg-sky-400/15 flex items-center justify-center">
        <ShieldCheck className="w-5 h-5 text-teal-300" />
      </div>
      <p className="text-xs text-sky-200/80">Preparing 3D Digital Twin…</p>
    </div>
  </div>
);

function getInitialLanguageFromQuery(): AtlasLanguage {
  if (typeof window === 'undefined') return 'en';
  const param = new URLSearchParams(window.location.search).get('lang');
  if (param === 'hi' || param === 'mr') return param;
  return 'en';
}

export default function LandingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();

  const [activeMarkerId, setActiveMarkerId] = useState<BodyAtlasMarker['id']>(
    BODY_ATLAS_MARKERS[0].id,
  );
  const [language, setLanguage] = useState<AtlasLanguage>(getInitialLanguageFromQuery);
  const [anatomySex, setAnatomySex] = useState<AnatomySex>('male');
  const [heartRateBpm, setHeartRateBpm] = useState<number>(72);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [isDemoVideoOpen, setIsDemoVideoOpen] = useState(false);
  const [legalModalOpen, setLegalModalOpen] = useState(false);
  const [legalModalType, setLegalModalType] = useState<'privacy' | 'terms'>('privacy');

  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 30,
    restDelta: 0.001,
  });

  useEffect(() => {
    if (!mobileMenuOpen && !isDemoVideoOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setIsDemoVideoOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen, isDemoVideoOpen]);

  const handleOpenApp = (source: string) => (e?: React.MouseEvent) => {
    trackLandingEvent('cta_click', { source });
    if (user) {
      if (!e) navigate('/dashboard');
      return;
    }
    if (e) e.preventDefault();
    setMobileMenuOpen(false);
    setIsLoginModalOpen(true);
  };

  const activeMarker = getMarkerById(activeMarkerId);
  const activeKnowledge = getOrganKnowledgeByMarkerId(activeMarkerId);

  return (
    <ErrorBoundary>
      <div
        data-landing-dark="true"
        className="min-h-screen bg-[#050B1F] text-slate-50 font-sans relative overflow-x-clip selection:bg-teal-400/30"
      >
        {/* Top aurora scroll-progress hairline */}
        {!prefersReducedMotion && (
          <motion.div
            aria-hidden="true"
            style={{ scaleX: smoothProgress }}
            className="fixed top-0 left-0 right-0 h-[2.5px] origin-left bg-gradient-to-r from-teal-400 via-sky-400 to-indigo-400 z-50 pointer-events-none"
          />
        )}

        {/* Luminous Aurora Digital Twin ambient mesh backdrop (soothing deep navy-indigo + teal/sky/indigo/violet bloom) */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0"
          style={{
            background: [
              'radial-gradient(65% 48% at 15% 6%, rgba(45, 212, 191, 0.16) 0%, transparent 65%)',
              'radial-gradient(58% 52% at 84% 16%, rgba(56, 189, 248, 0.16) 0%, rgba(129, 140, 248, 0.12) 45%, transparent 72%)',
              'radial-gradient(54% 48% at 50% 62%, rgba(99, 102, 241, 0.11) 0%, transparent 72%)',
              'radial-gradient(52% 45% at 80% 92%, rgba(45, 212, 191, 0.10) 0%, transparent 70%)',
            ].join(', '),
          }}
        />
        <div
          aria-hidden="true"
          className="aegis-film-grain pointer-events-none fixed inset-0 z-0 opacity-[0.025]"
        />

        {/* ─── UNIFIED AURORA NAVIGATION ─── */}
        <header className="sticky top-0 z-40 border-b border-white/[0.10] bg-[#050B1F]/80 backdrop-blur-xl">
          <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
            <a
              href="#hero"
              className="inline-flex items-center gap-2.5 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 rounded-lg"
            >
              <span className="h-8 w-8 rounded-xl bg-gradient-to-br from-teal-400/20 to-sky-500/20 border border-teal-400/35 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5 text-teal-300" strokeWidth={2} />
              </span>
              <span className="font-bold tracking-[0.18em] text-base">AEGIS</span>
            </a>

            <nav aria-label="Primary" className="hidden md:flex items-center gap-6">
              {NAV_LINKS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="text-sm text-slate-300 hover:text-teal-300 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 rounded-md px-1 py-0.5"
                >
                  {item.label}
                </a>
              ))}
            </nav>

            <div className="hidden md:flex items-center gap-2.5">
              {!user && (
                <button
                  type="button"
                  onClick={() => setIsLoginModalOpen(true)}
                  className="px-3.5 py-2 text-sm font-medium text-slate-200 hover:text-white transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 rounded-full"
                >
                  Sign in
                </button>
              )}
              <Link
                to="/dashboard"
                onClick={handleOpenApp('nav')}
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-teal-400 via-sky-400 to-indigo-400 hover:brightness-110 text-[#050B1F] font-bold text-sm px-4 py-2 transition-[filter,transform] duration-150 active:scale-[0.97] aegis-aurora-glow-teal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#050B1F]"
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
              className="md:hidden inline-flex items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] p-2 text-slate-100 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>

          {mobileMenuOpen && (
            <div className="md:hidden border-t border-white/10 bg-[#07112B] px-6 py-4 space-y-3">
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
                  onClick={handleOpenApp('mobile_nav')}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-teal-400 via-sky-400 to-indigo-400 text-[#050B1F] font-bold text-sm px-4 py-2.5"
                >
                  <span>{user ? 'Open app' : 'Upload a report — free'}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          )}
        </header>

        <main className="relative z-10">
          {/* ─── HERO: ABOVE-THE-FOLD SPLIT AURORA PROMISE + FULL-BLEED 3D DIGITAL TWIN ─── */}
          <section id="hero" className="pt-6 pb-10 sm:pt-8 sm:pb-14 px-6">
            <div className="max-w-6xl mx-auto space-y-8">
              {/* Above-the-fold Split Hero (Left Copy 5 cols, Right Full 3D Twin 7 cols) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-8 items-center">
                <motion.div
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, ease: EASE_OUT }}
                  className="lg:col-span-5 space-y-5"
                >
                  <div className="inline-flex items-center gap-2 rounded-full border border-teal-400/35 bg-gradient-to-r from-teal-500/15 via-sky-500/12 to-indigo-500/15 px-3.5 py-1.5 text-xs font-semibold text-teal-200">
                    <Sparkles className="w-3.5 h-3.5 text-teal-300" />
                    <span>Free 3D health companion for Indian families</span>
                  </div>

                  <h1 className="text-[2.4rem] sm:text-5xl lg:text-[3.5rem] font-extrabold tracking-[-0.03em] leading-[1.04] text-white">
                    <span className="block">Your blood report,</span>
                    <span className="block aegis-aurora-text mt-1">
                      explained in plain words.
                    </span>
                  </h1>

                  <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
                    Upload any lab PDF or phone photo. Tap organs on a living 3D human body to learn what each number means, listen in English, Hindi, or Marathi, and get a clean Doctor Visit Prep sheet — free for families.
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <Link
                      to="/dashboard"
                      onClick={handleOpenApp('hero_primary')}
                      className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-teal-400 via-sky-400 to-indigo-400 hover:brightness-110 text-[#050B1F] font-bold text-sm sm:text-base px-6 py-3.5 transition-[filter,transform] duration-150 active:scale-[0.97] aegis-aurora-glow-teal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#050B1F]"
                    >
                      <span>Upload your report — free</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>

                    <button
                      type="button"
                      onClick={() => {
                        trackLandingEvent('demo_reel_open');
                        setIsDemoVideoOpen(true);
                      }}
                      className="inline-flex items-center gap-2 rounded-full border border-sky-400/30 bg-sky-500/12 hover:bg-sky-500/20 text-sky-100 font-semibold text-sm px-4 py-3.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                    >
                      <Play className="w-3.5 h-3.5 fill-current text-sky-300" />
                      <span>20s preview</span>
                    </button>
                  </div>

                  {/* Live Hero Mini-Insight Chip synced to the 3D Body */}
                  <div className="rounded-2xl bg-[#091536]/85 border border-white/12 p-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs font-semibold">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{
                            backgroundColor: activeKnowledge.accentHex,
                            boxShadow: `0 0 10px ${activeKnowledge.accentHex}`,
                          }}
                        />
                        <span className="text-white truncate">
                          {activeMarker.label}: {activeMarker.value}
                        </span>
                        <span className="text-slate-400 hidden sm:inline">
                          · {activeMarker.copy[language].organTitle}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 mt-1 truncate">
                        {activeMarker.copy[language].headline}
                      </p>
                    </div>
                    <a
                      href="#body-atlas"
                      className="shrink-0 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 px-3 py-1.5 text-[11px] font-semibold text-teal-200 transition-colors duration-150"
                    >
                      Read &amp; Listen ↓
                    </a>
                  </div>

                  {/* Key verifiable consumer facts */}
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-300 pt-1">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-teal-400" />
                      100% Free (₹0)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
                      EN · हिन्दी · मराठी
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-indigo-400" />
                      Built in Mumbai
                    </span>
                  </div>
                </motion.div>

                {/* Right: Full-Bleed Living 3D Digital Twin (above the fold on desktop) */}
                <div className="lg:col-span-7">
                  <Suspense fallback={<AtlasLoadingShell />}>
                    <BodyAtlas3D
                      activeMarker={activeMarker}
                      onSelectMarker={setActiveMarkerId}
                      anatomySex={anatomySex}
                      onSelectAnatomySex={setAnatomySex}
                      heartRateBpm={heartRateBpm}
                      showCallouts
                      autoTour
                      framed={false}
                    />
                  </Suspense>
                </div>
              </div>

              {/* Interactive Digital Twin Lab (Sample Report · Organ Facts + Live BPM · 30s Quiz) */}
              <div id="body-atlas" className="scroll-mt-20">
                <HeroReportExplainer
                  activeMarker={activeMarker}
                  onSelectMarker={setActiveMarkerId}
                  language={language}
                  onSelectLanguage={setLanguage}
                  heartRateBpm={heartRateBpm}
                  onHeartRateChange={setHeartRateBpm}
                />
              </div>
            </div>
          </section>

          {/* ─── STARTUP PROGRAMS SHOWCASE (NVIDIA · GOOGLE · AWS · MICROSOFT) ─── */}
          <ProgramsShowcase />

          {/* ─── BEFORE / AFTER REVEAL ─── */}
          <ProblemReveal language={language} onSelectLanguage={setLanguage} />

          {/* ─── HOW IT WORKS (SCROLL-DRIVEN AURORA STORY) ─── */}
          <HowItWorksStory />

          {/* ─── EVERYTHING INSIDE (COLOURFUL DASHBOARD-MATCHED BENTO) ─── */}
          <OutcomeCards />

          {/* ─── FOUNDER JOURNEY & ANIMATED MILESTONES (MUMBAI) ─── */}
          <FounderJourney />

          {/* ─── PRIVACY IN PLAIN WORDS + COLLAPSED TECHNICAL DISCLOSURE ─── */}
          <PrivacyPlain />
          <ForTechnicalReaders />

          {/* ─── FREE ACCESS (#pricing) ─── */}
          <section id="pricing" className="py-12 sm:py-18 px-6">
            <div className="max-w-6xl mx-auto">
              <div className="aegis-hairline-surface aegis-conic-border rounded-[30px] p-7 sm:p-10">
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-white/10">
                  <div className="max-w-2xl">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-300 mb-2">
                      100% Free for Families
                    </p>
                    <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
                      Everything included.{' '}
                      <span className="aegis-aurora-text">₹0, no credit card.</span>
                    </h2>
                    <p className="mt-3 text-sm sm:text-base text-slate-300 leading-relaxed">
                      Understanding your own blood test shouldn&apos;t sit behind a paywall. Sign in only when you want to upload and keep your family&apos;s reports private.
                    </p>
                  </div>

                  <div className="shrink-0">
                    <Link
                      to="/dashboard"
                      onClick={handleOpenApp('pricing')}
                      className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-teal-400 via-sky-400 to-indigo-400 hover:brightness-110 text-[#050B1F] font-bold text-sm sm:text-base px-6 py-3.5 transition-[filter,transform] duration-150 active:scale-[0.97] aegis-aurora-glow-teal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300"
                    >
                      <span>Open your free workspace</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-8">
                  {FREE_ACCESS_COLUMNS.map((col) => (
                    <div key={col.heading} className="space-y-3">
                      <h3 className={`text-base font-bold ${col.accent}`}>{col.heading}</h3>
                      <ul className="space-y-2.5">
                        {col.points.map((point) => (
                          <li key={point} className="flex items-start gap-2.5 text-sm text-slate-200">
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

          {/* ─── AURORA FINAL CTA BAND ─── */}
          <section className="py-12 sm:py-18 px-6">
            <div className="max-w-4xl mx-auto aegis-hairline-surface rounded-[32px] p-8 sm:p-12 text-center relative overflow-hidden">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'radial-gradient(65% 80% at 50% 0%, rgba(45, 212, 191, 0.16) 0%, rgba(129, 140, 248, 0.14) 55%, transparent 85%)',
                }}
              />
              <div className="relative z-10 space-y-4">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-300">
                  Your health, decoded
                </p>
                <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
                  Ready to make sense of{' '}
                  <span className="aegis-aurora-text">your next blood report?</span>
                </h2>
                <p className="text-sm sm:text-base text-slate-300 max-w-lg mx-auto">
                  Upload a blood test PDF or phone photo in seconds — free for you and your family.
                </p>
                <div className="pt-2">
                  <Link
                    to="/dashboard"
                    onClick={handleOpenApp('final_cta')}
                    className="inline-flex items-center gap-2 rounded-full bg-white hover:bg-teal-50 text-[#050B1F] font-bold text-sm sm:text-base px-7 py-3.5 transition-[background-color,transform] duration-150 active:scale-[0.97] shadow-[0_0_36px_rgba(56,189,248,0.28)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300"
                  >
                    <span>Open Aegis Health AI</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            </div>
          </section>

          {/* ─── UNIFIED FOOTER (MUMBAI) ─── */}
          <footer className="border-t border-white/10 pt-14 pb-12 px-6 bg-[#040818]">
            <div className="max-w-6xl mx-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-8 pb-10 border-b border-white/10">
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <ShieldCheck className="w-5 h-5 text-teal-400" />
                    <span className="font-bold tracking-[0.18em] text-white text-base">AEGIS</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed max-w-xs">
                    Interactive 3D health intelligence, plain-language lab explanations, and Doctor Visit Prep for Indian families.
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
                        onClick={handleOpenApp('footer')}
                        className="text-teal-300 hover:text-teal-200 font-semibold"
                      >
                        Open Workspace
                      </Link>
                    </li>
                    {GUIDE_LINKS.map((item) => (
                      <li key={item.href}>
                        <Link
                          to={item.href}
                          className="text-slate-300 hover:text-teal-300 transition-colors duration-150"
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
                  <ul className="space-y-2 text-xs text-slate-300">
                    <li>
                      <a
                        href="mailto:founder@aegishealthai.co.in"
                        className="inline-flex items-center gap-1.5 hover:text-teal-300 transition-colors duration-150"
                      >
                        <Mail className="w-3.5 h-3.5 shrink-0 text-teal-400" />
                        <span>founder@aegishealthai.co.in</span>
                      </a>
                    </li>
                    <li>
                      <a
                        href="mailto:support@aegishealthai.co.in"
                        className="inline-flex items-center gap-1.5 hover:text-teal-300 transition-colors duration-150"
                      >
                        <Mail className="w-3.5 h-3.5 shrink-0 text-sky-400" />
                        <span>support@aegishealthai.co.in</span>
                      </a>
                    </li>
                    <li className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 shrink-0 text-indigo-400" />
                      <span>Mumbai, Maharashtra, India</span>
                    </li>
                    <li className="font-mono text-[11px] text-slate-400">
                      MSME: UDYAM-MH-33-0782403
                    </li>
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
                        className="text-slate-300 hover:text-teal-300 underline underline-offset-4 decoration-white/20"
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
                        className="text-slate-300 hover:text-teal-300 underline underline-offset-4 decoration-white/20"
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
                  Male &amp; Female 3D human anatomy models adapted from the{' '}
                  <a
                    href="https://humanatlas.io/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-teal-300 hover:underline"
                  >
                    NIH Human Reference Atlas (Visible Human &amp; Allen Brain)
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
                  &copy; {new Date().getFullYear()} Aegis Health AI. Essential session cookies only — no advertising trackers. NVIDIA and NVIDIA Inception are trademarks of NVIDIA Corporation. Google Cloud, Vertex AI, and Google for Startups are trademarks of Google LLC. Amazon Web Services and AWS Activate are trademarks of Amazon.com, Inc. Microsoft and Azure are trademarks of Microsoft Corporation. Protected by reCAPTCHA (
                  <a
                    href="https://policies.google.com/privacy"
                    target="_blank"
                    rel="noreferrer"
                    className="text-sky-300 hover:underline"
                  >
                    Privacy
                  </a>
                  {' · '}
                  <a
                    href="https://policies.google.com/terms"
                    target="_blank"
                    rel="noreferrer"
                    className="text-sky-300 hover:underline"
                  >
                    Terms
                  </a>
                  ).
                </p>
              </div>
            </div>
          </footer>
        </main>

        {/* Lazy-loaded 20-second Product Preview Video Modal */}
        {isDemoVideoOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Aegis Health AI 20-second product preview"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
            onClick={() => setIsDemoVideoOpen(false)}
          >
            <div
              className="relative w-full max-w-2xl rounded-[28px] bg-[#07112B] border border-white/15 p-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-2 pb-3">
                <span className="text-sm font-bold text-white">Aegis Health AI — Product Preview</span>
                <button
                  type="button"
                  onClick={() => setIsDemoVideoOpen(false)}
                  aria-label="Close preview video"
                  className="rounded-full bg-white/10 hover:bg-white/20 p-1.5 text-slate-200"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <video
                src="/aegis-launch-reel.mp4"
                poster="/aegis-launch-poster-landscape.png"
                controls
                autoPlay
                muted
                playsInline
                className="w-full rounded-2xl bg-black max-h-[70vh]"
              />
            </div>
          </div>
        )}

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
