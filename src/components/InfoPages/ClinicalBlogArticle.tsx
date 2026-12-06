import React from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Calculator,
  Calendar,
  CheckCircle2,
  Clock,
  HelpCircle,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  User,
} from "lucide-react";
import InfoPageLayout from "./InfoPageLayout";
import { CLINICAL_BLOG_CATALOG } from "../../data/clinicalBlogs";

interface ClinicalBlogArticleProps {
  slug: string;
}

export default function ClinicalBlogArticle({ slug }: ClinicalBlogArticleProps) {
  const article =
    CLINICAL_BLOG_CATALOG.find((a) => a.slug === slug) || CLINICAL_BLOG_CATALOG[0];

  return (
    <InfoPageLayout activePath={article.path}>
      <main className="flex-1 py-12 px-4 md:px-6 font-sans relative z-10">
        <article className="max-w-4xl mx-auto bg-[#0B1736]/90 border border-white/10 rounded-3xl p-6 md:p-12 shadow-2xl space-y-10">
          {/* Breadcrumb */}
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-400">
            <Link to="/" className="hover:text-teal-300">
              Home
            </Link>
            <span>/</span>
            <Link to="/blogs" className="hover:text-teal-300 inline-flex items-center gap-1">
              <ArrowLeft className="w-3 h-3" /> Clinical Guides
            </Link>
            <span>/</span>
            <span className="text-slate-200 font-semibold truncate">{article.shortTitle}</span>
          </nav>

          {/* Header */}
          <header className="space-y-5 border-b border-white/10 pb-8">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-xs font-mono font-bold uppercase tracking-wider">
              {article.loincBadge}
            </div>
            <h1 className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-black text-white leading-tight">
              {article.title}
            </h1>
            <p className="text-base text-slate-300 leading-relaxed">{article.description}</p>

            {/* Author & Clinical Governance Metadata (E-E-A-T) */}
            <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-slate-300 pt-1">
              <span className="inline-flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-teal-400" /> Author: Aniket Rajesh Dhuri
              </span>
              <span>•</span>
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-teal-400" /> Updated {article.modifiedDate}
              </span>
              <span>•</span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-teal-400" /> {article.readTime}
              </span>
            </div>
            <p className="text-xs text-emerald-300/90 font-medium">
              Clinical Sources: {article.guidelineSources} · Strictly educational health literacy (not medical advice).
            </p>

            {/* High-Resolution 1200x630 Discover Hero Visual with LCP fetchpriority="high" */}
            <div className="rounded-2xl overflow-hidden border border-white/10 bg-[#060E24]">
              <img
                src="/aegis-launch-poster-landscape.png"
                alt={`${article.shortTitle} — Aegis Health AI Indian Clinical Guide`}
                width={1200}
                height={630}
                fetchPriority="high"
                className="w-full h-auto object-cover max-h-[300px]"
              />
            </div>
          </header>

          {/* Key Takeaways */}
          <section className="rounded-2xl border border-teal-400/30 bg-teal-950/25 p-6 space-y-3">
            <h2 className="text-sm font-mono uppercase tracking-widest text-teal-300 font-bold">
              Key Takeaways at a Glance
            </h2>
            <ul className="space-y-2.5 text-sm text-slate-200 leading-relaxed">
              {article.keyTakeaways.map((point, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0 mt-1" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
            <div className="pt-2">
              <Link
                to={article.relatedToolPath}
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-teal-400 hover:bg-teal-300 text-slate-950 text-xs font-bold transition-colors"
              >
                <Calculator className="w-4 h-4" />
                {article.relatedToolLabel}
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </section>

          {/* Reference Table */}
          <section className="space-y-4">
            <h2 className="text-xl md:text-2xl font-extrabold text-white">
              Indian Clinical Reference Bands
            </h2>
            <div className="overflow-x-auto rounded-2xl border border-white/10">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#060E24] text-xs font-mono uppercase tracking-wider text-teal-300">
                  <tr>
                    <th className="p-3.5">Category / Band</th>
                    <th className="p-3.5">Value Range</th>
                    {article.referenceTable.some((r) => r.siUnit) && (
                      <th className="p-3.5">SI Equivalent</th>
                    )}
                    <th className="p-3.5">Clinical Context</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10 text-slate-200">
                  {article.referenceTable.map((row, idx) => (
                    <tr key={idx} className="bg-[#08132B]/70">
                      <td className="p-3.5 font-bold text-white">{row.band}</td>
                      <td className="p-3.5 font-mono text-teal-200">{row.conventional}</td>
                      {article.referenceTable.some((r) => r.siUnit) && (
                        <td className="p-3.5 font-mono text-sky-200">{row.siUnit || "—"}</td>
                      )}
                      <td className="p-3.5 text-slate-300 leading-relaxed">{row.meaning}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Deep-Dive Narrative Sections */}
          <div className="space-y-8">
            {article.sections.map((sec, idx) => (
              <section key={idx} className="space-y-2.5">
                <h2 className="text-xl md:text-2xl font-extrabold text-white">{sec.heading}</h2>
                <p className="text-slate-200 text-base leading-relaxed">{sec.body}</p>
              </section>
            ))}
          </div>

          {/* Focused Questions for Your Doctor (RMP) */}
          <section className="rounded-2xl border border-sky-400/30 bg-sky-950/25 p-6 space-y-3">
            <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
              <MessageCircle className="w-5 h-5 text-sky-400" />
              Questions to Take to Your Doctor (RMP)
            </h2>
            <ol className="list-decimal pl-5 space-y-2 text-sm text-slate-200 leading-relaxed">
              {article.doctorQuestions.map((q, idx) => (
                <li key={idx}>{q}</li>
              ))}
            </ol>
          </section>

          {/* FAQs */}
          <section className="space-y-4">
            <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-teal-400" />
              Frequently Asked Questions
            </h2>
            <div className="space-y-3">
              {article.faqs.map((faq, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-white/10 bg-[#060E24]/80 p-4 space-y-1.5"
                >
                  <h3 className="text-sm font-bold text-white">{faq.q}</h3>
                  <p className="text-sm text-slate-300 leading-relaxed">{faq.a}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Medical Governance Footer & Workspace CTA */}
          <footer className="space-y-4 pt-6 border-t border-white/10">
            <div className="rounded-2xl border border-amber-400/25 bg-amber-950/25 p-4 text-xs text-amber-100 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <p>
                <strong>Medical Information Notice:</strong> This guide is strictly for patient education and doctor-visit preparation under India's Telemedicine Practice Guidelines 2020. It does not diagnose disease or recommend medicines. Always consult a registered medical practitioner (RMP).
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 px-5 py-3 min-h-[44px] rounded-xl bg-teal-400 hover:bg-teal-300 text-slate-950 text-sm font-bold transition-colors"
              >
                <Sparkles className="w-4 h-4" />
                Analyze Your Lab Report Free
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/blogs"
                className="text-sm font-semibold text-sky-300 hover:text-sky-200 underline underline-offset-4"
              >
                Explore All Clinical Guides →
              </Link>
            </div>
          </footer>
        </article>
      </main>
    </InfoPageLayout>
  );
}
