import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDownCircle,
  ArrowRight,
  CheckCircle2,
  FileText,
  MoveHorizontal,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  TrendingDown,
  TrendingUp,
  Volume2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useReducedMotion } from 'motion/react';
import type { AtlasLanguage } from './bodyAtlasData';

export interface ProblemRevealProps {
  language?: AtlasLanguage;
  onSelectLanguage?: (lang: AtlasLanguage) => void;
}

interface RawLabRow {
  code: string;
  method: string;
  value: string;
  unit: string;
  ref: string;
  flag: '' | 'HIGH' | 'LOW';
}

const RAW_LAB_ROWS: ReadonlyArray<RawLabRow> = [
  { code: 'GLYCOSYLATED HB (HbA1c)', method: 'HPLC — NGSP', value: '5.8', unit: '%', ref: '4.0 – 5.6', flag: 'HIGH' },
  { code: 'LDL CHOLESTEROL, DIRECT', method: 'Enzymatic Colorimetric', value: '142.0', unit: 'mg/dL', ref: '< 100.0', flag: 'HIGH' },
  { code: 'ALANINE AMINOTRANSFERASE (ALT)', method: 'IFCC without P5P', value: '34', unit: 'U/L', ref: '7 – 56', flag: '' },
  { code: 'ASPARTATE AMINOTRANSFERASE (AST)', method: 'IFCC Kinetic', value: '29', unit: 'U/L', ref: '10 – 40', flag: '' },
  { code: 'SERUM CREATININE', method: 'Modified Jaffe', value: '0.90', unit: 'mg/dL', ref: '0.70 – 1.20', flag: '' },
  { code: 'HAEMOGLOBIN (CYANMET)', method: 'SLS Photometry', value: '13.8', unit: 'g/dL', ref: '13.5 – 17.5', flag: '' },
  { code: 'MEAN CORPUSCULAR VOL (MCV)', method: 'Impedance', value: '88.4', unit: 'fL', ref: '80.0 – 100.0', flag: '' },
  { code: 'RED CELL DIST. WIDTH (RDW-CV)', method: 'Automated Histogram', value: '13.4', unit: '%', ref: '11.5 – 14.5', flag: '' },
  { code: 'VITAMIN B12 (CYANOCOBALAMIN)', method: 'CLIA Chemiluminescence', value: '210', unit: 'pg/mL', ref: '239 – 931', flag: 'LOW' },
  { code: 'SERUM URIC ACID', method: 'Uricase / POD', value: '5.6', unit: 'mg/dL', ref: '3.5 – 7.2', flag: '' },
];

interface PriorityMarkerCard {
  id: string;
  shortCode: string;
  value: string;
  unit: string;
  cutoffLabel: string;
  markerPct: number;
  deltaLabel: string;
  deltaTrend: 'up' | 'down';
  sparklinePoints: string;
  sparkStroke: string;
  copy: Record<AtlasLanguage, { title: string; badge: string; note: string }>;
}

const PRIORITY_MARKERS: ReadonlyArray<PriorityMarkerCard> = [
  {
    id: 'hba1c',
    shortCode: 'HbA1c',
    value: '5.8',
    unit: '%',
    cutoffLabel: 'Usual < 5.7%',
    markerPct: 62,
    deltaLabel: '+0.2% vs May',
    deltaTrend: 'up',
    sparklinePoints: '2,20 18,18 34,15 50,12 66,8',
    sparkStroke: '#FBBF24',
    copy: {
      en: {
        title: '3-Month Blood Sugar',
        badge: 'Discuss',
        note: 'Just 0.1% past the 5.7% edge — an early, reversible nudge on daily meals & evening walks.',
      },
      hi: {
        title: '3 महीने की ब्लड शुगर',
        badge: 'डॉक्टर से बात करें',
        note: 'सामान्य 5.7% सीमा से बस 0.1% ऊपर — खान-पान और रोज़ की सैर से शुरुआत में सुधार आसान है।',
      },
      mr: {
        title: '3 महिन्यांची रक्तातील साखर',
        badge: 'डॉक्टरांशी बोला',
        note: 'नेहमीच्या 5.7% मर्यादेपेक्षा फक्त 0.1% जास्त — आहार आणि चालण्याने लवकर सुधारणा शक्य आहे.',
      },
    },
  },
  {
    id: 'ldl',
    shortCode: 'LDL',
    value: '142',
    unit: 'mg/dL',
    cutoffLabel: 'Ideal < 100',
    markerPct: 74,
    deltaLabel: '-14 mg/dL ↓',
    deltaTrend: 'down',
    sparklinePoints: '2,7 18,9 34,13 50,16 66,19',
    sparkStroke: '#FB923C',
    copy: {
      en: {
        title: 'Heart Cholesterol',
        badge: 'Discuss',
        note: 'Trending down since last report, still above the heart-friendly 100 target. Worth reviewing cooking oils.',
      },
      hi: {
        title: 'हृदय कोलेस्ट्रॉल (LDL)',
        badge: 'डॉक्टर से बात करें',
        note: 'पिछली रिपोर्ट से कम हो रहा है, पर 100 के आदर्श लक्ष्य से ऊपर है। तेल और खान-पान पर चर्चा करें।',
      },
      mr: {
        title: 'हृदय कोलेस्ट्रॉल (LDL)',
        badge: 'डॉक्टरांशी बोला',
        note: 'मागील अहवालापेक्षा कमी होत आहे, पण 100 च्या आदर्श लक्ष्यापेक्षा वर आहे. आहाराबद्दल चर्चा करा.',
      },
    },
  },
];

