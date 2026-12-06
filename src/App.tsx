import React, { Suspense, lazy, useEffect } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useAuth } from "./context/AuthContext";
import LandingPage from "./components/LandingPage/LandingPage";
import { initWebVitalsTelemetry, trackPageView } from "./utils/analytics";

const MainApp = lazy(() => import("./MainApp"));
const PrivacyPolicy = lazy(() => import("./components/Legal/PrivacyPolicy"));
const TermsOfService = lazy(() => import("./components/Legal/TermsOfService"));
const HowItWorks = lazy(() => import("./components/InfoPages/HowItWorks"));
const AboutUs = lazy(() => import("./components/InfoPages/AboutUs"));
const SecurityFirst = lazy(() => import("./components/InfoPages/SecurityFirst"));
const BlogHbA1c = lazy(() => import("./components/InfoPages/BlogHbA1c"));
const BlogCBC = lazy(() => import("./components/InfoPages/BlogCBC"));
const BlogsHub = lazy(() => import("./components/InfoPages/BlogsHub"));
const ClinicalBlogArticle = lazy(() => import("./components/InfoPages/ClinicalBlogArticle"));
const EngineeringPlaybook = lazy(() => import("./components/InfoPages/EngineeringPlaybook"));
const ClinicalToolsHub = lazy(() => import("./components/Tools/ClinicalToolsHub"));
const CalculatorToolPage = lazy(() => import("./components/Tools/CalculatorToolPage"));

const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  return <>{children}</>;
};

const WORKSPACE_HASHES = new Set([
  "#home",
  "#upload",
  "#reports",
  "#trends",
  "#sbar",
  "#specialist",
  "#medications",
  "#settings",
  "#profile",
  "#admin",
]);

/**
 * Tracks SPA route transitions once per navigation using zero-PHI path sanitization
 * and registers privacy-safe Core Web Vitals (LCP/CLS/INP) observation.
 */
const SpaAnalyticsBridge = () => {
  const location = useLocation();

  useEffect(() => {
    initWebVitalsTelemetry();
  }, []);

  useEffect(() => {
    trackPageView(`${location.pathname}${location.search}`);
  }, [location.pathname, location.search]);

  return null;
};

const PublicLandingPageRoute = () => {
  const { user, loading: authLoading } = useAuth();
  const location = useLocation();

  if (location.hash && WORKSPACE_HASHES.has(location.hash.toLowerCase())) {
    return <Navigate to={`/dashboard${location.hash}`} replace />;
  }

  if (authLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#040B16] text-slate-400">
        <Loader2 className="w-8 h-8 animate-spin text-teal-400" />
      </div>
    );
  }

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  return <LandingPage />;
};

const GlobalFallback = () => (
  <div className="flex h-screen items-center justify-center bg-[var(--color-bg)] text-[var(--color-text-muted)]">
    <Loader2 className="w-8 h-8 animate-spin" />
  </div>
);

export default function App() {
  return (
    <Suspense fallback={<GlobalFallback />}>
      <SpaAnalyticsBridge />
      <Routes>
        <Route path="/" element={<PublicLandingPageRoute />} />
        <Route path="/privacy-policy" element={<PrivacyPolicy />} />
        <Route path="/terms-of-service" element={<TermsOfService />} />

        <Route path="/how-it-works" element={<HowItWorks />} />
        <Route path="/how-it-works.html" element={<HowItWorks />} />
        <Route path="/about" element={<AboutUs />} />
        <Route path="/about.html" element={<AboutUs />} />
        <Route path="/security" element={<SecurityFirst />} />
        <Route path="/security.html" element={<SecurityFirst />} />
        <Route path="/engineering-playbook" element={<EngineeringPlaybook />} />
        <Route path="/engineering-playbook.html" element={<EngineeringPlaybook />} />

        {/* Clinical Guides & Blogs Hub */}
        <Route path="/blogs" element={<BlogsHub />} />
        <Route path="/blogs.html" element={<BlogsHub />} />
        <Route path="/blog-hba1c" element={<BlogHbA1c />} />
        <Route path="/blog-hba1c.html" element={<BlogHbA1c />} />
        <Route path="/blog-cbc" element={<BlogCBC />} />
        <Route path="/blog-cbc.html" element={<BlogCBC />} />
        <Route path="/blog-vitamin-d-india" element={<ClinicalBlogArticle slug="blog-vitamin-d-india" />} />
        <Route path="/blog-vitamin-d-india.html" element={<ClinicalBlogArticle slug="blog-vitamin-d-india" />} />
        <Route path="/blog-fatty-liver-sgpt-fib4" element={<ClinicalBlogArticle slug="blog-fatty-liver-sgpt-fib4" />} />
        <Route path="/blog-fatty-liver-sgpt-fib4.html" element={<ClinicalBlogArticle slug="blog-fatty-liver-sgpt-fib4" />} />
        <Route path="/blog-thyroid-tsh-india" element={<ClinicalBlogArticle slug="blog-thyroid-tsh-india" />} />
        <Route path="/blog-thyroid-tsh-india.html" element={<ClinicalBlogArticle slug="blog-thyroid-tsh-india" />} />
        <Route path="/blog-creatinine-egfr-kidney" element={<ClinicalBlogArticle slug="blog-creatinine-egfr-kidney" />} />
        <Route path="/blog-creatinine-egfr-kidney.html" element={<ClinicalBlogArticle slug="blog-creatinine-egfr-kidney" />} />

        {/* Public Zero-Login Clinical Tools Hub */}
        <Route path="/tools" element={<ClinicalToolsHub />} />
        <Route path="/tools.html" element={<ClinicalToolsHub />} />
        <Route path="/tools/egfr-calculator-india" element={<CalculatorToolPage slug="egfr-calculator-india" />} />
        <Route path="/tools/egfr-calculator-india.html" element={<CalculatorToolPage slug="egfr-calculator-india" />} />
        <Route path="/tools/hba1c-calculator-india" element={<CalculatorToolPage slug="hba1c-calculator-india" />} />
        <Route path="/tools/hba1c-calculator-india.html" element={<CalculatorToolPage slug="hba1c-calculator-india" />} />
        <Route path="/tools/fib4-fatty-liver-calculator" element={<CalculatorToolPage slug="fib4-fatty-liver-calculator" />} />
        <Route path="/tools/fib4-fatty-liver-calculator.html" element={<CalculatorToolPage slug="fib4-fatty-liver-calculator" />} />
        <Route path="/tools/homa-ir-calculator" element={<CalculatorToolPage slug="homa-ir-calculator" />} />
        <Route path="/tools/homa-ir-calculator.html" element={<CalculatorToolPage slug="homa-ir-calculator" />} />
        <Route path="/tools/icmr-south-asian-bmi" element={<CalculatorToolPage slug="icmr-south-asian-bmi" />} />
        <Route path="/tools/icmr-south-asian-bmi.html" element={<CalculatorToolPage slug="icmr-south-asian-bmi" />} />
        <Route path="/tools/indian-lab-unit-converter" element={<CalculatorToolPage slug="indian-lab-unit-converter" />} />
        <Route path="/tools/indian-lab-unit-converter.html" element={<CalculatorToolPage slug="indian-lab-unit-converter" />} />

        <Route path="/demo" element={<ProtectedRoute><MainApp /></ProtectedRoute>} />
        <Route path="/dashboard" element={<ProtectedRoute><MainApp /></ProtectedRoute>} />
        <Route path="*" element={<ProtectedRoute><MainApp /></ProtectedRoute>} />
      </Routes>
    </Suspense>
  );
}
