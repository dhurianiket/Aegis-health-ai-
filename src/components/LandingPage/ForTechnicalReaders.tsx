import React, { useState } from 'react';
import { ArrowUpRight, ChevronDown, Database, FileJson, ShieldAlert, Server } from 'lucide-react';
import { Link } from 'react-router-dom';

const TECHNICAL_ITEMS = [
  {
    icon: FileJson,
    title: 'ABDM, ABHA & HL7 FHIR R4',
    detail:
      'Supports ABHA health ID linking workflows and exports structured HL7 FHIR R4 Observation and DiagnosticReport bundles mapped to standard clinical vocabularies.',
  },
  {
    icon: Server,
    title: 'Mumbai Data Residency & DPDP Act 2023',
    detail:
      'Core cloud services run in Google Cloud Mumbai (asia-south1) with tenant-isolated per-user storage rules, encryption at rest and in transit, and user-initiated deletion.',
  },
  {
    icon: ShieldAlert,
    title: 'AI Safety Firewall & Multimodal Pipeline',
    detail:
      'Protected by Google Cloud Model Armor prompt screening in asia-south1, Gemini multimodal report extraction, Cloud Text-to-Speech (en-IN, hi-IN, mr-IN), and local Air Quality API context.',
  },
  {
    icon: Database,
    title: 'Cross-Lab Unit Normalization',
    detail:
      'Normalizes inconsistent Indian pathology units (mg/dL, mmol/L, nmol/L, U/L) and constructs structured SBAR Doctor Visit Prep handovers for clinicians.',
  },
] as const;

export const ForTechnicalReaders: React.FC = () => {
  const [open, setOpen] = useState(false);

  return (
    <div className="px-6 -mt-8 pb-12">
      <div className="max-w-6xl mx-auto">
        <div className="rounded-[24px] border border-white/10 bg-[#061121]/80 overflow-hidden">
          <button
            type="button"
            aria-expanded={open}
            aria-controls="technical-readers-panel"
            onClick={() => setOpen((prev) => !prev)}
            className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-white/[0.03] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-400"
          >
            <div>
              <span className="text-sm font-semibold text-white">
                For clinics &amp; technical readers
              </span>
              <span className="block sm:inline sm:ml-2.5 text-xs text-slate-400">
                ABDM / ABHA, HL7 FHIR R4, Mumbai (asia-south1) residency, DPDP Act 2023 &amp; Model Armor
              </span>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-teal-300 shrink-0 transition-transform duration-200 ${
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
                      className="rounded-2xl bg-[#040B16]/75 border border-white/[0.08] p-4 flex items-start gap-3"
                    >
                      <Icon className="w-4 h-4 text-teal-300 shrink-0 mt-0.5" />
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
                  className="inline-flex items-center gap-1 text-teal-300 hover:text-teal-200 font-medium"
                >
                  <span>Read our Security architecture</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
                <Link
                  to="/engineering-playbook.html"
                  className="inline-flex items-center gap-1 text-teal-300 hover:text-teal-200 font-medium"
                >
                  <span>Engineering Playbook</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
                <Link
                  to="/how-it-works.html"
                  className="inline-flex items-center gap-1 text-slate-300 hover:text-white font-medium"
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