interface SupportingMarkerCard {
  id: string;
  shortCode: string;
  value: string;
  unit: string;
  markerPct: number;
  tone: 'steady' | 'low';
  copy: Record<AtlasLanguage, { title: string; badge: string; note: string }>;
}

const SUPPORTING_MARKERS: ReadonlyArray<SupportingMarkerCard> = [
  {
    id: 'alt',
    shortCode: 'ALT',
    value: '34',
    unit: 'U/L',
    markerPct: 44,
    tone: 'steady',
    copy: {
      en: { title: 'Liver Enzyme', badge: 'In range', note: 'Calm and steady inside 7–56.' },
      hi: { title: 'लिवर एंज़ाइम', badge: 'सामान्य', note: '7–56 की सामान्य सीमा में।' },
      mr: { title: 'यकृत एन्झाइम', badge: 'सामान्य', note: '7–56 च्या सामान्य मर्यादेत.' },
    },
  },
  {
    id: 'creatinine',
    shortCode: 'Cr',
    value: '0.90',
    unit: 'mg/dL',
    markerPct: 42,
    tone: 'steady',
    copy: {
      en: { title: 'Kidney Filter', badge: 'In range', note: 'Healthy filtration inside 0.7–1.2.' },
      hi: { title: 'किडनी फ़िल्टर', badge: 'सामान्य', note: '0.7–1.2 सीमा में स्वस्थ।' },
      mr: { title: 'मूत्रपिंड गाळण', badge: 'सामान्य', note: '0.7–1.2 मर्यादेत उत्तम.' },
    },
  },
  {
    id: 'hemoglobin',
    shortCode: 'Hb',
    value: '13.8',
    unit: 'g/dL',
    markerPct: 36,
    tone: 'steady',
    copy: {
      en: { title: 'Oxygen Carrier', badge: 'In range', note: 'Steady oxygen delivery level.' },
      hi: { title: 'हीमोग्लोबिन', badge: 'सामान्य', note: 'ऑक्सीजन स्तर संतुलित है।' },
      mr: { title: 'हिमोग्लोबिन', badge: 'सामान्य', note: 'ऑक्सिजन पातळी स्थिर आहे.' },
    },
  },
  {
    id: 'b12',
    shortCode: 'B12',
    value: '210',
    unit: 'pg/mL',
    markerPct: 18,
    tone: 'low',
    copy: {
      en: { title: 'Nerves & Energy', badge: 'Low side', note: 'Common in Indian diets — easy to replenish.' },
      hi: { title: 'नसें और ऊर्जा', badge: 'थोड़ा कम', note: 'भारतीय आहार में आम — आसानी से पूरा होता है।' },
      mr: { title: 'मज्जातंतू व ऊर्जा', badge: 'किंचित कमी', note: 'भारतीय आहारात सामान्य — सुधारणे सोपे.' },
    },
  },
];

interface OrganSnapshotRow {
  id: string;
  dotColor: string;
  copy: Record<AtlasLanguage, { label: string; status: string }>;
}

const ORGAN_STATUS_PILLS: ReadonlyArray<OrganSnapshotRow> = [
  {
    id: 'heart',
    dotColor: '#FB923C',
    copy: {
      en: { label: 'Heart & Vessels', status: 'Watch LDL' },
      hi: { label: 'हृदय और नसें', status: 'LDL देखें' },
      mr: { label: 'हृदय व रक्तवाहिन्या', status: 'LDL पहा' },
    },
  },
  {
    id: 'metabolic',
    dotColor: '#FBBF24',
    copy: {
      en: { label: 'Metabolic', status: 'Early nudge' },
      hi: { label: 'मेटाबोलिक', status: 'शुरुआती संकेत' },
      mr: { label: 'चयापचय', status: 'सौम्य इशारा' },
    },
  },
  {
    id: 'liver',
    dotColor: '#34D399',
    copy: {
      en: { label: 'Liver', status: 'Steady' },
      hi: { label: 'लिवर', status: 'स्थिर' },
      mr: { label: 'यकृत', status: 'स्थिर' },
    },
  },
  {
    id: 'kidneys',
    dotColor: '#34D399',
    copy: {
      en: { label: 'Kidneys', status: 'Steady' },
      hi: { label: 'किडनी', status: 'स्थिर' },
      mr: { label: 'मूत्रपिंड', status: 'स्थिर' },
    },
  },
  {
    id: 'nerves',
    dotColor: '#A78BFA',
    copy: {
      en: { label: 'Brain & Nerves', status: 'Check B12' },
      hi: { label: 'दिमाग और नसें', status: 'B12 जांचें' },
      mr: { label: 'मेंदू व मज्जातंतू', status: 'B12 तपासा' },
    },
  },
];

const DASHBOARD_COPY: Record<
  AtlasLanguage,
  {
    overviewTitle: string;
    overviewSubtitle: string;
    gaugeLabel: string;
    gaugeSub: string;
    optimalLabel: string;
    highLabel: string;
    organHeading: string;
    organCount: string;
    normalizedBanner: string;
    voiceLabel: string;
    prepTitle: string;
    questions: ReadonlyArray<string>;
    ctaLabel: string;
  }
