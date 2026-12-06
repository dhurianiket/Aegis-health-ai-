import React, { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "motion/react";
import { useAuth } from "../../context/AuthContext";
import { db } from "../../lib/firebase/config";
import { collection, onSnapshot, query, orderBy, where } from "firebase/firestore";
import { useProfile } from "../../context/ProfileContext";
import { getSourceForMarker, getUrgencyAndNextStep } from "../../services/clinical/sourceGroundedService";
import { parseSafeTimestamp } from "../../utils/dateUtils";
import {
  FileText,
  Loader2,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Download,
  Stethoscope,
  Activity,
  Search,
  Filter,
  LayoutGrid,
  List
} from "lucide-react";
import { format } from "date-fns";
import LabTrendChart from "../Dashboard/LabTrendChart"; // We can reuse this or copy its logic for Trends View
import VisualLabReportCard from "../LabReports/VisualLabReportCard";

import { exportToFhirBundle, downloadFhirJson } from "../../services/clinical/fhirService";
import { RegionalAudioPlayer } from "../Common/RegionalAudioPlayer";
import {
  evaluateLabSanityGuard,
  extractSanitySnapshotsFromReports,
} from "../../services/clinical/labSanityGuard";
import {
  getIcmrNutritionGuidanceForMarkers,
  ICMR_NUTRITION_DISCLAIMER,
} from "../../services/clinical/icmrNutritionGuide";

function buildVernacularReportBriefScript(report: LabReport): string {
  const lab = report.hospitalName && report.hospitalName !== "Unknown" ? report.hospitalName : report.fileName || "your lab";
  const obs = report.extractedData?.observations || report.extractedData?.lab_values || [];
  const flagged = obs
    .filter((m: any) => {
      const s = String(m?.status || m?.flag || "").toLowerCase();
      return s === "high" || s === "low" || s === "abnormal" || s === "critical";
    })
    .slice(0, 4)
    .map((m: any) => `${m.marker || m.testName || m.name} is ${m.value} ${m.unit || ""}`.trim());

  const parts = [
    `Health summary for ${lab} report${report.date ? ` dated ${report.date}` : ""}.`,
    `${obs.length} lab markers were recorded.`,
    flagged.length > 0
      ? `Values worth reviewing with your doctor include: ${flagged.join("; ")}.`
      : "No markers were flagged outside the printed reference ranges on this report.",
    report.aiSummary || report.extractedData?.summary || "",
    "This is educational health information only. Please discuss these numbers with a registered medical practitioner before making any medicine or health decisions.",
  ];
  return parts.filter(Boolean).join(" ").slice(0, 1200);
}

interface LabReport {
  id: string;
  type?: string;
  fileName?: string;
  hospitalName?: string;
  doctorName?: string;
  date?: string;
  uploadedAt: string;
  fileUrl?: string;
  extractedData?: {
    observations?: any[];
    lab_values?: any[];
    summary?: string;
  };
  aiSummary?: string;
  status?: "complete" | "processing" | "error";
  profileId?: string;
}

function ReportCard({ report, showCheckbox, isSelected, onToggleSelection }: { report: LabReport, showCheckbox?: boolean, isSelected?: boolean, onToggleSelection?: (id: string) => void }) {
  const [expanded, setExpanded] = useState(false);
  const labName = report.hospitalName && report.hospitalName !== "Unknown" ? report.hospitalName : report.fileName || "Lab Report";
  const docType = report.type || "Document";
  const doctor = report.doctorName && report.doctorName !== "Unknown" ? report.doctorName : null;

  let dateText = "Unknown Date";
  if (report.date) {
    try {
      dateText = format(new Date(report.date), "dd MMM yyyy");
    } catch (e) {
      dateText = report.date;
    }
  }

  const observations = report.extractedData?.observations || report.extractedData?.lab_values || [];
  const observationCount = observations.length;
  const status = report.status || "complete";

  const downloadSummary = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(report.extractedData, null, 2));
    const dlAnchorElem = document.createElement('a');
    dlAnchorElem.setAttribute("href", dataStr);
    dlAnchorElem.setAttribute("download", `aegis_extraction_${report.fileName || 'report'}.json`);
    dlAnchorElem.click();
  };

  const handleExportFhir = () => {
    const patient = { id: report.profileId || 'patient-user', name: 'Patient' };
    const bundle = exportToFhirBundle(patient, [report]);
    downloadFhirJson(bundle, `fhir_r4_${report.fileName || report.id || 'report'}.json`);
  };

  return (
    <div className={`bg-[var(--color-surface)] border ${isSelected ? 'border-[var(--color-primary)] ring-1 ring-[var(--color-primary)]/50' : 'border-[var(--color-border)]'} rounded-2xl p-4 hover:shadow-md transition-all`}>
      <div className="flex flex-col sm:flex-row justify-between gap-4">
        <div className="flex items-start gap-4">
          {showCheckbox && (
            <div className="pt-2">
              <input 
                type="checkbox" 
                checked={!!isSelected} 
                onChange={() => onToggleSelection && onToggleSelection(report.id)}
                className="w-4 h-4 cursor-pointer accent-[var(--color-primary)]"
                aria-label={`Select report ${report.fileName || report.id}`}
              />
            </div>
          )}
          <div className="w-12 h-12 bg-[var(--color-primary)]/10 text-[var(--color-primary)] rounded-xl flex items-center justify-center shrink-0">
            {docType.toLowerCase().includes('consult') ? <Stethoscope className="w-6 h-6" /> : <FileText className="w-6 h-6" />}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
               <span className="px-2 py-0.5 rounded text-xs font-bold uppercase tracking-wider bg-surface text-muted border border-border mt-0.5">
                  {docType}
               </span>
               <span className="text-xs text-muted font-medium mt-0.5">{dateText}</span>
            </div>
            <h3 className="font-semibold text-lg text-[var(--color-text)] leading-tight whitespace-normal break-words sm:max-w-md">
              {labName}
            </h3>
            <div className="text-sm mt-1">
              {doctor && (
                <p className="mb-0.5 font-medium text-[var(--color-text)] whitespace-normal break-words">
                  {doctor.toLowerCase().startsWith('dr.') || doctor.toLowerCase().startsWith('dr ') ? doctor : `Dr. ${doctor}`}
                </p>
              )}
              <p className="text-[var(--color-text-muted)]">{observationCount} lab values found</p>
            </div>
          </div>
        </div>

        <div className="flex sm:flex-col gap-2 justify-end sm:items-end w-full sm:w-auto flex-wrap">
          <button
            onClick={handleExportFhir}
            title="Export as HL7 FHIR R4 JSON Bundle"
          className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[44px] bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 text-xs font-bold rounded-xl border border-indigo-500/20 transition-all active:scale-95 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <Activity size={15} className="text-indigo-500" /> FHIR R4
          </button>
          {report.fileUrl ? (
           <a href={report.fileUrl} target="_blank" rel="noopener noreferrer" className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] bg-[var(--color-bg)] hover:bg-surface text-theme text-xs font-bold rounded-xl border border-border transition-all active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]">
                <Download size={15} /> PDF
             </a>
          ) : (
           <button onClick={downloadSummary} className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] bg-[var(--color-bg)] hover:bg-surface text-theme text-xs font-bold rounded-xl border border-border transition-all active:scale-95 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]">
                <Download size={15} /> JSON
             </button>
          )}
          {observationCount > 0 && (
            <button
              onClick={() => setExpanded(!expanded)}
              className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] text-xs font-bold text-[var(--color-primary)] hover:underline focus:outline-none bg-[var(--color-primary)]/10 rounded-xl transition-all border border-[var(--color-primary)]/20 active:scale-95 cursor-pointer"
              aria-expanded={expanded}
              aria-controls={`report-details-${report.id}`}
            >
              {expanded ? "Hide Results" : "View Details"}
              {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          )}
        </div>
      </div>

      <AnimatePresence>
        {expanded && observationCount > 0 && (
          <motion.div
            id={`report-details-${report.id}`}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden mt-4 pt-4 border-t border-[var(--color-border)]"
          >
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm whitespace-normal break-words">
                <thead className="bg-[var(--color-bg)] text-[var(--color-text-muted)] text-xs uppercase tracking-widest font-semibold">
                  <tr>
                    <th className="px-4 py-3 rounded-l-lg w-1/4">Marker</th>
                    <th className="px-4 py-3 text-right w-1/5">Value</th>
                    <th className="px-4 py-3 w-1/5 text-center">Status</th>
                    <th className="px-4 py-3 w-1/5">Ref Range</th>
                    <th className="px-4 py-3 rounded-r-lg w-1/5">Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)] text-[var(--color-text)]">
                  {observations.map((m: any, i: number) => {
                    const flag = m.flag || m.status; // Fallback for old status
                    const isHigh = flag?.toLowerCase() === "high" || flag?.toLowerCase() === "abnormal";
                    const isLow = flag?.toLowerCase() === "low";
                    const isCritical = flag?.toLowerCase() === "critical";
                    const flagColor = isCritical ? "text-[var(--color-critical)] bg-[var(--color-critical)]/10" : isHigh ? "text-[var(--color-warning)] bg-[var(--color-warning)]/10" : isLow ? "text-orange-500 bg-orange-500/10" : "text-[var(--color-success)] bg-[var(--color-success)]/10";
                    const flagText = flag || "NORMAL";
                    const source = getSourceForMarker(m.testName || m.marker);
                    const urgency = getUrgencyAndNextStep(m.testName || m.marker, flagText, m.valueCanonical ?? m.valueOriginal ?? m.value);

                    return (
                      <tr key={i} className="hover:bg-[var(--color-bg)]/50 transition-colors">
                        <td className="px-4 py-3 font-medium flex items-center gap-2">
                          <span className="whitespace-normal break-words">{m.testName || m.marker}</span>
                        </td>
                        <td className="px-4 py-3 text-right font-medium">
                          {m.valueCanonical ?? m.valueOriginal ?? m.value}{" "}
                          <span className="text-[var(--color-text-muted)] text-xs font-normal ml-0.5">
                            {m.unitCanonical || m.unit}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className={`px-2 py-0.5 rounded text-xs font-bold uppercase tracking-wider ${flagColor}`}>
                            {flagText}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-[var(--color-text-muted)] text-xs">
                          {m.referenceLow !== null && m.referenceLow !== undefined && m.referenceHigh !== null && m.referenceHigh !== undefined
                            ? `${m.referenceLow}–${m.referenceHigh}`
                            : m.reference_range || "-"}
                        </td>
                        <td className="px-4 py-3 text-[var(--color-text-muted)] text-xs">
                          <div className="space-y-1">
                            {source ? (
                              <a 
                                href={source.url} 
                                target="_blank" 
                                rel="noopener noreferrer" 
                                className="text-[var(--color-primary)] hover:underline inline-flex items-center gap-1 font-medium"
                                id={`ref-link-dt-${m.id || i}`}
                              >
                                {source.name}
                              </a>
                            ) : (
                              <span className="text-[var(--color-text-faint)] text-xs italic block">reference not available</span>
                            )}
                            <div className="flex flex-col gap-0.5 mt-1 pt-1 border-t border-[var(--color-border)]/20">
                              <span className={`inline-block px-1.5 py-0.5 rounded text-xs font-bold uppercase tracking-wider w-fit ${urgency.badgeClass}`}>
                                {urgency.level} Urgency
                              </span>
                              <span className="text-xs text-[var(--color-text-faint)] leading-tight">{urgency.nextStep}</span>
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* MOBILE LAYOUT */}
            <div className="md:hidden flex flex-col gap-3">
              {observations.map((m: any, i: number) => {
                const flag = m.flag || m.status;
                const isHigh = flag?.toLowerCase() === "high" || flag?.toLowerCase() === "abnormal";
                const isLow = flag?.toLowerCase() === "low";
                const isCritical = flag?.toLowerCase() === "critical";
                const flagColor = isCritical ? "text-[var(--color-critical)] border-[var(--color-critical)] bg-[var(--color-critical)]/10" : isHigh ? "text-[var(--color-warning)] border-[var(--color-warning)] bg-[var(--color-warning)]/10" : isLow ? "text-orange-500 border-orange-500 bg-orange-500/10" : "text-[var(--color-success)] border-[var(--color-success)] bg-[var(--color-success)]/10";
                const flagText = flag || "NORMAL";
                const source = getSourceForMarker(m.testName || m.marker);
                const urgency = getUrgencyAndNextStep(m.testName || m.marker, flagText, m.valueCanonical ?? m.valueOriginal ?? m.value);

                return (
                  <div key={i} className="bg-white/[0.02] dark:bg-white/[0.03] border border-[var(--color-border)] rounded-2xl p-4 flex flex-col gap-2">
                    <div className="flex justify-between items-start gap-4">
                      <h4 className="font-semibold text-[var(--color-text)] text-sm leading-5 whitespace-normal break-words">
                        {m.testName || m.marker}
                      </h4>
                      <span className={`px-2 py-0.5 rounded text-xs font-bold uppercase tracking-wider border shrink-0 ${flagColor}`}>
                        {flagText}
                      </span>
                    </div>

                    <div className="flex flex-col gap-1 mt-1">
                      <div className="font-bold text-[var(--color-text)] text-lg leading-tight">
                        {m.valueCanonical ?? m.valueOriginal ?? m.value}
                        { (m.unitCanonical || m.unit) && (
                          <span className="text-[var(--color-text-muted)] text-xs font-normal ml-1">
                            {m.unitCanonical || m.unit}
                          </span>
                        )}
                      </div>
                      
                      <div className="text-[var(--color-text-muted)] text-xs">
                        Reference: {m.referenceLow !== null && m.referenceLow !== undefined && m.referenceHigh !== null && m.referenceHigh !== undefined
                          ? `${m.referenceLow}–${m.referenceHigh}`
                          : m.reference_range || "-"}
                      </div>

                      <div className="text-[var(--color-text-muted)] text-xs mt-1">
                        Source: {source ? (
                          <a 
                            href={source.url} 
                            target="_blank" 
                            rel="noopener noreferrer" 
                            className="text-[var(--color-primary)] hover:underline font-medium inline-flex items-center gap-1"
                            id={`ref-link-mb-${m.id || i}`}
                          >
                            {source.name}
                          </a>
                        ) : (
                          <span className="text-[var(--color-text-faint)] text-xs italic">reference not available</span>
                        )}
                      </div>

                      <div className="mt-2 pt-2 border-t border-[var(--color-border)]/20 flex flex-col gap-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs text-[var(--color-text-muted)] font-medium">Urgency:</span>
                          <span className={`px-1.5 py-0.5 rounded text-xs font-bold uppercase tracking-wider ${urgency.badgeClass}`}>
                            {urgency.level}
                          </span>
                        </div>
                        <div className="text-xs text-[var(--color-text-muted)]">
                          <span className="font-medium">Next Step:</span> <span className="text-[var(--color-text-faint)]">{urgency.nextStep}</span>
                        </div>
                      </div>
                    </div>
                    {m.interpretation && (
                      <div className="text-[var(--color-text-faint)] text-xs mt-1 italic">
                        {m.interpretation}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {(report.aiSummary || report.extractedData?.summary) && (
               <div className="mt-4 p-4 rounded-xl bg-surface/50 border border-[var(--color-border)] text-sm leading-relaxed text-[var(--color-text-muted)]">
                  <strong>Findings:</strong> {report.aiSummary || report.extractedData?.summary}
               </div>
            )}
            <div className="mt-4">
              <RegionalAudioPlayer
                title="60s Vernacular Report Brief (Play or Export MP3 for Parents / WhatsApp)"
                textToNarrate={buildVernacularReportBriefScript(report)}
                downloadFileName={`aegis-brief-${report.date || report.id}.mp3`}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

import ReportHistory from "./ReportHistory";
import ReportComparison from "../Dashboard/ReportComparison";
import ClinicalHandover from "./ClinicalHandover";
import ClinicalCalculatorsPanel from "./ClinicalCalculatorsPanel";
import InboundLabInboxPanel from "./InboundLabInboxPanel";
import { DEMO_DOCUMENTS } from "../../data/sandboxDemoData";

export default function LabReportsSection({ onOpenChat, onNavigateToUpload }: { onOpenChat?: () => void; onNavigateToUpload?: () => void; }) {
  const { user } = useAuth();
  const { activeProfile } = useProfile();
  const [reports, setReports] = useState<LabReport[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  const [activeTab, setActiveTab] = useState<'list'|'trends'|'calculators'|'history'|'share'>('list');
  const [viewFormat, setViewFormat] = useState<'visual'|'tabular'>('visual');
  const [filterType, setFilterType] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedReports, setSelectedReports] = useState<string[]>([]);
  const [showComparison, setShowComparison] = useState(false);

  const toggleSelection = (id: string) => {
    setSelectedReports(prev => {
      if (prev.includes(id)) {
        return prev.filter(r => r !== id);
      } else {
        if (prev.length >= 2) {
          // Deselect oldest item in selection (first item added) and add new one
          return [prev[1], id];
        }
        return [...prev, id];
      }
    });
  };

  useEffect(() => {
    if (!user) {
      setReports(DEMO_DOCUMENTS as unknown as LabReport[]);
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    let q = query(collection(db, "users", user.uid, "documents"));
    if (activeProfile?.id) {
       q = query(q, where("profileId", "==", activeProfile.id));
    }
    
    // We sort locally since we might not have a composite index for profileId + date DESC
    const unsubscribe = onSnapshot(q, (snapshot) => {
       const docs = snapshot.docs.map(doc => ({
         id: doc.id,
         ...doc.data(),
         uploadedAt: doc.data().createdAt?.toDate?.()?.toISOString() || doc.data().date || new Date().toISOString(),
         status: "complete"
       })) as LabReport[];
       
       const mappedDocs = docs.map(doc => ({
         doc,
         time: parseSafeTimestamp(doc.date)?.getTime() || 0
       }));
       mappedDocs.sort((a, b) => b.time - a.time);
       setReports(mappedDocs.map(m => m.doc));
       setIsLoading(false);
    }, (err) => {
       console.error("Error fetching reports real-time:", err);
       setIsLoading(false);
    });
    
    return () => unsubscribe();
  }, [user, activeProfile]);

  const sanityFindings = useMemo(() => {
    const snapshots = extractSanitySnapshotsFromReports(reports);
    return evaluateLabSanityGuard(snapshots);
  }, [reports]);

  const nutritionCards = useMemo(() => {
    const latest = reports[0];
    if (!latest) return [];
    const obs = latest.extractedData?.observations || latest.extractedData?.lab_values || [];
    const mapped = obs
      .map((m: any) => ({
        name: String(m?.marker || m?.testName || m?.name || "").trim(),
        value: typeof m?.value === "number" ? m.value : parseFloat(String(m?.value ?? "")),
        unit: String(m?.unit || ""),
        status: String(m?.status || m?.flag || ""),
      }))
      .filter((m: any) => m.name && Number.isFinite(m.value));
    return getIcmrNutritionGuidanceForMarkers(mapped);
  }, [reports]);

  const filteredReports = useMemo(() => {
     const queryStr = searchQuery.trim().toLowerCase();
     const hasQuery = queryStr.length > 0;
     const isFilterAll = filterType === 'All';
     const isLabReports = filterType === 'Lab Reports';
     const isConsultations = filterType === 'Consultations';

     return reports.filter(r => {
        if (!isFilterAll) {
           const rType = r.type ? r.type.toLowerCase() : '';
           let typeMatch = false;
           if (isLabReports) {
              typeMatch = rType.includes('lab') || rType.includes('blood') || rType.includes('pathology');
           } else if (isConsultations) {
              typeMatch = rType.includes('consult') || rType.includes('visit');
           } else {
              typeMatch = true;
           }
           if (!typeMatch) return false;
        }

        if (hasQuery) {
           if (r.hospitalName && r.hospitalName.toLowerCase().includes(queryStr)) return true;
           if (r.doctorName && r.doctorName.toLowerCase().includes(queryStr)) return true;

           const labValues = r.extractedData?.lab_values;
           if (labValues && labValues.length > 0) {
              for (let i = 0; i < labValues.length; i++) {
                 const l = labValues[i];
                 const markerName = l.marker || l.testName;
                 if (markerName && markerName.toLowerCase().includes(queryStr)) {
                    return true;
                 }
              }
           }
           return false;
        }
        return true;
     });
  }, [reports, filterType, searchQuery]);

  return (
    <div className="space-y-8 max-w-5xl mx-auto pb-24">
      {/* Header and Controls */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--color-border)] pb-6">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-[var(--color-text)] mb-2">Vault & Analytics</h2>
          <div className="flex bg-[var(--color-bg)] border border-[var(--color-border)] p-1 rounded-[16px] inline-flex overflow-x-auto max-w-full scrollbar-none">
             <button id="tab-btn-docs" onClick={() => setActiveTab('list')} className={`focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--color-bg)] px-4 sm:px-6 py-2.5 min-h-[44px] rounded-xl text-xs font-bold uppercase tracking-widest transition-all active:scale-95 cursor-pointer whitespace-nowrap ${activeTab === 'list' ? 'bg-[var(--color-surface)] text-[var(--color-text)] shadow-sm' : 'text-muted hover:text-[var(--color-text)]'}`}>
                Documents
             </button>
             <button id="tab-btn-trends" onClick={() => setActiveTab('trends')} className={`focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--color-bg)] px-4 sm:px-6 py-2.5 min-h-[44px] rounded-xl text-xs font-bold uppercase tracking-widest transition-all active:scale-95 cursor-pointer whitespace-nowrap ${activeTab === 'trends' ? 'bg-[var(--color-surface)] text-[var(--color-text)] shadow-sm' : 'text-muted hover:text-[var(--color-text)]'}`}>
                Trends & Charts
             </button>
             <button id="tab-btn-calculators" onClick={() => setActiveTab('calculators')} className={`focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--color-bg)] px-4 sm:px-6 py-2.5 min-h-[44px] rounded-xl text-xs font-bold uppercase tracking-widest transition-all active:scale-95 cursor-pointer whitespace-nowrap ${activeTab === 'calculators' ? 'bg-[var(--color-surface)] text-[var(--color-text)] shadow-sm' : 'text-muted hover:text-[var(--color-text)]'}`}>
                Calculators
             </button>
             <button id="tab-btn-history" onClick={() => setActiveTab('history')} className={`focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--color-bg)] px-4 sm:px-6 py-2.5 min-h-[44px] rounded-xl text-xs font-bold uppercase tracking-widest transition-all active:scale-95 cursor-pointer whitespace-nowrap ${activeTab === 'history' ? 'bg-[var(--color-surface)] text-[var(--color-text)] shadow-sm' : 'text-muted hover:text-[var(--color-text)]'}`}>
                History
             </button>
             <button id="tab-btn-share" onClick={() => setActiveTab('share')} className={`focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--color-bg)] px-4 sm:px-6 py-2.5 min-h-[44px] rounded-xl text-xs font-bold uppercase tracking-widest transition-all active:scale-95 cursor-pointer whitespace-nowrap ${activeTab === 'share' ? 'bg-[var(--color-surface)] text-[var(--color-text)] shadow-sm' : 'text-muted hover:text-[var(--color-text)]'}`}>
                Share
             </button>
          </div>
        </div>
        <button onClick={() => onNavigateToUpload && onNavigateToUpload()} className="px-6 py-3 min-h-[44px] rounded-[14px] text-xs font-bold uppercase tracking-widest transition-all active:scale-95 cursor-pointer bg-[var(--color-text)] text-[var(--color-bg)] hover:opacity-90 shadow-lg flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-text)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-bg)]">
          Upload New Report
        </button>
      </div>

      {activeTab === 'list' && (
        <>
            <InboundLabInboxPanel />
            {sanityFindings.length > 0 && (
              <section
                aria-label="Cross-Lab Sample Integrity and Sanity Checks"
                data-testid="lab-sanity-guard-banner"
                className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-2.5"
              >
                <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 text-xs font-extrabold uppercase tracking-wider">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>Sample-Integrity &amp; Cross-Lab Sanity Guard ({sanityFindings.length})</span>
                </div>
                <div className="space-y-2">
                  {sanityFindings.map((finding) => (
                    <div
                      key={finding.id}
                      className="rounded-xl bg-[var(--color-surface)] border border-amber-500/25 p-3 text-xs space-y-1"
                    >
                      <p className="font-bold text-[var(--color-text)]">{finding.title}</p>
                      <p className="text-[var(--color-text-muted)] leading-relaxed">{finding.explanation}</p>
                      <p className="text-amber-700 dark:text-amber-300 font-semibold">{finding.recommendedStep}</p>
                      <p className="text-[11px] text-[var(--color-text-faint)]">{finding.safetyNote}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex flex-wrap gap-2">
                  {['All', 'Lab Reports', 'Consultations', 'Other'].map(f => (
                    <button key={f} onClick={() => setFilterType(f)} className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all ${filterType === f ? 'bg-primary text-white dark:text-slate-950 font-bold' : 'bg-surface text-muted hover:bg-border/50 border border-border'}`}>
                      {f}
                    </button>
                  ))}
                </div>

                {/* View Format Switcher */}
                <div className="flex bg-surface border border-border p-1 rounded-xl items-center">
                  <button
                    onClick={() => setViewFormat('visual')}
                    title="Visual 4-Zone Range Cards"
                    className={`focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                      viewFormat === 'visual'
                        ? 'bg-primary text-white dark:text-slate-950 shadow-sm'
                        : 'text-muted hover:text-theme'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span>Visual Cards</span>
                  </button>
                  <button
                    onClick={() => setViewFormat('tabular')}
                    title="Tabular Grid View"
                    className={`focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                      viewFormat === 'tabular'
                        ? 'bg-primary text-white dark:text-slate-950 shadow-sm'
                        : 'text-muted hover:text-theme'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                    <span>Tabular Grid</span>
                  </button>
                </div>
              </div>

              <div className="relative w-full md:w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
                <input 
                  type="text" 
                  aria-label="Search lab reports"
                  placeholder="Search markers, doctors..." 
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-surface border border-border rounded-full pl-9 pr-4 py-2 text-sm text-[var(--color-text)] placeholder-muted focus:outline-none focus:border-primary/50 transition-colors"
                />
              </div>
            </div>

            <div className="space-y-4">
              {isLoading ? (
                [...Array(3)].map((_, i) => (
                  <div key={i} className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-4 animate-pulse">
                    <div className="flex gap-4">
                      <div className="w-12 h-12 bg-[var(--color-bg)] rounded-xl" />
                      <div className="flex-1 space-y-3">
                        <div className="w-1/3 h-5 bg-[var(--color-bg)] rounded" />
                        <div className="w-1/4 h-3 bg-[var(--color-bg)] rounded" />
                      </div>
                    </div>
                  </div>
                ))
              ) : filteredReports.length > 0 ? (
                <div className="flex flex-col gap-5">
                  {filteredReports.map((report) => (
                    viewFormat === 'visual' ? (
                      <VisualLabReportCard
                        key={report.id}
                        report={report}
                        historicalReports={reports}
                        showCheckbox={reports.length >= 2}
                        isSelected={selectedReports.includes(report.id)}
                        onToggleSelection={toggleSelection}
                      />
                    ) : (
                      <ReportCard 
                        key={report.id} 
                        report={report} 
                        showCheckbox={reports.length >= 2} 
                        isSelected={selectedReports.includes(report.id)}
                        onToggleSelection={toggleSelection}
                      />
                    )
                  ))}
                </div>
              ) : (
                 <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[32px] p-12 text-center flex flex-col items-center">
                 <div className="w-20 h-20 bg-[var(--color-bg)] rounded-full flex items-center justify-center mb-6">
                    <Filter className="w-10 h-10 text-[var(--color-text-muted)]" strokeWidth={1} />
                 </div>
                 <h3 className="section-title mb-2 text-[var(--color-text)]">{reports.length === 0 ? "Your health vault is empty." : "No matches found"}</h3>
                 <p className="text-[var(--color-text-muted)] text-sm mb-8 max-w-sm">
                    {reports.length === 0 ? "Upload your first lab report to generate insights and track your trends." : "Try adjusting your filters or search terms."}
                 </p>
                 {reports.length === 0 && (
                    <button onClick={() => onNavigateToUpload && onNavigateToUpload()} className="px-8 py-3 bg-[var(--color-primary)] text-white rounded-full font-bold text-sm hover:opacity-90 transition-opacity focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-surface)]">
                       Upload Report
                    </button>
                 )}
                 </div>
              )}
           </div>
        </>
      )}

      {activeTab === 'trends' && (
        <div className="space-y-8">
           <LabTrendChart reports={reports} />
        </div>
      )}

      {activeTab === 'calculators' && (
        <div className="space-y-8">
           <ClinicalCalculatorsPanel reports={reports} profile={activeProfile} />
           {nutritionCards.length > 0 && (
             <section
               data-testid="icmr-nutrition-guide-panel"
               aria-label="ICMR-NIN 2024 Indian Kitchen and Lifestyle Guide"
               className="rounded-3xl border border-emerald-500/30 bg-[var(--color-surface)] p-5 md:p-6 space-y-4"
             >
               <div>
                 <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                   ICMR-NIN 2024 Indian Kitchen &amp; Lifestyle Reference
                 </span>
                 <h3 className="text-lg font-bold text-[var(--color-text)] mt-0.5">
                   Practical Indian Dietary &amp; Habit Patterns for Your Flagged Markers
                 </h3>
               </div>
               <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                 {nutritionCards.map((card) => (
                   <div
                     key={card.id}
                     className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] p-4 space-y-2.5 text-xs"
                   >
                     <div className="flex items-center justify-between gap-2 flex-wrap">
                       <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold text-[11px]">
                         {card.triggerLabel}
                       </span>
                       <span className="text-[10px] font-mono text-[var(--color-text-faint)]">
                         {card.icmrReference}
                       </span>
                     </div>
                     <h4 className="text-sm font-bold text-[var(--color-text)]">{card.headline}</h4>
                     <ul className="list-disc pl-4 space-y-1 text-[var(--color-text-muted)] leading-relaxed">
                       {card.indianKitchenSwaps.map((s, idx) => (
                         <li key={idx}>{s}</li>
                       ))}
                       {card.practicalHabits.map((h, idx) => (
                         <li key={`h-${idx}`}>{h}</li>
                       ))}
                     </ul>
                     <p className="text-[11px] text-amber-700 dark:text-amber-300 pt-1 border-t border-[var(--color-border)]">
                       {card.cautionNote}
                     </p>
                   </div>
                 ))}
               </div>
               <p className="text-[11px] text-[var(--color-text-faint)]">
                 {ICMR_NUTRITION_DISCLAIMER}
               </p>
             </section>
           )}
        </div>
      )}

      {activeTab === 'history' && (
        <div className="space-y-8">
           <ReportHistory />
        </div>
      )}

      {activeTab === 'share' && (
        <div className="space-y-8">
           <ClinicalHandover />
        </div>
      )}

      <div className="pt-8 mt-12 border-t border-[var(--color-border)] opacity-40 text-center">
        <p className="text-xs text-[var(--color-text-faint)] font-mono uppercase tracking-[0.15em]">
          Built by <a href="https://aniket.aegishealthai.co.in/" target="_blank" rel="noopener noreferrer" className="text-[var(--color-text-muted)] hover:text-[var(--color-text)] underline decoration-[var(--color-text-faint)] transition-colors">Aniket Dhuri</a> · Powered by Gemini AI
        </p>
      </div>

      <AnimatePresence>
        {selectedReports.length === 2 && !showComparison && (
          <motion.div 
            initial={{ opacity: 0, y: 100 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 100 }}
            className="fixed bottom-0 left-0 right-0 p-4 bg-surface border-t border-border shadow-[0_-10px_40px_rgba(0,0,0,0.1)] z-40"
          >
            <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
              <span className="text-sm font-semibold text-text">2 reports selected for comparison</span>
              <button 
                onClick={() => setShowComparison(true)}
                className="w-full sm:w-auto px-6 py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-sm font-bold uppercase tracking-widest shadow-xl transition-colors text-center focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-surface)]"
              >
                Compare Selected
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {showComparison && selectedReports.length === 2 && (() => {
        const reportA = reports.find(r => r.id === selectedReports[0]);
        const reportB = reports.find(r => r.id === selectedReports[1]);
        
        let dateA = reportA?.date || reportA?.uploadedAt || "Unknown date";
        let dateB = reportB?.date || reportB?.uploadedAt || "Unknown date";
        
        try { if (reportA?.date) dateA = format(new Date(reportA.date), "MMM d, yyyy"); } catch(e) {}
        try { if (reportB?.date) dateB = format(new Date(reportB.date), "MMM d, yyyy"); } catch(e) {}

        return (
          <div className="fixed inset-0 z-[100] bg-surface/95 backdrop-blur-sm overflow-y-auto w-full h-screen">
            <ReportComparison 
              reportAId={selectedReports[0]}
              reportBId={selectedReports[1]}
              reportADate={dateA}
              reportBDate={dateB}
              onClose={() => setShowComparison(false)}
            />
          </div>
        );
      })()}
    </div>
  );
}
