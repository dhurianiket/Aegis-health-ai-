import React, { useState, createContext, useContext, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ShieldCheck,
  Activity,
  Loader2,
  Mail,
  MapPin,
  Sparkles,
  ChevronDown,
  Menu,
  X,
  Github,
  Linkedin,
  Lock,
  ArrowRight,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { motion, AnimatePresence } from "motion/react";
import { ErrorBoundary } from "../ErrorBoundary";
import { AuthLoginModal } from "../Auth/AuthLoginModal";

interface InfoPageContextValue {
  openLoginModal: () => void;
}

const InfoPageContext = createContext<InfoPageContextValue>({
  openLoginModal: () => {},
});

export const useInfoPageLogin = () => useContext(InfoPageContext);

interface InfoPageLayoutProps {
  children: React.ReactNode;
  activePath: string;
}

export default function InfoPageLayout({ children, activePath }: InfoPageLayoutProps) {
  const { isSigningIn, user } = useAuth();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [articlesDropdownOpen, setArticlesDropdownOpen] = useState(false);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.search.includes("login=true")) {
      setIsLoginModalOpen(true);
    }
  }, []);

  const handleLaunchApp = () => {
    if (user) {
      navigate("/dashboard");
    } else {
      setIsLoginModalOpen(true);
    }
  };

  const isLinkActive = (path: string) => {
    return activePath === path || activePath === path + ".html";
  };

  return (
    <ErrorBoundary>
      <InfoPageContext.Provider value={{ openLoginModal: () => setIsLoginModalOpen(true) }}>
        <div
          data-landing-dark="true"
          className="bg-[#050B1F] text-slate-50 min-h-screen font-sans selection:bg-teal-400/30 overflow-x-clip flex flex-col relative"
        >
          {/* Unified Aurora Digital Twin Ambient Mesh */}
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-0"
            style={{
              background: [
                "radial-gradient(65% 45% at 15% 6%, rgba(45, 212, 191, 0.14) 0%, transparent 65%)",
                "radial-gradient(58% 50% at 85% 16%, rgba(56, 189, 248, 0.14) 0%, rgba(129, 140, 248, 0.10) 45%, transparent 72%)",
                "radial-gradient(54% 45% at 50% 68%, rgba(99, 102, 241, 0.09) 0%, transparent 72%)",
              ].join(", "),
            }}
          />

          {/* Clinical Governance Bar */}
          <div className="bg-[#07112B]/90 border-b border-teal-400/20 text-teal-200 text-xs py-2 px-4 text-center sticky top-0 z-[60] backdrop-blur-md">
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-teal-300" />
              <span>
                <strong className="text-teal-200">Aegis Clinical Governance:</strong> Informational health literacy &amp; Doctor Visit Prep platform — not a substitute for a licensed doctor.
              </span>
              <span className="hidden md:inline text-teal-400/40">|</span>
              <Link
                to="/#body-atlas"
                className="hidden md:inline-flex items-center gap-1 text-sky-300 hover:text-white underline decoration-sky-400/50 underline-offset-2 font-semibold"
              >
                Explore 3D Digital Twin →
              </Link>
            </div>
          </div>

          {/* Unified Aurora Glassmorphic Navigation Bar */}
          <nav className="sticky top-[33px] w-full z-50 bg-[#050B1F]/80 backdrop-blur-2xl border-b border-white/10">
            <div className="max-w-6xl mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-4">
              {/* Brand Logo */}
              <Link
                to="/"
                className="flex items-center gap-2.5 group hover:opacity-95 transition-opacity shrink-0"
              >
                <span className="h-8 w-8 rounded-xl bg-gradient-to-br from-teal-400/20 to-sky-500/20 border border-teal-400/35 flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5 text-teal-300" strokeWidth={2} />
                </span>
                <span className="font-bold text-base tracking-[0.18em] text-white font-sans">
                  AEGIS
                </span>
              </Link>

              {/* Desktop Navigation Links */}
              <div className="hidden lg:flex items-center gap-6">
                <Link
                  to="/#body-atlas"
                  className="text-sm font-medium text-slate-300 hover:text-teal-300 transition-colors"
                >
                  3D Twin
                </Link>
                <Link
                  to="/how-it-works.html"
                  className={`text-sm font-medium transition-colors ${
                    isLinkActive("/how-it-works")
                      ? "text-teal-300 font-semibold"
                      : "text-slate-300 hover:text-teal-300"
                  }`}
                >
                  How It Works
                </Link>
                <Link
                  to="/about.html"
                  className={`text-sm font-medium transition-colors ${
                    isLinkActive("/about")
                      ? "text-teal-300 font-semibold"
                      : "text-slate-300 hover:text-teal-300"
                  }`}
                >
                  About Us
                </Link>
                <Link
                  to="/tools"
                  className={`text-sm font-medium transition-colors ${
                    activePath.startsWith("/tools")
                      ? "text-teal-300 font-semibold"
                      : "text-slate-300 hover:text-teal-300"
                  }`}
                >
                  Free Tools
                </Link>
                <Link
                  to="/security.html"
                  className={`text-sm font-medium transition-colors ${
                    isLinkActive("/security")
                      ? "text-teal-300 font-semibold"
                      : "text-slate-300 hover:text-teal-300"
                  }`}
                >
                  Security First
                </Link>

                {/* Desktop Guides Dropdown */}
                <div
                  className="relative py-2"
                  onMouseEnter={() => setArticlesDropdownOpen(true)}
                  onMouseLeave={() => setArticlesDropdownOpen(false)}
                >
                  <button
                    type="button"
                    className={`flex items-center gap-1 text-sm font-medium transition-colors focus:outline-none cursor-pointer ${
                      isLinkActive("/blogs") ||
                      isLinkActive("/blog-hba1c") ||
                      isLinkActive("/blog-cbc") ||
                      activePath.startsWith("/blog-") ||
                      isLinkActive("/engineering-playbook")
                        ? "text-teal-300 font-semibold"
                        : "text-slate-300 hover:text-teal-300"
                    }`}
                  >
                    Guides <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  </button>

                  <AnimatePresence>
                    {articlesDropdownOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 8, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 8, scale: 0.96 }}
                        transition={{ duration: 0.15 }}
                        className="absolute top-full left-1/2 -translate-x-1/2 mt-1 w-72 bg-[#0B173D] border border-white/15 rounded-2xl shadow-2xl py-2 z-50"
                      >
                        <Link
                          to="/blogs"
                          className={`block px-4 py-2.5 text-xs font-bold border-b border-white/10 transition-colors ${
                            isLinkActive("/blogs")
                              ? "text-teal-300 bg-teal-400/10"
                              : "text-teal-200 hover:bg-teal-400/10 hover:text-teal-300"
                          }`}
                        >
                          All Clinical Lab Guides (6) →
                        </Link>
                        <Link
                          to="/blog-hba1c.html"
                          className={`block px-4 py-2.5 text-xs font-semibold transition-colors ${
                            isLinkActive("/blog-hba1c")
                              ? "text-teal-300 bg-teal-400/10"
                              : "text-slate-200 hover:bg-teal-400/10 hover:text-teal-300"
                          }`}
                        >
                          HbA1c Blood Sugar Guide
                        </Link>
                        <Link
                          to="/blog-vitamin-d-india"
                          className={`block px-4 py-2.5 text-xs font-semibold transition-colors ${
                            isLinkActive("/blog-vitamin-d-india")
                              ? "text-teal-300 bg-teal-400/10"
                              : "text-slate-200 hover:bg-teal-400/10 hover:text-teal-300"
                          }`}
                        >
                          Vitamin D nmol/L vs ng/mL (India)
                        </Link>
                        <Link
                          to="/blog-fatty-liver-sgpt-fib4"
                          className={`block px-4 py-2.5 text-xs font-semibold transition-colors ${
                            isLinkActive("/blog-fatty-liver-sgpt-fib4")
                              ? "text-teal-300 bg-teal-400/10"
                              : "text-slate-200 hover:bg-teal-400/10 hover:text-teal-300"
                          }`}
                        >
                          Fatty Liver, SGPT &amp; FIB-4 Guide
                        </Link>
                        <Link
                          to="/blog-thyroid-tsh-india"
                          className={`block px-4 py-2.5 text-xs font-semibold transition-colors ${
                            isLinkActive("/blog-thyroid-tsh-india")
                              ? "text-teal-300 bg-teal-400/10"
                              : "text-slate-200 hover:bg-teal-400/10 hover:text-teal-300"
                          }`}
                        >
                          Thyroid Profile (TSH / FT3 / FT4)
                        </Link>
                        <Link
                          to="/blog-creatinine-egfr-kidney"
                          className={`block px-4 py-2.5 text-xs font-semibold transition-colors ${
                            isLinkActive("/blog-creatinine-egfr-kidney")
                              ? "text-teal-300 bg-teal-400/10"
                              : "text-slate-200 hover:bg-teal-400/10 hover:text-teal-300"
                          }`}
                        >
                          Creatinine, eGFR &amp; Kidney Health
                        </Link>
                        <Link
                          to="/blog-cbc.html"
                          className={`block px-4 py-2.5 text-xs font-semibold transition-colors ${
                            isLinkActive("/blog-cbc")
                              ? "text-teal-300 bg-teal-400/10"
                              : "text-slate-200 hover:bg-teal-400/10 hover:text-teal-300"
                          }`}
                        >
                          CBC Blood Test Explainer
                        </Link>
                        <Link
                          to="/engineering-playbook.html"
                          className={`block px-4 py-2.5 text-xs font-semibold border-t border-white/10 transition-colors ${
                            isLinkActive("/engineering-playbook")
                              ? "text-teal-300 bg-teal-400/10"
                              : "text-slate-200 hover:bg-teal-400/10 hover:text-teal-300"
                          }`}
                        >
                          Engineering Playbook
                        </Link>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2.5">
                {!user && (
                  <button
                    type="button"
                    onClick={() => setIsLoginModalOpen(true)}
                    disabled={isSigningIn}
                    className="hidden sm:inline-flex px-3.5 py-2 text-sm font-medium text-slate-200 hover:text-white transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    Sign in
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleLaunchApp}
                  disabled={isSigningIn}
                  className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-teal-400 via-sky-400 to-indigo-400 hover:brightness-110 text-[#050B1F] font-bold text-xs sm:text-sm px-4 py-2 transition-[filter,transform] duration-150 active:scale-[0.97] aegis-aurora-glow-teal disabled:opacity-50 cursor-pointer"
                >
                  {isSigningIn ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : user ? (
                    <>
                      <span>Open app</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </>
                  ) : (
                    <>
                      <span>Upload a report</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>

                {/* Mobile Menu Action */}
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                  aria-label="Toggle Menu"
                  className="lg:hidden p-2 text-slate-200 hover:text-white bg-white/[0.06] border border-white/15 rounded-xl transition-colors focus:outline-none cursor-pointer"
                >
                  {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
                </button>
              </div>
            </div>

            {/* Mobile Sliding Navigation Drawer */}
            <AnimatePresence>
              {mobileMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.22, ease: "easeInOut" }}
                  className="lg:hidden w-full bg-[#07112B]/95 backdrop-blur-2xl border-b border-white/10 overflow-hidden shadow-2xl relative"
                >
                  <div className="px-6 py-5 flex flex-col gap-3">
                    <Link
                      to="/#body-atlas"
                      onClick={() => setMobileMenuOpen(false)}
                      className="text-sm font-semibold py-2 border-b border-white/10 text-teal-300"
                    >
                      3D Digital Twin
                    </Link>
                    <Link
                      to="/how-it-works.html"
                      onClick={() => setMobileMenuOpen(false)}
                      className={`text-sm font-semibold py-2 border-b border-white/10 ${
                        isLinkActive("/how-it-works") ? "text-teal-300" : "text-slate-200"
                      }`}
                    >
                      How It Works
                    </Link>
                    <Link
                      to="/about.html"
                      onClick={() => setMobileMenuOpen(false)}
                      className={`text-sm font-semibold py-2 border-b border-white/10 ${
                        isLinkActive("/about") ? "text-teal-300" : "text-slate-200"
                      }`}
                    >
                      About Us
                    </Link>
                    <Link
                      to="/security.html"
                      onClick={() => setMobileMenuOpen(false)}
                      className={`text-sm font-semibold py-2 border-b border-white/10 ${
                        isLinkActive("/security") ? "text-teal-300" : "text-slate-200"
                      }`}
                    >
                      Security First
                    </Link>

                    <div className="py-2">
                      <span className="text-[11px] uppercase tracking-widest text-slate-400 font-bold block mb-2">
                        Guides &amp; Architecture
                      </span>
                      <div className="pl-3 flex flex-col gap-2.5">
                        <Link
                          to="/blog-hba1c.html"
                          onClick={() => setMobileMenuOpen(false)}
                          className={`text-xs font-semibold ${
                            isLinkActive("/blog-hba1c") ? "text-teal-300" : "text-slate-300"
                          }`}
                        >
                          HbA1c Blood Sugar Guide
                        </Link>
                        <Link
                          to="/blog-cbc.html"
                          onClick={() => setMobileMenuOpen(false)}
                          className={`text-xs font-semibold ${
                            isLinkActive("/blog-cbc") ? "text-teal-300" : "text-slate-300"
                          }`}
                        >
                          CBC Blood Test Explainer
                        </Link>
                        <Link
                          to="/engineering-playbook.html"
                          onClick={() => setMobileMenuOpen(false)}
                          className={`text-xs font-semibold ${
                            isLinkActive("/engineering-playbook") ? "text-teal-300" : "text-slate-300"
                          }`}
                        >
                          Engineering Playbook
                        </Link>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        handleLaunchApp();
                      }}
                      disabled={isSigningIn}
                      className="w-full mt-1 py-3 bg-gradient-to-r from-teal-400 via-sky-400 to-indigo-400 text-[#050B1F] rounded-full font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Activity className="w-4 h-4" />
                      <span>Open Free Workspace</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </nav>

          {/* Page Content */}
          <div className="flex-1 flex flex-col relative z-10">{children}</div>

          {/* Unified Aurora Enterprise Footer (Mumbai) */}
          <footer className="relative z-10 mt-auto pb-12 border-t border-white/10 pt-14 bg-[#040818]">
            <div className="max-w-6xl mx-auto px-6 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-10 mb-10">
              {/* Branding Column */}
              <div className="text-center md:text-left flex flex-col gap-3.5">
                <div className="flex items-center justify-center md:justify-start gap-2">
                  <ShieldCheck className="w-5 h-5 text-teal-400" strokeWidth={2} />
                  <span className="font-bold tracking-[0.18em] text-white text-base">
                    AEGIS
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed max-w-xs mx-auto md:mx-0">
                  Interactive 3D health intelligence, plain-language lab explanations, and Doctor Visit Prep for Indian families.
                </p>
                <div className="flex items-center justify-center md:justify-start gap-2.5 pt-1">
                  <a
                    href="https://www.linkedin.com/in/aniket-dhuri-273094225"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Founder LinkedIn"
                    className="p-2 rounded-lg bg-white/5 hover:bg-teal-400/20 text-slate-300 hover:text-teal-300 border border-white/10 transition-colors"
                  >
                    <Linkedin className="w-4 h-4" />
                  </a>
                  <a
                    href="https://github.com/dhurianiket/Aegis-health-ai-"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="GitHub Repository"
                    className="p-2 rounded-lg bg-white/5 hover:bg-teal-400/20 text-slate-300 hover:text-teal-300 border border-white/10 transition-colors"
                  >
                    <Github className="w-4 h-4" />
                  </a>
                </div>
              </div>

              {/* Navigation Column */}
              <div className="text-center md:text-left">
                <h4 className="text-white font-semibold tracking-wider uppercase text-xs mb-3.5">
                  Explore Aegis
                </h4>
                <ul className="space-y-2.5 text-xs">
                  <li>
                    <Link to="/" className="text-slate-300 hover:text-teal-300 transition-colors">
                      3D Digital Twin Home
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/how-it-works.html"
                      className="text-slate-300 hover:text-teal-300 transition-colors"
                    >
                      How It Works
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/about.html"
                      className="text-slate-300 hover:text-teal-300 transition-colors"
                    >
                      About Us &amp; Leadership
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/security.html"
                      className="text-slate-300 hover:text-teal-300 transition-colors"
                    >
                      Security First (DPDP 2023)
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/blog-hba1c.html"
                      className="text-slate-300 hover:text-teal-300 transition-colors"
                    >
                      HbA1c Blood Sugar Guide
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/blog-cbc.html"
                      className="text-slate-300 hover:text-teal-300 transition-colors"
                    >
                      CBC Blood Test Explainer
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/engineering-playbook.html"
                      className="text-slate-300 hover:text-teal-300 transition-colors"
                    >
                      Engineering Playbook
                    </Link>
                  </li>
                </ul>
              </div>

              {/* Contact Support Column */}
              <div className="text-center md:text-left">
                <h4 className="text-white font-semibold tracking-wider uppercase text-xs mb-3.5">
                  Contact &amp; Mumbai HQ
                </h4>
                <ul className="space-y-3 text-xs">
                  <li>
                    <a
                      href="mailto:founder@aegishealthai.co.in"
                      className="text-slate-300 hover:text-teal-300 transition-colors flex items-center justify-center md:justify-start gap-2"
                    >
                      <Mail className="w-3.5 h-3.5 shrink-0 text-teal-400" />
                      founder@aegishealthai.co.in
                    </a>
                  </li>
                  <li>
                    <a
                      href="mailto:support@aegishealthai.co.in"
                      className="text-slate-300 hover:text-teal-300 transition-colors flex items-center justify-center md:justify-start gap-2"
                    >
                      <Mail className="w-3.5 h-3.5 shrink-0 text-sky-400" />
                      support@aegishealthai.co.in
                    </a>
                  </li>
                  <li className="text-slate-300 flex items-center justify-center md:justify-start gap-2">
                    <MapPin className="w-3.5 h-3.5 shrink-0 text-indigo-400" />
                    Mumbai, Maharashtra, India
                  </li>
                  <li className="text-teal-200 text-[11px] font-mono bg-teal-500/10 border border-teal-400/25 px-3 py-1.5 rounded-lg inline-block">
                    MSME Udyam: UDYAM-MH-33-0782403
                  </li>
                </ul>
              </div>

              {/* Legal & Access Column */}
              <div className="text-center md:text-right flex flex-col items-center md:items-end">
                <h4 className="text-white font-semibold tracking-wider uppercase text-xs mb-3.5">
                  Legal &amp; Access
                </h4>
                <ul className="space-y-2.5 mb-5 text-xs">
                  <li>
                    <Link
                      to="/privacy-policy"
                      className="text-slate-300 hover:text-teal-300 transition-colors underline decoration-white/20 underline-offset-4"
                    >
                      Privacy Policy
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/terms-of-service"
                      className="text-slate-300 hover:text-teal-300 transition-colors underline decoration-white/20 underline-offset-4"
                    >
                      Terms &amp; Medical Disclaimer
                    </Link>
                  </li>
                </ul>
                <button
                  type="button"
                  onClick={() => setIsLoginModalOpen(true)}
                  className="px-4 py-2 rounded-xl bg-teal-400/15 hover:bg-teal-400/25 border border-teal-400/30 text-teal-200 text-xs font-mono font-bold transition-colors flex items-center gap-2 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" /> Account Sign-In
                </button>
              </div>
            </div>

            {/* Medical Disclaimer Row */}
            <div className="max-w-6xl mx-auto px-6 pt-8 border-t border-white/10 mb-8">
              <p className="text-[11px] text-slate-400 text-center uppercase tracking-widest mb-2 font-semibold">
                Important Clinical &amp; Medical Disclaimer
              </p>
              <p className="text-xs text-slate-300 text-center max-w-4xl mx-auto leading-relaxed">
                Aegis Health AI is an informational health-literacy and Doctor Visit Prep platform and does NOT provide medical diagnosis or treatment prescriptions. Always consult a qualified healthcare provider regarding your health data or any medical condition.
              </p>
            </div>

            {/* Bottom Copyright & Startup Program Disclosures */}
            <div className="max-w-6xl mx-auto px-6 pt-8 border-t border-white/10 flex flex-col md:flex-row justify-between items-center gap-6">
              <div className="text-center md:text-left">
                <p className="text-xs text-slate-400 tracking-wide uppercase mb-1">
                  &copy; {new Date().getFullYear()} Aegis Health AI. All rights reserved.
                </p>
                <p className="text-xs text-slate-300 mb-2">
                  Engineered in Mumbai, Maharashtra, India. Essential session cookies only — no advertising trackers.
                </p>
                <p className="text-[11px] text-slate-400 font-mono">
                  PRODUCTION v2.0.0 · ZERO-KNOWLEDGE ISOLATION ACTIVE
                </p>
              </div>

              <div className="text-center md:text-right flex flex-col gap-2 items-center md:items-end">
                <p className="text-xs text-slate-400 flex items-center justify-center md:justify-end gap-1.5 font-medium">
                  Built on <span className="text-slate-200">Google Cloud, Vertex AI &amp; Firebase</span>
                  <Sparkles className="w-3 h-3 text-teal-300" />
                </p>
                <div className="flex flex-col items-center md:items-end gap-1.5 mt-1">
                  <div className="p-1.5 bg-white rounded-lg shadow-sm border border-slate-200 inline-block">
                    <img
                      src="/nvidia-inception-badge.svg"
                      alt="Member of the NVIDIA Inception program"
                      className="h-8 w-auto object-contain"
                    />
                  </div>
                  <span className="text-[11px] font-medium text-slate-300">
                    Member of NVIDIA Inception · Supported by Google for Startups, AWS Activate &amp; Microsoft Founders Hub.
                  </span>
                </div>
              </div>
            </div>

            <div className="max-w-6xl mx-auto px-6 pt-4 text-center space-y-2">
              <p className="text-[11px] text-slate-400 leading-relaxed max-w-4xl mx-auto">
                3D human anatomy models adapted from the{" "}
                <a
                  href="https://humanatlas.io/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-teal-300 hover:underline"
                >
                  NIH Human Reference Atlas (Visible Human &amp; Allen Brain)
                </a>
                , licensed under{" "}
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
              <p className="text-[11px] text-slate-400 leading-relaxed max-w-4xl mx-auto">
                © 2026 NVIDIA, the NVIDIA logo, and NVIDIA Inception are trademarks of NVIDIA Corporation. Google Cloud, Vertex AI, and Google for Startups are trademarks of Google LLC. Amazon Web Services and AWS Activate are trademarks of Amazon.com, Inc. Microsoft and Azure are trademarks of Microsoft Corporation.
              </p>
            </div>
          </footer>

          <AuthLoginModal
            isOpen={isLoginModalOpen}
            onClose={() => setIsLoginModalOpen(false)}
          />
        </div>
      </InfoPageContext.Provider>
    </ErrorBoundary>
  );
}