> = {
  en: {
    overviewTitle: 'Health Overview · Sample Family Report',
    overviewSubtitle: 'Plain-language summary · Sample data, not a real patient',
    gaugeLabel: 'Readiness',
    gaugeSub: 'Steady · 2 gentle priorities',
    optimalLabel: 'Optimal',
    highLabel: 'High',
    organHeading: 'Organ Snapshot',
    organCount: '5 systems mapped',
    normalizedBanner: 'All 10 lab rows read, grouped by organ & translated without jargon',
    voiceLabel: 'Listen in English, हिन्दी, or मराठी',
    prepTitle: 'Doctor Visit Prep · 1-Page Sheet',
    questions: [
      'Should we repeat HbA1c in 90 days after meal & walking tweaks?',
      'For LDL 142 and B12 210, should we start with diet or supplements?',
    ],
    ctaLabel: 'Try with your own report',
  },
  hi: {
    overviewTitle: 'हेल्थ ओवरव्यू · सैंपल पारिवारिक रिपोर्ट',
    overviewSubtitle: 'सरल भाषा सारांश · केवल उदाहरण, वास्तविक मरीज़ नहीं',
    gaugeLabel: 'हेल्थ स्कोर',
    gaugeSub: 'स्थिर · 2 हल्के ध्यान बिंदु',
    optimalLabel: 'उत्तम',
    highLabel: 'अधिक',
    organHeading: 'अंगों की स्थिति',
    organCount: '5 अंग मैप किए गए',
    normalizedBanner: 'सभी 10 लैब मान पढ़े गए और सरल भाषा में व्यवस्थित किए गए',
    voiceLabel: 'English, हिन्दी या मराठी में सुनें',
    prepTitle: 'डॉक्टर विज़िट तैयारी · 1-पेज शीट',
    questions: [
      'क्या खान-पान और सैर के बाद 90 दिनों में HbA1c दोबारा जांचना चाहिए?',
      'LDL 142 और B12 210 के लिए पहले आहार बदलें या सप्लीमेंट लें?',
    ],
    ctaLabel: 'अपनी रिपोर्ट के साथ आज़माएं',
  },
  mr: {
    overviewTitle: 'आरोग्य आढावा · नमुना कौटुंबिक अहवाल',
    overviewSubtitle: 'सोप्या भाषेतील सारांश · फक्त नमुना, खरा रुग्ण नाही',
    gaugeLabel: 'आरोग्य गुण',
    gaugeSub: 'स्थिर · 2 सौम्य मुद्दे',
    optimalLabel: 'उत्तम',
    highLabel: 'जास्त',
    organHeading: 'अवयव आढावा',
    organCount: '5 अवयव प्रणाली',
    normalizedBanner: 'सर्व 10 लॅब मूल्ये वाचून अवयवानुसार सोप्या भाषेत मांडली',
    voiceLabel: 'English, हिन्दी किंवा मराठीत ऐका',
    prepTitle: 'डॉक्टर भेट तयारी · 1-पान सारांश',
    questions: [
      'आहार व चालण्यात बदल करून 90 दिवसांनी HbA1c पुन्हा तपासावे का?',
      'LDL 142 आणि B12 210 साठी आधी आहार की सप्लिमेंट सुरू करावे?',
    ],
    ctaLabel: 'तुमच्या अहवालासह वापरून पहा',
  },
};

const BARCODE_BARS = [
  2, 1, 3, 1, 2, 2, 1, 3, 1, 1, 2, 3, 1, 2, 1, 2, 3, 1, 1, 2, 2, 1, 3, 1, 2,
];

const WAVEFORM_HEIGHTS = [38, 62, 85, 52, 92, 68, 44, 78, 96, 60, 48, 82, 56, 36];

const LANGUAGE_OPTIONS: ReadonlyArray<{ id: AtlasLanguage; label: string }> = [
  { id: 'en', label: 'EN' },
  { id: 'hi', label: 'हिन्दी' },
  { id: 'mr', label: 'मराठी' },
];

const VIEW_PRESETS = [
  { id: 'before', label: 'Raw Lab PDF', pct: 100, desktopOnly: false },
  { id: 'split', label: 'Split 50/50', pct: 50, desktopOnly: true },
  { id: 'after', label: 'Aegis Dashboard', pct: 0, desktopOnly: false },
] as const;

const HealthReadinessRing: React.FC<{ score: number; label: string; sub: string }> = ({
  score,
  label,
  sub,
}) => {
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (score / 100) * circumference;

  const radialTicks = useMemo(
    () =>
      Array.from({ length: 24 }, (_, idx) => {
        const rad = (((idx * 360) / 24 - 90) * Math.PI) / 180;
        const innerR = idx % 3 === 0 ? 40 : 41.5;
        const outerR = 44;
        return {
          x1: 48 + innerR * Math.cos(rad),
          y1: 48 + innerR * Math.sin(rad),
          x2: 48 + outerR * Math.cos(rad),
          y2: 48 + outerR * Math.sin(rad),
          major: idx % 3 === 0,
        };
      }),
    [],
  );

  return (
    <div className="flex items-center gap-3 rounded-2xl bg-[#07112B]/85 border border-teal-400/25 px-3.5 py-2 shadow-[0_0_28px_-10px_rgba(45,212,191,0.45)] shrink-0">
      <div className="relative h-14 w-14 sm:h-16 sm:w-16 shrink-0">
        <svg viewBox="0 0 96 96" className="h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id="aegis-compare-ring" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#2DD4BF" />
              <stop offset="55%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#818CF8" />
            </linearGradient>
          </defs>
          {radialTicks.map((t, idx) => (
            <line
              key={idx}
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              stroke={t.major ? 'rgba(45,212,191,0.55)' : 'rgba(148,163,184,0.28)'}
              strokeWidth={t.major ? 1.4 : 0.9}
              strokeLinecap="round"
            />
          ))}
          <circle
            cx="48"
            cy="48"
            r={radius}
            fill="none"
            stroke="rgba(148,163,184,0.18)"
            strokeWidth="6"
          />
          <circle
            cx="48"
            cy="48"
            r={radius}
            fill="none"
            stroke="url(#aegis-compare-ring)"
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            transform="rotate(-90 48 48)"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-base font-black text-white tabular-nums leading-none">{score}</span>
          <span className="text-[9px] font-semibold text-teal-300 leading-none mt-0.5">/ 100</span>
        </div>
      </div>
      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-wider text-teal-300">{label}</p>
        <p className="text-xs font-semibold text-white leading-snug mt-0.5">{sub}</p>
      </div>
    </div>
  );
};

