import React, { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  BookOpen,
  Calculator,
  Clock,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import InfoPageLayout from "./InfoPageLayout";
import {
  ALL_CLINICAL_BLOG_ENTRIES,
  type ClinicalBlogCategory,
} from "../../data/clinicalBlogs";
import { SpotlightCard } from "../ui/SpotlightCard";

const CATEGORIES: ReadonlyArray<"All" | ClinicalBlogCategory> = [
  "All",
  "Metabolic & Diabetes",
  "Vitamins & Thyroid",
  "Liver & Kidney",
  "Blood Counts",
];

export default function BlogsHub() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get("q") || "";
  const [query, setQuery] = useState(initialQuery);
  const [activeCategory, setActiveCategory] = useState<"All" | ClinicalBlogCategory>("All");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_CLINICAL_BLOG_ENTRIES.filter((item) => {
      if (activeCategory !== "All" && item.category !== activeCategory) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.loincBadge.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [query, activeCategory]);

  const handleQueryChange = (val: string) => {
    setQuery(val);
    if (val.trim()) {
      setSearchParams({ q: val.trim() }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  return (
    <InfoPageLayout activePath="/blogs">
      <main className="flex-1 py-14 px-4 md:px-6 font-sans relative z-10">
        <div className="max-w-6xl mx-auto space-y-10">
          {/* Header */}
          <header className="text-center max-w-3xl mx-auto space-y-4">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-xs font-mono font-bold uppercase tracking-widest">
              <BookOpen className="w-3.5 h-3.5" />
              Indian Clinical Lab Library · ICMR / KDIGO / RSSDI Grounded
            </div>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-white leading-tight">
              Plain-Language Guides to{" "}
              <span className="bg-gradient-to-r from-emerald-300 via-teal-300 to-sky-300 bg-clip-text text-transparent">
                Indian Blood &amp; Lab Reports
              </span>
            </h1>
            <p className="text-slate-300 text-base md:text-lg leading-relaxed">
              Clear, evidence-referenced explainers for Thyrocare, Metropolis, Dr. Lal PathLabs, and hospital lab reports — paired with free deterministic clinical calculators and doctor-visit questions.
            </p>
          </header>

          {/* Search & Category Filter */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 bg-[#0B1736]/80 border border-white/10 rounded-2xl p-4">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Search clinical guides"
                value={query}
                onChange={(e) => handleQueryChange(e.target.value)}
                placeholder="Search HbA1c, Vitamin D nmol/L, SGPT, TSH, Creatinine, CBC..."
                className="w-full min-h-[44px] rounded-xl bg-[#060E24] border border-white/15 pl-10 pr-4 py-2 text-sm text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-400"
              />
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter guides by category">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  aria-pressed={activeCategory === cat}
                  className={`px-3.5 py-2 min-h-[44px] rounded-xl text-xs font-bold transition-colors ${
                    activeCategory === cat
                      ? "bg-teal-400 text-slate-950"
                      : "bg-white/5 text-slate-300 hover:bg-white/10 border border-white/10"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Articles Grid */}
          {filtered.length === 0 ? (
            <div className="rounded-3xl border border-white/10 bg-[#0B1736]/70 p-10 text-center space-y-3">
              <p className="text-base font-bold text-white">No clinical guides matched "{query}".</p>
              <button
                type="button"
                onClick={() => {
                  handleQueryChange("");
                  setActiveCategory("All");
                }}
                className="px-4 py-2 rounded-xl bg-teal-400 text-slate-950 text-xs font-bold"
              >
                Reset Search
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filtered.map((post) => (
                <SpotlightCard
                  key={post.slug}
                  spotlightColor="rgba(16, 185, 129, 0.16)"
                  className="bg-[#0B1736]/90 border border-white/10 rounded-3xl p-6 flex flex-col justify-between gap-5 hover:border-emerald-400/40 transition-colors"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/25 text-emerald-300 font-semibold">
                        {post.category}
                      </span>
                      <span className="text-slate-400 flex items-center gap-1">
                        <Clock className="w-3 h-3" /> {post.readTime}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono text-sky-300">{post.loincBadge}</p>
                    <h2 className="text-lg font-extrabold text-white leading-snug">
                      <Link to={post.path} className="hover:text-teal-300 transition-colors">
                        {post.title}
                      </Link>
                    </h2>
                    <p className="text-sm text-slate-300 leading-relaxed">{post.description}</p>
                  </div>

                  <div className="pt-3 border-t border-white/10 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        to={post.path}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-300 hover:text-teal-200"
                      >
                        Read Full Guide <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                      <Link
                        to={post.relatedToolPath}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-300 hover:text-sky-200"
                      >
                        <Calculator className="w-3 h-3" /> Tool
                      </Link>
                    </div>
                  </div>
                </SpotlightCard>
              ))}
            </div>
          )}

          {/* Bottom Tools + Demo Strip */}
          <section className="rounded-3xl border border-teal-400/25 bg-[#0A1935]/90 p-6 md:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-teal-300">
                <ShieldCheck className="w-4 h-4" /> Educational Health Literacy · RSS Feed Available
              </div>
              <h2 className="text-xl font-extrabold text-white">
                Want to decode your own multi-page lab PDF in 60 seconds?
              </h2>
              <p className="text-sm text-slate-300">
                Try our zero-login calculators or upload a Thyrocare, Metropolis, or Dr. Lal report to get 3-year trends, sample-error sanity checks, and a 1-page SBAR doctor brief.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <Link
                to="/tools"
                className="inline-flex items-center gap-2 px-4 py-3 min-h-[44px] rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-bold"
              >
                <Calculator className="w-4 h-4" /> Free Calculators
              </Link>
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 px-5 py-3 min-h-[44px] rounded-xl bg-teal-400 hover:bg-teal-300 text-slate-950 text-xs font-bold"
              >
                <Sparkles className="w-4 h-4" /> Open Live Workspace
              </Link>
            </div>
          </section>
        </div>
      </main>
    </InfoPageLayout>
  );
}
