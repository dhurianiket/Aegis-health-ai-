import React, { useState } from 'react';
import { ArrowUpRight, ChevronDown, Database, FileJson, ShieldAlert, Server } from 'lucide-react';
import { Link } from 'react-router-dom';

const TECHNICAL_ITEMS = [
  {
    icon: FileJson,
    title: 'ABDM, ABHA & HL7 FHIR R4',
    detail:
      'Live Cloudflare Edge ABDM v3 gateway bridge (M1/M2/M3 with server SHA-256 provenance receipts), Mumbai Cloud Healthcare FHIR R4 & DICOMweb (STOW-RS/QIDO-RS) stores, HMAC-SHA256 NABL partner lab webhooks, and Amazon Comprehend Medical SNOMED CT, ICD-10-CM, and RxNorm coding.',
  },
  {
    icon: Server,
    title: 'Mumbai Data Residency & DPDP Act 2023',
    detail:
      'Core cloud services run in Google Cloud Mumbai (asia-south1) and AWS Mumbai (ap-south-1) behind a Cloudflare Zero-Trust Edge gateway with pre-send Indian PHI de-identification, locked Firestore rules, and 1-click account erasure.',
  },
  {
    icon: ShieldAlert,
    title: 'Multi-Cloud Clinical AI & Scale-to-Zero L4 GPU HAI-DEF',
    detail:
      'Protected by Google Cloud Model Armor (asia-south1) and NVIDIA NIM real-time Specialist Safety Auditing; combines AMIE-inspired 5-stage clinical intake, Vertex AI Gemini (with Context Caching), AWS Mumbai Bedrock (Claude Sonnet 4.6, Amazon Ergo-1.0, Mistral Large 3, Qwen3-VL, Voxtral), and private scale-to-zero L4 GPU Google HAI-DEF MedGemma 2 26B-A4B, TxGemma 9B, MedSigLIP-448, and HeAR.',
  },
  {
    icon: Database,
    title: 'Cross-Lab Unit Normalization',
    detail:
      'Eliminates LLM math drift with deterministic CKD-EPI 2021 eGFR, FIB-4, HOMA-IR, ICMR South Asian BMI, Corrected Calcium, and Anion Gap calculators alongside Indian unit canonicalization (lakhs/cumm, mmol/L, µmol/L) and SBAR visit briefs.',
  },
] as const;

export const ForTechnicalReaders: React.FC = () => {
  const [open, setOpen] = useState(false);

  return (
    <div className="px-6 -mt-6 pb-10">
      <div className="max-w-6xl mx-auto">
        <div className="aegis-hairline-surface rounded-[24px] overflow-hidden">
          <button
            type="button"
            aria-expanded={open}
            aria-controls="technical-readers-panel"
            onClick={() => setOpen((prev) => !prev)}
            className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-white/[0.04] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-400"
          >
            <div>
              <span className="text-sm font-semibold text-white">
                For clinics &amp; technical readers
              </span>
              <span className="block sm:inline sm:ml-2.5 text-xs text-sky-200/75">
                ABDM / ABHA, HL7 FHIR R4, Mumbai (asia-south1) residency, DPDP Act 2023 &amp; Model Armor
              </span>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-sky-300 shrink-0 transition-transform duration-200 ${
                open ? 'rotate-180' : ''
              }`}
            />
          </button>

          {open && (
            <div
              id="technical-readers-panel"
              className="px-6 pb-6 pt-2 border-t border-white/10 space-y-5"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3">
                {TECHNICAL_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.title}
                      className="rounded-2xl bg-[#060E24]/85 border border-white/[0.09] p-4 flex items-start gap-3"
                    >
                      <Icon className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
                      <div>
                        <h3 className="text-sm font-semibold text-white">{item.title}</h3>
                        <p className="mt-1 text-xs text-slate-300 leading-relaxed">{item.detail}</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs">
                <Link
                  to="/security.html"
                  className="inline-flex items-center gap-1 text-teal-300 hover:text-teal-200 font-semibold"
                >
                  <span>Read our Security architecture</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
                <Link
                  to="/engineering-playbook.html"
                  className="inline-flex items-center gap-1 text-sky-300 hover:text-sky-200 font-semibold"
                >
                  <span>Engineering Playbook</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
                <Link
                  to="/how-it-works.html"
                  className="inline-flex items-center gap-1 text-indigo-300 hover:text-indigo-200 font-semibold"
                >
                  <span>Detailed pipeline walkthrough</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ForTechnicalReaders;