const RawLabPdfPanel: React.FC<{ isAriaHidden?: boolean }> = ({ isAriaHidden = false }) => (
  <div
    data-light-surface="true"
    aria-hidden={isAriaHidden || undefined}
    className="h-full bg-[#F4F6FA] text-[#0F172A] border-t-4 border-[#0F172A] p-4 sm:p-5 flex flex-col justify-between gap-3"
  >
    {/* Lab Letterhead & Accession Barcode */}
    <div className="space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-2.5 pb-2.5 border-b border-slate-300">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded bg-[#0F172A] text-white px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider">
              <FileText className="w-3 h-3" />
              Raw Lab PDF
            </span>
            <span className="font-mono text-[10px] font-bold text-[#9F1239] bg-rose-100 border border-rose-300 px-2 py-0.5 rounded">
              3 ABNORMAL FLAGS
            </span>
          </div>
          <p className="mt-1.5 font-mono text-xs sm:text-sm font-bold tracking-tight text-[#0F172A]">
            METROPOLITAN DIAGNOSTIC &amp; PATHOLOGY LABS (SAMPLE)
          </p>
          <p className="font-mono text-[10.5px] font-semibold text-[#334155]">
            BIOCHEMISTRY · LIPID · HAEMATOLOGY · ACCESSION #LAB-2026-0849 · PAGE 1 OF 4
          </p>
        </div>

        <div className="flex flex-col items-start sm:items-end gap-1">
          <div className="flex items-stretch h-6 gap-[1.5px] bg-white px-2 py-1 border border-slate-300 rounded">
            {BARCODE_BARS.map((w, idx) => (
              <span
                key={idx}
                className="bg-[#0F172A] inline-block"
                style={{ width: `${w}px` }}
              />
            ))}
          </div>
          <span className="font-mono text-[9.5px] font-medium text-[#475569]">
            SAMPLE PATIENT · NOT A REAL PERSON
          </span>
        </div>
      </div>

      {/* Dense Specimen Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-2 rounded bg-[#E2E8F0]/90 border border-slate-300 px-3 py-1.5 font-mono text-[10px] text-[#1E293B]">
        <span className="truncate">
          <strong className="text-[#0F172A]">SPECIMEN:</strong> EDTA / SERUM
        </span>
        <span className="truncate sm:text-center">
          <strong className="text-[#0F172A]">ASSAYS:</strong> HPLC · IFCC · CLIA
        </span>
        <span className="truncate sm:text-right">
          <strong className="text-[#0F172A]">STATUS:</strong> FINAL VERIFIED
        </span>
      </div>
    </div>

    {/* Dense 10-Row Pathology Table */}
    <div className="overflow-hidden rounded-lg border border-slate-300 bg-white shadow-xs">
      <div className="grid grid-cols-12 gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 bg-[#0F172A] text-[9.5px] sm:text-[10px] font-mono font-bold text-[#F8FAFC] uppercase tracking-wider">
        <span className="col-span-5">INVESTIGATION / METHOD</span>
        <span className="col-span-3 sm:col-span-2 text-right">OBSERVED</span>
        <span className="hidden sm:block sm:col-span-2 text-right">UNIT</span>
        <span className="col-span-2 text-right">BIO REF</span>
        <span className="col-span-2 sm:col-span-1 text-right">FLG</span>
      </div>

      <div className="divide-y divide-slate-200 font-mono text-[10.5px] sm:text-[11px]">
        {RAW_LAB_ROWS.map((row) => {
          const isAbnormal = row.flag !== '';
          return (
            <div
              key={row.code}
              className={`grid grid-cols-12 gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 items-center ${
                isAbnormal ? 'bg-rose-50/85' : 'bg-white'
              }`}
            >
              <div className="col-span-5 min-w-0">
                <div className="font-bold text-[#0F172A] truncate leading-tight">{row.code}</div>
                <div className="text-[9.5px] font-medium text-[#475569] truncate">{row.method}</div>
              </div>
              <div
                className={`col-span-3 sm:col-span-2 text-right font-bold tabular-nums ${
                  isAbnormal ? 'text-[#BE123C]' : 'text-[#0F172A]'
                }`}
              >
                {row.value}
                <span className="sm:hidden text-[9px] font-medium text-[#475569] ml-0.5">
                  {row.unit}
                </span>
              </div>
              <div className="hidden sm:block sm:col-span-2 text-right font-medium text-[#334155] tabular-nums">
                {row.unit}
              </div>
              <div className="col-span-2 text-right font-medium text-[#334155] tabular-nums text-[10px] sm:text-[11px]">
                {row.ref}
              </div>
              <div className="col-span-2 sm:col-span-1 text-right">
                {row.flag ? (
                  <span className="inline-block rounded bg-[#DC2626] px-1.5 py-0.5 text-[8.5px] sm:text-[9px] font-extrabold text-white">
                    {row.flag}
                  </span>
                ) : (
                  <span className="text-[#64748B]">—</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>

    {/* Clinical Printout Footnote */}
    <div className="rounded bg-[#E2E8F0]/80 border border-slate-300 px-3 py-2 font-mono text-[10px] leading-relaxed text-[#334155]">
      * Values outside biological reference interval are flagged HIGH / LOW. Reference intervals are method-dependent (NGSP / IFCC). Kindly correlate clinically with patient history and prior reports. Continued on Pages 2–4 (Thyroid Profile, Lipid Ratios, Electrolytes, Urine Routine)...
    </div>
  </div>
);

const AegisDashboardPanel: React.FC<{
  language: AtlasLanguage;
  onStopDrag?: (e: React.PointerEvent) => void;
}> = ({ language, onStopDrag }) => {
  const copy = DASHBOARD_COPY[language];

  return (
    <div className="relative h-full bg-gradient-to-br from-[#0F2352] via-[#091638] to-[#060E26] text-white p-4 sm:p-5 flex flex-col justify-between gap-3.5 overflow-hidden">
      {/* Subtle 32px Telemetry Grid & Soft Ambient Orbs matching Hero3DHealthGauge */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.06]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern id="aegis-compare-grid" width="32" height="32" patternUnits="userSpaceOnUse">
            <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#2DD4BF" strokeWidth="0.75" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#aegis-compare-grid)" />
      </svg>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-teal-400/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-indigo-500/18 blur-3xl"
      />

      {/* Top Dashboard Hero Strip */}
      <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-white/10">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-500/18 border border-teal-400/35 px-2.5 py-0.5 text-[11px] font-bold text-teal-200">
              <Sparkles className="w-3 h-3 text-teal-300" />
              Aegis Health Dashboard
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-200">
              <CheckCircle2 className="w-3 h-3 text-emerald-300" />
              3 in range
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-400/30 px-2 py-0.5 text-[10.5px] font-semibold text-amber-200">
              <AlertCircle className="w-3 h-3 text-amber-300" />
              2 to discuss
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/15 border border-violet-400/30 px-2 py-0.5 text-[10.5px] font-semibold text-violet-200">
              <ArrowDownCircle className="w-3 h-3 text-violet-300" />
              1 low side
            </span>
          </div>

          <div>
            <h3 className="text-base sm:text-lg font-extrabold tracking-tight text-white leading-tight">
              {copy.overviewTitle}
            </h3>
            <p className="text-xs text-slate-300 mt-0.5">{copy.overviewSubtitle}</p>
          </div>
        </div>

        <HealthReadinessRing score={78} label={copy.gaugeLabel} sub={copy.gaugeSub} />
      </div>

      {/* Main 12-Column Dashboard Content */}
      <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch flex-1">
        {/* Left 8 Columns: Priority Visual Range Cards + Normalized Strip + Supporting 2x2 Grid */}
        <div className="lg:col-span-8 flex flex-col gap-3">
          {/* 2 Priority Cards with Range Spectrum Bars + 6-Month Sparklines */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {PRIORITY_MARKERS.map((marker) => {
              const mCopy = marker.copy[language];
              const TrendIcon = marker.deltaTrend === 'down' ? TrendingDown : TrendingUp;
              return (
                <div
                  key={marker.id}
                  className="rounded-2xl bg-[#091538]/90 border border-amber-400/30 p-3.5 flex flex-col justify-between gap-2.5 shadow-[0_12px_30px_-15px_rgba(245,158,11,0.28)]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">{mCopy.title}</p>
                      <p className="text-[10.5px] font-mono text-slate-400">{marker.shortCode}</p>
                    </div>
                    <span className="inline-flex items-center gap-1 shrink-0 rounded-full bg-amber-500/18 border border-amber-400/40 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                      <AlertCircle className="w-3 h-3 text-amber-300" />
                      {mCopy.badge}
                    </span>
                  </div>

                  {/* Value + 6-Month Velocity Sparkline */}
                  <div className="flex items-end justify-between gap-2">
                    <div className="flex items-baseline gap-1">
                      <span className="text-2xl font-black text-white tabular-nums tracking-tight">
                        {marker.value}
                      </span>
                      <span className="text-xs font-semibold text-slate-300">{marker.unit}</span>
                    </div>

                    <div className="flex flex-col items-end gap-0.5">
                      <svg
                        viewBox="0 0 68 24"
                        className="h-6 w-16 overflow-visible"
                        aria-hidden="true"
                      >
                        <polyline
                          fill="none"
                          stroke={marker.sparkStroke}
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          points={marker.sparklinePoints}
                        />
                        <circle
                          cx="66"
                          cy={marker.deltaTrend === 'down' ? 19 : 8}
                          r="3"
                          fill={marker.sparkStroke}
                        />
                      </svg>
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-300 tabular-nums">
                        <TrendIcon className="w-3 h-3 text-amber-300" />
                        {marker.deltaLabel}
                      </span>
                    </div>
                  </div>

                  {/* Visual Reference Spectrum Bar */}
                  <div className="space-y-1">
                    <div className="relative h-2 rounded-full overflow-hidden flex bg-white/10">
                      <span className="w-[52%] bg-emerald-400/75" />
                      <span className="w-[26%] bg-amber-400/80" />
                      <span className="w-[22%] bg-rose-400/80" />
                    </div>
                    <div className="relative h-0">
                      <span
                        className="absolute -top-3.5 -translate-x-1/2 h-3.5 w-3.5 rounded-full bg-white border-2 border-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.95)]"
                        style={{ left: `${marker.markerPct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-400 pt-0.5">
                      <span>{copy.optimalLabel}</span>
                      <span className="font-semibold text-amber-200">{marker.cutoffLabel}</span>
                      <span>{copy.highLabel}</span>
                    </div>
                  </div>

                  <p className="text-[11.5px] text-slate-200 leading-relaxed">{mCopy.note}</p>
                </div>
              );
            })}
          </div>

          {/* Slim Normalized Intelligence Strip (eliminates visual void & reinforces transformation) */}
          <div className="rounded-xl bg-teal-500/[0.08] border border-teal-400/20 px-3.5 py-2 flex items-center justify-between gap-2 text-[11px] text-teal-100">
            <span className="inline-flex items-center gap-2 min-w-0">
              <CheckCircle2 className="w-3.5 h-3.5 text-teal-300 shrink-0" />
              <span className="truncate">{copy.normalizedBanner}</span>
            </span>
            <span className="hidden sm:inline-block shrink-0 font-mono text-[10px] text-teal-300 font-bold">
              10 / 10
            </span>
          </div>

          {/* 4 Compact Biomarker Telemetry Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
            {SUPPORTING_MARKERS.map((marker) => {
              const mCopy = marker.copy[language];
              const isLow = marker.tone === 'low';
              return (
                <div
                  key={marker.id}
                  className={`rounded-2xl p-3 flex flex-col justify-between gap-2 border ${
                    isLow
                      ? 'bg-violet-500/[0.11] border-violet-400/30'
                      : 'bg-emerald-500/[0.08] border-emerald-400/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${
                          isLow ? 'bg-violet-400' : 'bg-emerald-400'
                        }`}
                      />
                      <span className="text-xs font-bold text-white truncate">{mCopy.title}</span>
                      <span className="text-[10px] font-mono text-slate-400">
                        ({marker.shortCode})
                      </span>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                        isLow
                          ? 'bg-violet-500/20 border-violet-400/35 text-violet-200'
                          : 'bg-emerald-500/18 border-emerald-400/35 text-emerald-200'
                      }`}
                    >
                      {mCopy.badge}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-baseline gap-1 shrink-0">
                      <span className="text-base font-extrabold text-white tabular-nums">
                        {marker.value}
                      </span>
                      <span className="text-[10.5px] text-slate-300">{marker.unit}</span>
                    </div>
                    <div className="relative flex-1 h-1.5 rounded-full bg-white/10 overflow-visible">
                      <div
                        className={`h-full rounded-full ${
                          isLow
                            ? 'bg-gradient-to-r from-violet-400/70 to-indigo-400/60 w-1/4'
                            : 'bg-gradient-to-r from-teal-400/75 to-emerald-400/75 w-3/4 mx-auto'
                        }`}
                      />
                      <span
                        className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-2.5 w-2.5 rounded-full bg-white border ${
                          isLow ? 'border-violet-400' : 'border-emerald-400'
                        }`}
                        style={{ left: `${marker.markerPct}%` }}
                      />
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-200 leading-snug">{mCopy.note}</p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right 4 Columns: Organ Snapshot + 3-Language Voice + Doctor Visit Prep */}
        <div className="lg:col-span-4 flex flex-col justify-between gap-3">
          {/* Organ Systems Snapshot */}
          <div className="rounded-2xl bg-[#07112B]/85 border border-white/12 p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                {copy.organHeading}
              </span>
              <span className="text-[10px] text-slate-400">{copy.organCount}</span>
            </div>
            <div className="space-y-1.5">
              {ORGAN_STATUS_PILLS.map((organ) => {
                const oCopy = organ.copy[language];
                return (
                  <div
                    key={organ.id}
                    className="flex items-center justify-between rounded-xl bg-white/[0.04] border border-white/[0.07] px-2.5 py-1.5 text-xs"
                  >
                    <span className="inline-flex items-center gap-2 text-slate-100 font-medium">
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{
                          backgroundColor: organ.dotColor,
                          boxShadow: `0 0 8px ${organ.dotColor}`,
                        }}
                      />
                      {oCopy.label}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-300">{oCopy.status}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3-Language Voice Playback Strip */}
          <div className="rounded-2xl bg-sky-500/[0.10] border border-sky-400/25 px-3.5 py-2.5 space-y-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-200">
              <Volume2 className="w-3.5 h-3.5 text-sky-300" />
              {copy.voiceLabel}
            </span>
            <div className="flex items-center gap-1 h-4" aria-hidden="true">
              {WAVEFORM_HEIGHTS.map((h, idx) => (
                <span
                  key={idx}
                  className="flex-1 rounded-full bg-gradient-to-t from-teal-400/70 to-sky-300/90"
                  style={{ height: `${h}%` }}
                />
              ))}
            </div>
          </div>

          {/* Doctor Visit Prep Card */}
          <div className="rounded-2xl bg-indigo-500/[0.14] border border-indigo-400/35 p-3.5 flex-1 flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="h-7 w-7 rounded-lg bg-indigo-500/25 border border-indigo-400/40 flex items-center justify-center shrink-0">
                  <Stethoscope className="w-3.5 h-3.5 text-indigo-200" />
                </span>
                <span className="text-xs font-bold text-indigo-100">{copy.prepTitle}</span>
              </div>
              <ul className="space-y-1.5 text-[11.5px] text-slate-200 leading-relaxed">
                {copy.questions.map((q) => (
                  <li key={q} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-teal-300 shrink-0" />
                    <span>{q}</span>
                  </li>
                ))}
              </ul>
            </div>

            <Link
              to="/dashboard"
              onPointerDown={onStopDrag}
              className="inline-flex items-center justify-center gap-1.5 w-full rounded-xl bg-gradient-to-r from-teal-400 via-sky-400 to-indigo-400 hover:brightness-110 text-[#050B1F] font-bold text-xs px-3.5 py-2.5 transition-[filter,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300"
            >
              <span>{copy.ctaLabel}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export const ProblemReveal: React.FC<ProblemRevealProps> = ({
  language: externalLanguage,
  onSelectLanguage,
}) => {
  const [internalLanguage, setInternalLanguage] = useState<AtlasLanguage>('en');
  const language = externalLanguage ?? internalLanguage;
  const setLanguage = onSelectLanguage ?? setInternalLanguage;

  const [splitPct, setSplitPct] = useState(46);
  const [isDragging, setIsDragging] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const animFrameRef = useRef<number | null>(null);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    return () => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
      }
    };
  }, []);

  const animateSplitTo = useCallback(
    (targetPct: number) => {
      setHasInteracted(true);
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
      if (prefersReducedMotion) {
        setSplitPct(targetPct);
        return;
      }
      const startPct = splitPct;
      const startTime = performance.now();
      const durationMs = 340;

      const step = (now: number) => {
        const elapsed = Math.min(1, (now - startTime) / durationMs);
        const eased = 1 - Math.pow(1 - elapsed, 3);
        setSplitPct(Math.round(startPct + (targetPct - startPct) * eased));
        if (elapsed < 1) {
          animFrameRef.current = requestAnimationFrame(step);
        } else {
          animFrameRef.current = null;
        }
      };
      animFrameRef.current = requestAnimationFrame(step);
    },
    [prefersReducedMotion, splitPct],
  );

  const updateFromClientX = useCallback((clientX: number) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplitPct(Math.round(Math.max(0, Math.min(100, pct))));
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    setHasInteracted(true);
    draggingRef.current = true;
    setIsDragging(true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    updateFromClientX(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = false;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      // ignore if already released
    }
  };

  const handleDividerKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setHasInteracted(true);
      setSplitPct((prev) => Math.max(0, prev - 5));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setHasInteracted(true);
      setSplitPct((prev) => Math.min(100, prev + 5));
    } else if (e.key === 'Home') {
      e.preventDefault();
      animateSplitTo(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      animateSplitTo(100);
    }
  };

  const stopDrag = (e: React.PointerEvent) => {
    e.stopPropagation();
  };

  const activePreset =
    splitPct >= 88 ? 'before' : splitPct <= 12 ? 'after' : 'split';
  const showSplitOverlayChrome = splitPct > 3 && splitPct < 97;
  const mobileShowingRawPdf = splitPct >= 50;

  return (
    <section id="problem" className="py-12 sm:py-20 px-6 relative">
      <div className="max-w-6xl mx-auto">
        {/* Header Row + Quick View Mode Presets */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-300 mb-2">
              Before &amp; after
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
              40 numbers on a PDF.{' '}
              <span className="aegis-aurora-text">Which ones actually matter?</span>
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-300 leading-relaxed">
              Pathology printouts are built for lab analyzers, not families. Drag the glowing Aurora scanner — or tap a preset — to watch a dense lab sheet transform into your real Aegis Dashboard.
            </p>
          </div>

          {/* Instant View Mode Presets */}
          <div
            role="group"
            aria-label="Before and after comparison presets"
            className="inline-flex items-center gap-1 rounded-2xl bg-[#081434]/90 border border-white/15 p-1.5 self-start lg:self-end shadow-lg"
          >
            {VIEW_PRESETS.map((preset) => {
              const isSelected = activePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => animateSplitTo(preset.pct)}
                  aria-pressed={isSelected}
                  className={`${
                    preset.desktopOnly ? 'hidden md:inline-flex' : 'inline-flex'
                  } items-center rounded-xl px-3.5 py-2 text-xs font-bold transition-[background-color,color,border-color] duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${
                    isSelected
                      ? 'bg-gradient-to-r from-teal-400/25 via-sky-400/25 to-indigo-400/25 border border-teal-400/45 text-white shadow-sm'
                      : 'border border-transparent text-slate-300 hover:text-white hover:bg-white/[0.05]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Showcase Frame with Ambient Aurora Halo */}
        <div className="relative">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-3 rounded-[36px] opacity-60 blur-2xl"
            style={{
              background:
                'radial-gradient(60% 80% at 18% 35%, rgba(45,212,191,0.18), transparent 65%), radial-gradient(60% 80% at 82% 55%, rgba(99,102,241,0.22), transparent 65%)',
            }}
          />

          <div className="relative rounded-[30px] border border-white/[0.16] bg-[#07112B] shadow-[0_30px_80px_-22px_rgba(2,6,23,0.92),0_0_56px_-24px_rgba(56,189,248,0.34)] overflow-hidden">
            {/* Window Status Topbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 bg-[#050C20]/95 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
                </div>

                {/* Desktop shows both side labels; Mobile dynamically reflects active panel */}
                <span
                  className={`${
                    mobileShowingRawPdf ? 'inline-flex' : 'hidden md:inline-flex'
                  } items-center gap-1.5 rounded-full bg-white/[0.06] border border-white/12 px-2.5 py-0.5 text-[11px] font-semibold text-slate-200`}
                >
                  <FileText className="w-3 h-3 text-slate-300" />
                  Before: Raw PDF
                </span>
                <span className="text-slate-500 hidden md:inline">→</span>
                <span
                  className={`${
                    !mobileShowingRawPdf ? 'inline-flex' : 'hidden md:inline-flex'
                  } items-center gap-1.5 rounded-full bg-teal-500/15 border border-teal-400/35 px-2.5 py-0.5 text-[11px] font-semibold text-teal-200`}
                >
                  <ShieldCheck className="w-3 h-3 text-teal-300" />
                  After: Aegis Dashboard
                </span>
              </div>

              {/* Language Switcher for Live Dashboard Preview */}
              <div className="flex items-center gap-2">
                <span className="hidden md:inline text-[11px] text-slate-400">
                  Dashboard language:
                </span>
                <div
                  role="group"
                  aria-label="Choose before and after dashboard language"
                  className="inline-flex items-center gap-0.5 rounded-full bg-white/[0.05] border border-white/12 p-0.5"
                >
                  {LANGUAGE_OPTIONS.map((opt) => {
                    const active = language === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setLanguage(opt.id)}
                        aria-pressed={active}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition-[background-color,color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${
                          active
                            ? 'bg-teal-400 text-[#050B1F]'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* DESKTOP & TABLET: Full-Bleed CSS-Grid Stacked Laser Wipe Stage with strict isolated stacking contexts */}
            <div
              ref={stageRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="hidden md:grid relative select-none touch-pan-y cursor-ew-resize overflow-hidden isolate"
            >
              {/* Layer 1 (Underlay, isolated z-0): Full Aegis Health AI Dashboard Replica */}
              <div className="col-start-1 row-start-1 relative z-0 isolate">
                <AegisDashboardPanel language={language} onStopDrag={stopDrag} />
              </div>

              {/* Layer 2 (Overlay, isolated z-10): Authentic Indian Pathology Lab PDF — 100% opaque wipe */}
              <div
                className="col-start-1 row-start-1 relative z-10 isolate pointer-events-none"
                style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
              >
                <RawLabPdfPanel isAriaHidden />
              </div>

              {/* Layer 3 (z-30): Luminous Aurora Scanner Beam & 44px Tactile Handle */}
              <div
                role="slider"
                tabIndex={0}
                aria-label="Drag divider to compare raw pathology PDF and Aegis Dashboard"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={splitPct}
                onKeyDown={handleDividerKeyDown}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  handlePointerDown(e);
                }}
                className={`absolute inset-y-0 z-30 -translate-x-1/2 focus-visible:outline-none group transition-opacity duration-200 ${
                  showSplitOverlayChrome ? 'opacity-100' : 'opacity-0 hover:opacity-100 focus-visible:opacity-100'
                }`}
                style={{ left: `${splitPct}%` }}
              >
                {/* Directional Soft Aurora Scan Feather */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-20 bg-gradient-to-r from-transparent via-sky-400/20 to-transparent"
                />
                {/* Crisp 2.5px Luminous Laser Beam */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none mx-auto h-full w-[2.5px] bg-gradient-to-b from-teal-300 via-sky-300 to-indigo-400 shadow-[0_0_24px_rgba(56,189,248,0.95)]"
                />
                {/* Accessible 44x44px Handle */}
                <div
                  className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-11 w-11 rounded-full bg-[#060E26]/95 border-2 border-sky-300 text-sky-100 shadow-[0_0_30px_rgba(56,189,248,0.75)] flex items-center justify-center transition-transform duration-150 group-focus-visible:ring-4 group-focus-visible:ring-teal-300/60 ${
                    isDragging ? 'scale-110 border-teal-300' : 'hover:scale-105'
                  }`}
                >
                  {!hasInteracted && !prefersReducedMotion && (
                    <span
                      aria-hidden="true"
                      className="absolute -inset-1.5 rounded-full border border-teal-300/60 animate-ping opacity-55"
                    />
                  )}
                  <MoveHorizontal className="w-5 h-5" />
                </div>
                {/* Floating Scanner Pill Label (clamped away from edges) */}
                {splitPct >= 14 && splitPct <= 86 && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#050B1F]/92 border border-sky-400/45 px-3 py-1 text-[10px] font-bold text-sky-200 shadow-lg backdrop-blur-md"
                  >
                    {splitPct}% PDF · {100 - splitPct}% Aegis
                  </div>
                )}
              </div>
            </div>

            {/* MOBILE (<768px): Crisp Full-Width View (Zero Crushed Columns) */}
            <div className="md:hidden">
              {mobileShowingRawPdf ? (
                <RawLabPdfPanel />
              ) : (
                <AegisDashboardPanel language={language} />
              )}
            </div>
          </div>

          {/* Bottom Scrubber & Accessible Range Control */}
          <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label htmlFor="problem-reveal-slider" className="text-xs text-slate-300">
              Slide to compare raw lab printout ({splitPct}%) vs Aegis Dashboard ({100 - splitPct}%)
            </label>
            <div className="flex items-center gap-3 w-full sm:w-80">
              <button
                type="button"
                onClick={() => animateSplitTo(0)}
                className="text-[11px] font-semibold text-teal-300 hover:text-teal-200 transition-colors duration-150 whitespace-nowrap"
              >
                ← Full Aegis
              </button>
              <input
                id="problem-reveal-slider"
                type="range"
                min={0}
                max={100}
                value={splitPct}
                onChange={(e) => {
                  setHasInteracted(true);
                  setSplitPct(Number(e.target.value));
                }}
                aria-label="Compare raw pathology report and Aegis Dashboard explanation"
                className="w-full accent-teal-400 cursor-pointer"
              />
              <button
                type="button"
                onClick={() => animateSplitTo(100)}
                className="text-[11px] font-semibold text-slate-300 hover:text-white transition-colors duration-150 whitespace-nowrap"
              >
                Full PDF →
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default ProblemReveal;
