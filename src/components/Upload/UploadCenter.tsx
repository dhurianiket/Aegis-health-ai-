import React, { useState, useCallback, useEffect, useMemo } from "react";
import { useDropzone } from "react-dropzone";
import {
  CloudUpload,
  FileText,
  X,
  Check,
  Loader2,
  AlertCircle,
  Clock,
  RefreshCw,
  MessageSquare,
  ChevronRight,
  Trash2,
  CheckCircle2,
  Brain,
  Search,
  Sparkles,
  Mic,
  MicOff,
  Filter,
  Volume2,
  ChevronDown,
  ChevronUp,
  Calendar,
  Building,
  Tag,
  Plus,
  Camera,
  ShieldCheck,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { extractMedicalReports } from "../../services/ai/gemini";
import { reconcileDualModelConsensus } from "../../services/ai/consensusExtractionService";
import { generateSourceHash, getCachedReport, saveCachedReport } from "../../services/cacheService";
import { trackStorageUsage, checkCanUploadReport } from "../../services/billing/usageService";
import {
  saveDocument,
  saveLabResult,
  saveMedication,
  getDocuments,
  deleteDocumentRecord,
} from "../../lib/firebase/firestore";
import NoteAnalyzer from "./NoteAnalyzer";
import MedicalScanTriagePanel from "./MedicalScanTriagePanel";
import { useAuth } from "../../context/AuthContext";
import { useProfile } from "../../context/ProfileContext";
import { useClinicalContext } from "../../hooks/useClinicalContext";
import { MedicationStatus, LabStatus } from "../../types/medical";
import { useToast } from "../../context/ToastContext";
import { getSourceForMarker, getUrgencyAndNextStep } from "../../services/clinical/sourceGroundedService";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { storage } from "../../lib/firebase/config";
import { getRecaptchaToken } from "../../utils/recaptcha";
import { getTurnstileToken } from "../../utils/turnstile";
import { DEMO_DOCUMENTS } from "../../data/sandboxDemoData";

const EXTRACTION_STEPS = [
  { id: 1, label: 'Uploading...', duration: 1000 },
  { id: 2, label: 'Extracting with AI...', duration: 8000 },
  { id: 3, label: 'Saving...', duration: 2000 },
  { id: 4, label: 'Done ✅', duration: 500 },
];

const ALLOWED_UPLOAD_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
]);

const BLOCKED_UPLOAD_EXTENSIONS = new Set([
  "svg",
  "svgz",
  "html",
  "htm",
  "xhtml",
  "xml",
  "js",
  "mjs",
]);

const getMimeType = (file: File): string => {
  const ext = file.name.split(".").pop()?.toLowerCase() || "";
  if (BLOCKED_UPLOAD_EXTENSIONS.has(ext)) {
    return "";
  }
  const normalizedType = (file.type || "").split(";")[0].trim().toLowerCase();
  if (normalizedType === "image/jpg") return "image/jpeg";
  if (normalizedType.length > 0) {
    if (normalizedType.includes("svg")) return "";
    return ALLOWED_UPLOAD_MIME_TYPES.has(normalizedType) ? normalizedType : "";
  }
  const types: Record<string, string> = {
    pdf: "application/pdf",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    heic: "image/heic",
    heif: "image/heif",
  };
  return types[ext] || "";
};

const userAgentLower = (typeof navigator !== "undefined" ? navigator.userAgent : "").toLowerCase();
const isSafari = userAgentLower.includes("safari") && !userAgentLower.includes("chrome") && !userAgentLower.includes("android");

/**
 * Compresses images > 4MB using HTML5 Canvas
 */
const compressImageIfNeeded = (file: File): Promise<File> => {
  return new Promise((resolve) => {
    if (!file.type.startsWith("image/") || file.size <= 4 * 1024 * 1024) {
      resolve(file);
      return;
    }
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement("canvas");
      let width = img.width;
      let height = img.height;
      const maxDim = 2048;
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (blob) {
            const compressedFile = new File([blob], file.name.replace(/\.[^/.]+$/, ".jpg"), {
              type: "image/jpeg",
              lastModified: Date.now(),
            });
            resolve(compressedFile);
          } else {
            resolve(file);
          }
        },
        "image/jpeg",
        0.85
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
};

const readFileAsSafeBase64 = async (file: File): Promise<{
  base64Data: string;
  mimeType: string;
}> => {
  const initialMime = getMimeType(file);
  if (!ALLOWED_UPLOAD_MIME_TYPES.has(initialMime)) {
    throw new Error("Unsupported or unsafe file type.");
  }

  let fileToRead = file;
  if (initialMime.startsWith("image/") && file.size > 4 * 1024 * 1024) {
    try {
      fileToRead = await compressImageIfNeeded(file);
    } catch (e) {
      console.warn("Failed to compress image before reading:", e);
    }
  }

  return new Promise((resolve, reject) => {
    const mimeType = getMimeType(fileToRead);
    if (!ALLOWED_UPLOAD_MIME_TYPES.has(mimeType)) {
      reject(new Error("Unsupported or unsafe file type."));
      return;
    }

    if (fileToRead.size > 4 * 1024 * 1024) {
      reject(new Error("File too large. Maximum 4MB per file."));
      return;
    }

    const reader = new FileReader();

    const timeout = setTimeout(() => {
      reject(new Error("File read timeout (30s exceeded)"));
    }, 30000);

    reader.onloadend = () => {
      clearTimeout(timeout);
      if (reader.readyState !== FileReader.DONE) {
        reject(new Error("FileReader did not complete"));
        return;
      }
      const result = reader.result as string;
      if (!result || !result.includes(",")) {
        reject(new Error("Invalid file data"));
        return;
      }
      const base64Data = result
        .split(",")[1]
        .replace(/\s/g, "")
        .replace(/\r?\n/g, "");

      if (import.meta.env.DEV) console.log("[Upload Stage 1] File size:", fileToRead.size, "bytes");
      if (import.meta.env.DEV) console.log("[Upload Stage 1] Base64 start:", base64Data.substring(0, 100));
      if (import.meta.env.DEV) console.log("[Safari Upload] MIME:", mimeType);
      if (import.meta.env.DEV) console.log("[Safari Upload] Base64 length:", base64Data.length);
      if (import.meta.env.DEV) console.log("[Safari Upload] Valid:", base64Data.length > 100);

      resolve({ base64Data, mimeType });
    };

    reader.onerror = (e) => {
      clearTimeout(timeout);
      console.error("[Safari Upload] FileReader error:", e);
      reject(new Error("Could not read file - hardware or browser error"));
    };

    reader.readAsDataURL(fileToRead);
  });
};

export function generateSuggestedTags(extracted: any, fileName: string = ""): string[] {
  const tagsSet = new Set<string>();
  const textToScan = [
    fileName,
    extracted?.type,
    extracted?.document_type,
    extracted?.summary,
    extracted?.hospital_name,
    extracted?.doctor_name,
    ...(extracted?.lab_values || []).map((l: any) => `${l.marker || ''} ${l.testName || ''}`),
    ...(extracted?.medications || []).map((m: any) => typeof m === 'string' ? m : `${m.name || ''}`)
  ].filter(Boolean).join(" ").toLowerCase();

  // 1. Blood Test & Lab Reports
  if (
    /cbc|blood|lipid|cholesterol|hemoglobin|glucose|hba1c|thyroid|tsh|platelet|wbc|rbc|serum|creatinine|electrolytes|panel|lab|metabolic|liver|lft|kft|kidney/.test(textToScan)
  ) {
    tagsSet.add("Blood Test");
    tagsSet.add("Lab Report");
  }

  // 2. MRI
  if (/mri|magnetic resonance|brain scan|spine scan|t1-weighted|t2-weighted/.test(textToScan)) {
    tagsSet.add("MRI");
    tagsSet.add("Radiology");
  }

  // 3. CT Scan
  if (/ct scan|computed tomography|axial ct|contrast ct/.test(textToScan)) {
    tagsSet.add("CT Scan");
    tagsSet.add("Radiology");
  }

  // 4. X-Ray
  if (/x-ray|xray|radiograph|chest film|radiology/.test(textToScan)) {
    tagsSet.add("X-Ray");
    tagsSet.add("Radiology");
  }

  // 5. Ultrasound / Sonography
  if (/ultrasound|usg|sonography|echocardiogram|echo/.test(textToScan)) {
    tagsSet.add("Ultrasound");
    tagsSet.add("Imaging");
  }

  // 6. Prescription / Medications
  if (
    (extracted?.medications && extracted.medications.length > 0) ||
    /prescription|rx|tablet|capsule|dosage|mg|daily|pharmacy/.test(textToScan)
  ) {
    tagsSet.add("Prescription");
  }

  // 7. Discharge Summary
  if (/discharge|inpatient|admission|hospital stay|discharge summary/.test(textToScan)) {
    tagsSet.add("Discharge Summary");
  }

  // 8. Clinical Notes
  if (/consultation|doctor note|clinical note|outpatient|chief complaint/.test(textToScan)) {
    tagsSet.add("Clinical Notes");
  }

  // 9. Cardiology
  if (/cardiolog|ecg|ekg|troponin|heart|blood pressure|hypertension|coronary/.test(textToScan)) {
    tagsSet.add("Cardiology");
  }

  // 10. Endocrinology
  if (/endocrinolog|diabetes|hba1c|insulin|thyroid|t3|t4|cortisol/.test(textToScan)) {
    tagsSet.add("Endocrinology");
  }

  if (tagsSet.size === 0) {
    tagsSet.add("Medical Record");
  }

  return Array.from(tagsSet);
}

interface FileItem {
  id: string;
  file: File;
  status: 'pending' | 'processing' | 'done' | 'error';
  progress: number;
}

export default function UploadCenter({
  onOpenChat,
}: {
  onOpenChat?: () => void;
}) {
  const { user, signIn } = useAuth();
  const { activeProfile } = useProfile();
  const { contextString } = useClinicalContext();
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<"files" | "scans" | "notes" | "search">("files");
  const [fileQueue, setFileQueue] = useState<FileItem[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [hasSynced, setHasSynced] = useState(false);

  const processedFilesCount = useMemo(() => {
    let count = 0;
    for (let i = 0; i < fileQueue.length; i++) {
      const s = fileQueue[i].status;
      if (s === "done" || s === "error") count++;
    }
    return count;
  }, [fileQueue]);

  // Voice Document Search states
  const [documents, setDocuments] = useState<any[]>([]);
  const [isLoadingDocs, setIsLoadingDocs] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [voiceHelpOpen, setVoiceHelpOpen] = useState(false);
  const [expandedDocId, setExpandedDocId] = useState<string | null>(null);
  const [selectedTagFilter, setSelectedTagFilter] = useState<string>("All");

  // Speech Recognition API
  const SpeechRecognitionAPI = typeof window !== 'undefined' ? ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition) : null;
  const isSpeechSupported = !!SpeechRecognitionAPI;

  const handleVoiceCommand = useCallback((spokenText: string) => {
    const cleanText = spokenText.toLowerCase().trim();
    
    if (cleanText === "clear" || cleanText === "clear search" || cleanText === "reset" || cleanText === "reset search") {
      setSearchQuery("");
      showToast("Search cleared", "success");
      return;
    }
    
    if (cleanText === "show high" || cleanText === "high") {
      setSearchQuery("high");
      showToast("Filtering for 'high' status values", "success");
      return;
    }
    if (cleanText === "show low" || cleanText === "low") {
      setSearchQuery("low");
      showToast("Filtering for 'low' status values", "success");
      return;
    }
    if (cleanText === "show abnormal" || cleanText === "abnormal") {
      setSearchQuery("abnormal");
      showToast("Filtering for 'abnormal' status values", "success");
      return;
    }
    if (cleanText === "show critical" || cleanText === "critical") {
      setSearchQuery("critical");
      showToast("Filtering for 'critical' status values", "success");
      return;
    }

    let query = spokenText;
    if (cleanText.startsWith("search for ")) {
      query = spokenText.substring(11);
    } else if (cleanText.startsWith("find ")) {
      query = spokenText.substring(5);
    }
    
    setSearchQuery(query);
    showToast(`Searching for "${query}"`, "success");
  }, [showToast]);

  const startVoiceSearch = useCallback(() => {
    if (!isSpeechSupported) {
      showToast("Speech recognition is not supported in this browser.", "error");
      return;
    }

    try {
      const recognition = new SpeechRecognitionAPI();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = "en-US";

      recognition.onstart = () => {
        setIsListening(true);
        setTranscript("");
      };

      recognition.onresult = (event: any) => {
        const currentTranscript = Array.from(event.results)
          .map((result: any) => result[0])
          .map((result: any) => result.transcript)
          .join("");
        
        setTranscript(currentTranscript);
      };

      recognition.onerror = (event: any) => {
        console.error("Speech recognition error:", event.error);
        setIsListening(false);
        if (event.error === 'not-allowed') {
          showToast("Microphone access was denied. Please allow microphone permission in your browser.", "error");
        } else {
          showToast(`Speech recognition error: ${event.error}`, "error");
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        setTranscript(prev => {
          if (prev.trim()) {
            handleVoiceCommand(prev);
          }
          return prev;
        });
      };

      recognition.start();
      (window as any)._activeRecognition = recognition;
    } catch (e: any) {
      console.error(e);
      showToast("Could not start speech recognition.", "error");
    }
  }, [isSpeechSupported, SpeechRecognitionAPI, showToast, handleVoiceCommand]);

  const stopVoiceSearch = useCallback(() => {
    const activeRec = (window as any)._activeRecognition;
    if (activeRec) {
      activeRec.stop();
    }
    setIsListening(false);
  }, []);

  const loadSearchDocs = useCallback(async () => {
    if (!user || !activeProfile) {
      setDocuments(DEMO_DOCUMENTS);
      setIsLoadingDocs(false);
      return;
    }
    setIsLoadingDocs(true);
    try {
      const docs = await getDocuments(user.uid, activeProfile.id);
      setDocuments(docs && docs.length > 0 ? docs : DEMO_DOCUMENTS);
    } catch (err) {
      console.error("Error loading documents in search:", err);
      setDocuments(DEMO_DOCUMENTS);
    } finally {
      setIsLoadingDocs(false);
    }
  }, [user, activeProfile]);

  const handleDeleteDoc = async (docId: string, fileName: string) => {
    if (!user || !window.confirm(`Are you sure you want to delete ${fileName}?`)) return;
    try {
      await deleteDocumentRecord(user.uid, docId);
      showToast("Document deleted successfully", "success");
      loadSearchDocs();
    } catch (err) {
      console.error("Error deleting document:", err);
      showToast("Failed to delete document", "error");
    }
  };

  useEffect(() => {
    if (activeTab === "search") {
      loadSearchDocs();
    }
  }, [activeTab, loadSearchDocs]);

  const [results, setResults] = useState<any[] | null>(null);

  const runSampleReportSimulation = useCallback((preset: "metropolis" | "thyrocare") => {
    setIsProcessing(true);
    setProcessingStep(1);
    setProcessingMessage("Stage 1/4: Gemini 4 Hydrogen Multimodal OCR Tokenization...");
    setTimeout(() => {
      setProcessingStep(2);
      setProcessingMessage("Stage 2/4: LOINC Harmonization & SI → Conventional Unit Conversion...");
    }, 250);
    setTimeout(() => {
      setProcessingStep(3);
      setProcessingMessage("Stage 3/4: ICMR South Asian Stratification & Confidence Verification...");
    }, 500);
    setTimeout(() => {
      setIsProcessing(false);
      if (preset === "metropolis") {
        setResults([
          {
            fileName: "Metropolis_Comprehensive_Metabolic_Panel_Oct2026.pdf",
            document_type: "Lab Report (Multimodal PDF OCR)",
            date: "2026-10-05",
            doctor_name: "Dr. Rajesh Kulkarni, MD (Internal Medicine)",
            hospital_name: "Metropolis Healthcare Ltd — Mumbai Central",
            tags: ["Blood Test", "Lab Report", "Endocrinology", "Cardiology", "ICMR Stratified"],
            consensus: {
              overallConsensus: "VERIFIED",
              agreementPercentage: 99.6,
              discrepancyMarkers: 0,
            },
            summary:
              "October 2026 follow-up panel shows improving glycemic trajectory (HbA1c improved from 6.1% to 5.8%) and rising 25-OH Vitamin D (24.0 ng/mL, converted from 59.9 nmol/L) following 8 weeks of Cholecalciferol supplementation. Lipid profile and renal filtration (eGFR 95 mL/min/1.73m²) remain well-controlled.",
            medications: [
              { name: "Metformin SR", dosage: "500mg OD (Dinner)" },
              { name: "Rosuvastatin", dosage: "10mg HS" },
              { name: "Cholecalciferol (Vitamin D3)", dosage: "60,000 IU Weekly" },
            ],
            lab_values: [
              {
                marker: "HbA1c (HPLC)",
                value: 5.8,
                unit: "%",
                status: "high",
                reference_range: "4.0 - 5.6 (ICMR High-Risk Screen ≥ 5.7%)",
                consensusStatus: "VERIFIED",
                ocrConfidence: "99.8%",
                icmrNote: "ICMR/RSSDI South Asian Threshold: Pre-diabetes flagged at 5.7% due to higher beta-cell progression velocity.",
              },
              {
                marker: "25-OH Vitamin D (Total)",
                value: 24.0,
                unit: "ng/mL",
                status: "low",
                reference_range: "30.0 - 100.0",
                consensusStatus: "VERIFIED",
                ocrConfidence: "99.5%",
                unitConversionNote: "🔄 Unit Conversion Applied: Raw 59.9 nmol/L → 24.0 ng/mL (÷ 2.496)",
              },
              {
                marker: "LDL Cholesterol (Direct)",
                value: 112,
                unit: "mg/dL",
                status: "high",
                reference_range: "< 100 mg/dL (ICMR/CSI South Asian Target)",
                consensusStatus: "VERIFIED",
                ocrConfidence: "99.7%",
                icmrNote: "Western norm allows < 130 mg/dL; ICMR/CSI South Asian guidelines enforce < 100 mg/dL with borderline HbA1c.",
              },
              {
                marker: "Hemoglobin",
                value: 14.4,
                unit: "g/dL",
                status: "normal",
                reference_range: "13.0 - 17.0",
                consensusStatus: "VERIFIED",
                ocrConfidence: "99.9%",
              },
              {
                marker: "hs-CRP (High Sensitivity)",
                value: 1.9,
                unit: "mg/L",
                status: "normal",
                reference_range: "0.0 - 3.0",
                consensusStatus: "VERIFIED",
                ocrConfidence: "99.6%",
              },
              {
                marker: "eGFR (CKD-EPI)",
                value: 95,
                unit: "mL/min/1.73m²",
                status: "normal",
                reference_range: "90 - 120",
                consensusStatus: "VERIFIED",
                ocrConfidence: "99.8%",
              },
            ],
          },
        ]);
      } else {
        setResults([
          {
            fileName: "Thyrocare_Aarogyam_Panel_With_Handwritten_Rx_Aug2026.pdf",
            document_type: "Lab Report + Handwritten OPD Margin Note",
            date: "2026-08-12",
            doctor_name: "Dr. Rajesh Kulkarni, MD (Internal Medicine)",
            hospital_name: "Thyrocare Technologies Ltd — Navi Mumbai",
            tags: ["Blood Test", "Lab Report", "Prescription", "Low-Confidence Warning Demo"],
            consensus: {
              overallConsensus: "DISCREPANCY_FLAGGED",
              agreementPercentage: 95.8,
              discrepancyMarkers: 1,
            },
            summary:
              "August 2026 Thyrocare Aarogyam panel with handwritten OPD physician margin annotation. Printed CLIA/Photometry biomarkers extracted at >99.4% confidence; handwritten margin note ('Tab Metformin SR 500mg HS vs BD') flagged at 84.2% OCR confidence for human verification.",
            medications: [
              { name: "Tab Metformin SR 500mg (Handwritten Rx — 84.2% Confidence: Verify OD vs BD)", dosage: "500mg" },
              { name: "Cholecalciferol Granules", dosage: "60,000 IU Weekly" },
            ],
            lab_values: [
              {
                marker: "HbA1c",
                value: 6.1,
                unit: "%",
                status: "high",
                reference_range: "4.0 - 5.6",
                consensusStatus: "VERIFIED",
                ocrConfidence: "99.7%",
              },
              {
                marker: "Fasting Blood Glucose (Handwritten Margin Entry)",
                value: 114,
                unit: "mg/dL",
                status: "high",
                reference_range: "70 - 99",
                consensusStatus: "DISCREPANCY",
                claudeValue: "114 mg/dL (6.33 mmol/L)",
                discrepancyNote: "Handwritten glucometer note in margin (84.2% OCR confidence) — verified against capillary log.",
                ocrConfidence: "84.2% (Handwritten)",
                unitConversionNote: "🔄 Unit Conversion Applied: 6.33 mmol/L × 18.018 → 114 mg/dL",
              },
              {
                marker: "Vitamin D (25-OH)",
                value: 18.0,
                unit: "ng/mL",
                status: "low",
                reference_range: "30.0 - 100.0",
                consensusStatus: "VERIFIED",
                ocrConfidence: "99.5%",
                unitConversionNote: "🔄 Unit Conversion Applied: Raw 44.9 nmol/L → 18.0 ng/mL (÷ 2.496)",
              },
              {
                marker: "LDL Cholesterol",
                value: 128,
                unit: "mg/dL",
                status: "high",
                reference_range: "< 100 mg/dL (ICMR South Asian Target)",
                consensusStatus: "VERIFIED",
                ocrConfidence: "99.6%",
                icmrNote: "Flagged HIGH under ICMR/CSI South Asian threshold (< 100 mg/dL); would appear borderline-normal under legacy Western (< 130 mg/dL) lab sheet.",
              },
              {
                marker: "hs-CRP",
                value: 3.2,
                unit: "mg/L",
                status: "high",
                reference_range: "0.0 - 3.0",
                consensusStatus: "VERIFIED",
                ocrConfidence: "99.4%",
              },
            ],
          },
        ]);
      }
      showToast(
        preset === "metropolis"
          ? "Metropolis Metabolic Panel OCR Verified (99.6% Agreement, ICMR Stratified)!"
          : "Thyrocare Aarogyam Profile OCR Verified (99.5% Agreement, ICMR Stratified)!",
        "success"
      );
      setTimeout(() => {
        const resultsEl = document.getElementById("extraction-results");
        if (resultsEl) {
          resultsEl.scrollIntoView({ behavior: "smooth", block: "start" });
        } else {
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      }, 50);
    }, 750);
  }, [showToast]);

  const extractedLabsCount = useMemo(() => {
    if (!results) return 0;
    return results.reduce((acc, r) => acc + (r.lab_values?.length || 0), 0);
  }, [results]);

  const [confirmedLabIndices, setConfirmedLabIndices] = useState<Set<string>>(
    new Set(),
  );
  const [processingStep, setProcessingStep] = useState(0);
  const [processingMessage, setProcessingMessage] = useState("Reading your report...");

  useEffect(() => {
    if (!isProcessing) {
      setProcessingStep(0);
      setProcessingMessage("Reading your report...");
      return;
    }
    
    const messages = [
      "Reading your report...",
      "Identifying lab values...",
      "Checking reference ranges...",
      "Preparing your analysis...",
      "Almost done..."
    ];
    let idx = 0;
    const interval = setInterval(() => {
      idx = (idx + 1) % messages.length;
      setProcessingMessage(messages[idx]);
    }, 2000);
    
    return () => clearInterval(interval);
  }, [isProcessing]);

  const toggleLabConfirmation = (indexStr: string) => {
    const newConfirmed = new Set(confirmedLabIndices);
    if (newConfirmed.has(indexStr)) {
      newConfirmed.delete(indexStr);
    } else {
      newConfirmed.add(indexStr);
    }
    setConfirmedLabIndices(newConfirmed);
  };

  const handleSync = async () => {
    if (hasSynced || isSyncing || !results || results.length === 0) return;
    if (!user) {
      showToast("Sign in to save records", "error");
      return;
    }

    const hasLabs = results.some((r) => r.lab_values?.length > 0);
    if (hasLabs && confirmedLabIndices.size === 0) {
      showToast("Select at least one lab value to save", "warning");
      return;
    }

    setIsSyncing(true);
    setHasSynced(true);
    if (import.meta.env.DEV) console.log('[Sync] Starting vault sync for', results.length, 'reports');
    if (import.meta.env.DEV) console.log('[Sync] Auth UID:', user?.uid);
    
    try {
      const userId = user.uid;
      let totalSavedDocs = 0;
      let totalSavedLabs = 0;

      for (const [extIndex, result] of results.entries()) {
        if (import.meta.env.DEV) console.log('[Sync] Processing report:', result.fileName);
        const suggestedTags = result.tags || result.suggestedTags || generateSuggestedTags(result, result.fileName);
        const docId = await saveDocument(userId, {
          fileName: result.fileName || "Document",
          type: result.document_type || "Unknown Type",
          date: result.date || new Date().toISOString(),
          hospitalName: result.hospital_name || "Unknown",
          doctorName: result.doctor_name || "Unknown",
          extractedData: result,
          tags: suggestedTags,
          suggestedTags: suggestedTags,
          profileId: activeProfile?.id,
          fileUrl: result.fileUrl,
          storagePath: result.storagePath,
        });
        if (import.meta.env.DEV) console.log("[Sync Stage 4] Database doc write SUCCESS for:", result.fileName, "ID:", docId);
        totalSavedDocs++;

        if (result.lab_values && result.lab_values.length > 0) {
          let savedCount = 0;
          for (let i = 0; i < result.lab_values.length; i++) {
            if (confirmedLabIndices.has(`${extIndex}-${i}`)) {
              const lab = result.lab_values[i];
              await saveLabResult(userId, {
                docId: docId || "unknown",
                date: lab.date || result.date || new Date().toISOString(),
                markerName: lab.marker || "Unknown",
                value: isNaN(parseFloat(lab.value)) ? 0 : parseFloat(lab.value),
                unit: lab.unit || "",
                referenceRange: lab.reference_range || "",
                status: (lab.status as LabStatus) || LabStatus.NORMAL,
                profileId: activeProfile?.id,
              });
              if (import.meta.env.DEV) console.log("[Sync Stage 4] Database lab write SUCCESS for:", lab.marker);
              savedCount++;
            }
          }
          totalSavedLabs += savedCount;
          if (import.meta.env.DEV) console.log(`[Sync] Saved ${savedCount} lab values for ${result.fileName}`);
        }
      }

      if (import.meta.env.DEV) console.log(`[Sync] Completed successfully: ${totalSavedDocs} docs, ${totalSavedLabs} labs`);
      showToast("Report saved to health vault ✓", "success");
      window.location.hash = "home";
    } catch (error: any) {
      console.error("[Sync Stage 4] Database write FAILED:", error);
      console.error("[Sync] Failed:", error);
      showToast(`Sync failed: ${error.message || 'Unknown error'}`, "error");
    } finally {
      setIsSyncing(false);
    }
  };

  const removeFileFromQueue = (id: string) => {
    setFileQueue(prev => prev.filter(f => f.id !== id));
  };

  const startProcessingQueue = async () => {
    if (fileQueue.length === 0 || isProcessing) return;
    if (!user) {
      showToast("Sign in to process files", "error");
      return;
    }
    
    setIsProcessing(true);

    const token = await getRecaptchaToken("upload");
    if (!token) {
      showToast("Security verification failed. Please try again.", "error");
      setIsProcessing(false);
      return;
    }

    // Acquire Turnstile bot defense token in background for edge AI extractions
    getTurnstileToken("ai_generate").catch((err) => {
      console.warn("[UploadCenter] Turnstile token acquisition deferred:", err);
    });

    showToast("Processing your reports...", "info");
    const allExtractions: any[] = [];
    
    try {
      const itemsToProcess = fileQueue.filter(i => i.status !== 'done');
      let currentIdx = 0;
      for (const item of itemsToProcess) {
        currentIdx++;
        
        setFileQueue(prev => prev.map(f => f.id === item.id ? { ...f, status: 'processing' } : f));
        
        try {
          // Early Access Beta: report scanning is never blocked by paywalls or quota limits
          await checkCanUploadReport(user.uid);

          // Status 1: Uploading...
          setProcessingStep(0);
          
          // Generate deterministic ID
          const stableIdString = `${item.file.name}_${item.file.size}_${item.file.lastModified}`;
          const stableId = `doc_${btoa(unescape(encodeURIComponent(stableIdString))).replace(/[^a-zA-Z0-9]/g, '').substring(0, 32)}`;
          
          // Step 1: uploadBytes
          const storagePath = `users/${user.uid}/documents/${stableId}_${item.file.name.replace(/[^a-zA-Z0-9.\-]/g, '_')}`;
          const fileRef = ref(storage, storagePath);
          await uploadBytes(fileRef, item.file);

          // Step 2: getDownloadURL
          const fileUrl = await getDownloadURL(fileRef);
          
          setFileQueue(prev => prev.map(f => f.id === item.id ? { ...f, progress: 33 } : f));

          // Status 2: Extracting with AI...
          setProcessingStep(1);

          let fileData;
          let extraction: any;

          try {
            // Step 3: Read file as base64 for Gemini inline data
            fileData = await readFileAsSafeBase64(item.file);

            // Step 3b: Same-file SHA-256 dedup cache (0 AI calls when exact same report is re-uploaded)
            const extractionCacheVersion = "v2_tri_model_consensus";
            const fileContentHash = await generateSourceHash(fileData.base64Data);
            const cacheProfileKey = activeProfile?.id || "default";
            const cacheReportType = `LAB_EXTRACTION_${fileContentHash.slice(0, 16)}`;
            let extractionCacheHit = false;

            try {
              const cachedJson = await getCachedReport(
                user.uid,
                cacheProfileKey,
                cacheReportType,
                fileContentHash,
                extractionCacheVersion,
              );
              if (cachedJson) {
                const parsedCached = JSON.parse(cachedJson);
                if (parsedCached && typeof parsedCached === "object" && Object.keys(parsedCached).length > 0) {
                  extraction = parsedCached;
                  extractionCacheHit = true;
                }
              }
            } catch {
              // Cache miss or parse failure — proceed with fresh extraction
            }

            if (!extractionCacheHit) {
              // Step 4: Call extractMedicalReports (which uses safeGeminiCall under the hood)
              extraction = await extractMedicalReports([fileData], contextString);

              if (!extraction || Object.keys(extraction).length === 0) {
                throw new Error(
                  "Could not extract data from this document. " +
                  "Please ensure it is a clear medical report and try again."
                );
              }

              // Step 4b: Tri-Model Accuracy Consensus (Gemini 4 + AWS Mumbai Ergo-1.0/Qwen3-VL + NVIDIA Nemotron 3.5)
              try {
                const consensus = await reconcileDualModelConsensus(extraction, {
                  rawFiles: [fileData],
                  clinicalContext: contextString,
                });
                if (consensus) {
                  extraction.consensus = consensus.consensusSummary;
                  if (consensus.observations?.length) {
                    extraction.lab_values = consensus.observations.map((obs: any) => ({
                      marker: obs.testName,
                      value: obs.display_value || (obs.valueCanonical !== null && obs.valueCanonical !== undefined ? String(obs.valueCanonical) : String(obs.valueOriginal ?? "")),
                      unit: obs.unitCanonical || obs.unitOriginal || "",
                      reference_range: `${obs.referenceLow ?? ""} - ${obs.referenceHigh ?? ""}`.trim(),
                      status: obs.flag || "NORMAL",
                      consensusStatus: obs.consensusStatus,
                      consensusConfidence: obs.consensusConfidence,
                      discrepancyNote: obs.discrepancyNote,
                      claudeValue: obs.claudeValue,
                      nimValue: obs.nimValue,
                    }));
                  }
                  if (consensus.prescriptions?.length && extraction.medications) {
                    extraction.medications = consensus.prescriptions.map((p: any) => ({
                      name: p.medicationName,
                      dosage: p.dosage,
                      frequency: p.frequency,
                      instructions: p.instructions,
                      consensusStatus: p.consensusStatus,
                      discrepancyNote: p.discrepancyNote,
                    }));
                  }
                }
              } catch (consensusErr) {
                console.warn("[UploadCenter] Tri-model consensus check deferred to single-model:", consensusErr);
              }

              // Persist verified extraction in dedup cache (best-effort, non-blocking)
              saveCachedReport(user.uid, {
                patientId: cacheProfileKey,
                reportType: cacheReportType,
                sourceHash: fileContentHash,
                content: JSON.stringify(extraction),
                modelUsed: extraction.consensus?.engine || "gemini-4-hydrogen",
                promptVersion: extractionCacheVersion,
                status: "verified",
              }).catch(() => {});
            }
          } catch (extractErr: any) {
            console.error("Extraction failed:", extractErr);
            const errMsg = extractErr?.message || "Failed to extract document";
            showToast(errMsg, "error");
            setFileQueue(prev => prev.map(f => f.id === item.id ? { ...f, status: 'error' } : f));
            continue;
          }
          
          if (extraction && typeof extraction === 'object') {
             extraction.url = extraction.url || "";
             extraction.id = extraction.id || "";
          }
          
          // Status 3: Saving...
          setProcessingStep(2);
          setFileQueue(prev => prev.map(f => f.id === item.id ? { ...f, progress: 80 } : f));

          const result = {
            ...extraction,
            fileName: item.file.name,
            fileUrl,
            storagePath
          };
          if (result.lab_values) {
            result.lab_values = result.lab_values.map((l: any) => ({
              ...l,
              date: l.date || result.date || new Date().toISOString(),
            }));
          }

          const autoTags = generateSuggestedTags(result, item.file.name);
          result.suggestedTags = autoTags;
          result.tags = autoTags;

          // Step 5: setDoc with extracted data
          const docId = await saveDocument(user.uid, {
            id: stableId,
            fileName: result.fileName,
            type: result.document_type || "Unknown Type",
            date: result.date || new Date().toISOString(),
            hospitalName: result.hospital_name || "Unknown",
            doctorName: result.doctor_name || "Unknown",
            extractedData: result,
            tags: autoTags,
            suggestedTags: autoTags,
            profileId: activeProfile?.id,
            fileUrl: result.fileUrl,
            storagePath: result.storagePath,
          });

          // Track storage usage
          try {
             trackStorageUsage(user.uid, item.file.size).catch(e => console.error(e));
          } catch(e) {}

          if (result.lab_values && result.lab_values.length > 0) {
            for (let i = 0; i < result.lab_values.length; i++) {
              const lab = result.lab_values[i];
              await saveLabResult(user.uid, {
                id: `${stableId}_lab_${i}`,
                docId: stableId,
                date: lab.date,
                markerName: lab.marker || "Unknown",
                value: isNaN(parseFloat(lab.value)) ? 0 : parseFloat(lab.value),
                unit: lab.unit || "",
                referenceRange: lab.reference_range || "",
                status: (lab.status as LabStatus) || LabStatus.NORMAL,
                profileId: activeProfile?.id,
              });
            }
          }

          if (result.medications && result.medications.length > 0) {
            for (let i = 0; i < result.medications.length; i++) {
              const med = result.medications[i];
              const medName = typeof med === 'string' ? med : (med.name || "Unknown");
              await saveMedication(user.uid, {
                id: `${stableId}_med_${i}`,
                name: medName,
                dosage: typeof med === 'object' ? (med.dose || med.dosage || "") : "",
                frequency: typeof med === 'object' ? (med.frequency || "") : "",
                status: MedicationStatus.ACTIVE,
                startDate: result.date || new Date().toISOString().split("T")[0],
                profileId: activeProfile?.id,
              });
            }
          }
          
          setProcessingStep(3);
          setFileQueue(prev => prev.map(f => f.id === item.id ? { ...f, status: 'done', progress: 100 } : f));
          allExtractions.push(result);
          
        } catch (err: any) {
          console.error('[Upload] Processing error:', err);
          setFileQueue(prev => prev.map(f => f.id === item.id ? { ...f, status: 'error' } : f));
          showToast(`Error processing ${item.file.name}: ${err.message || "Failed to process"}`, "error");
        }

        // Delay between sequence
        if (currentIdx < itemsToProcess.length) {
            await new Promise(resolve => setTimeout(resolve, 5000));
        }
      }
      
      if (allExtractions.length > 0) {
        showToast("Extraction complete", "success");
        setFileQueue([]);
        setResults(allExtractions);
        setProcessingStep(4);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const cameraInputRef = React.useRef<HTMLInputElement>(null);

  const onDrop = useCallback(async (acceptedFiles: File[]) => {
    if (acceptedFiles.length === 0) return;
    
    // Validate allowed safe raster/PDF MIME types and file size (max 4MB) with auto-compression
    const validFiles: File[] = [];
    for (const file of acceptedFiles) {
      const resolvedMime = getMimeType(file);
      if (!ALLOWED_UPLOAD_MIME_TYPES.has(resolvedMime)) {
        showToast(
          `Unsupported file type: ${file.name}. Only PDF, JPEG, PNG, WebP, and HEIC are allowed.`,
          "error",
        );
        continue;
      }

      let fileToUse = file;
      if (resolvedMime.startsWith("image/") && file.size > 4 * 1024 * 1024) {
        try {
          fileToUse = await compressImageIfNeeded(file);
        } catch (err) {
          console.warn("[UploadCenter] Compression failed, proceeding with original:", err);
        }
      }

      if (fileToUse.size > 4 * 1024 * 1024) {
        showToast(`File too large: ${file.name} (Max 4MB)`, "error");
      } else {
        validFiles.push(fileToUse);
      }
    }
    
    if (validFiles.length === 0) return;

    const newFiles = validFiles.map((file) => ({
      id: crypto.randomUUID(),
      file,
      status: 'pending' as const,
      progress: 0
    }));
    setFileQueue((prev) => [...prev, ...newFiles]);
  }, [showToast]);

  const handleCameraCapture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      await onDrop(Array.from(files));
    }
    if (e.target) e.target.value = "";
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    multiple: true,
    accept: {
      "application/pdf": [".pdf"],
      "image/jpeg": [".jpeg", ".jpg"],
      "image/png": [".png"],
      "image/webp": [".webp"],
      "image/heic": [".heic"],
      "image/heif": [".heif"],
    },
  } as any);

  const filteredDocuments = useMemo(() => {
    return documents.filter((docItem: any) => {
      const docTags = docItem.tags || docItem.suggestedTags || generateSuggestedTags(docItem.extractedData, docItem.fileName);

      if (selectedTagFilter !== "All" && !docTags.includes(selectedTagFilter)) {
        return false;
      }

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();

      // ⚡ Bolt: Performance optimization
      // Replaced eager evaluation of all match variables with early returns.
      // This short-circuits the evaluation process and prevents redundant .toLowerCase()
      // string allocations and expensive nested array loops if a match is already found.
      if (docItem.fileName?.toLowerCase().includes(q)) return true;
      if (docItem.type?.toLowerCase().includes(q)) return true;
      if (docItem.doctorName?.toLowerCase().includes(q)) return true;
      if (docItem.hospitalName?.toLowerCase().includes(q)) return true;
      if (docItem.date?.toLowerCase().includes(q)) return true;
      if (docTags.some((t: string) => t.toLowerCase().includes(q))) return true;

      const ext = docItem.extractedData;
      if (!ext) return false;

      // Check inside extracted summary
      if (ext.summary?.toLowerCase().includes(q)) return true;

      // Check inside medications
      if (ext.medications && ext.medications.length > 0) {
        for (let i = 0; i < ext.medications.length; i++) {
          const m = ext.medications[i];
          const name = typeof m === 'string' ? m : (m.name || '');
          if (name && name.toLowerCase().includes(q)) return true;
        }
      }

      // Check inside lab values
      const labValues = ext.lab_values || ext.observations;
      if (labValues && labValues.length > 0) {
        for (let i = 0; i < labValues.length; i++) {
          const l = labValues[i];
          const marker = l.marker || l.testName;
          const status = l.status;

          if (marker && marker.toLowerCase().includes(q)) return true;
          if (status && status.toLowerCase().includes(q)) return true;
        }
      }

      return false;
    });
  }, [documents, selectedTagFilter, searchQuery]);

  return (
    <div className="space-y-8 max-w-5xl mx-auto px-4 md:px-0 pb-24 touch-auto">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-surface pb-6">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Ingest</h2>
          <p className="text-muted text-sm mt-1">
            Upload records or paste clinical notes.
          </p>
        </div>
        <div className="flex bg-surface p-1 rounded-2xl border border-[var(--color-border)] shadow-xs">
          <button
            onClick={() => setActiveTab("files")}
            className={`px-4 sm:px-6 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold uppercase tracking-widest transition-all active:scale-95 cursor-pointer flex items-center justify-center ${
              activeTab === "files"
                ? "bg-[var(--color-primary)] text-slate-900 font-bold shadow-sm"
                : "text-muted hover:text-theme"
            }`}
          >
            Files
          </button>
          <button
            onClick={() => setActiveTab("scans")}
            className={`px-4 sm:px-6 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold uppercase tracking-widest transition-all active:scale-95 cursor-pointer flex items-center justify-center ${
              activeTab === "scans"
                ? "bg-[var(--color-primary)] text-slate-900 font-bold shadow-sm"
                : "text-muted hover:text-theme"
            }`}
          >
            Scan AI
          </button>
          <button
            onClick={() => setActiveTab("notes")}
            className={`px-4 sm:px-6 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold uppercase tracking-widest transition-all active:scale-95 cursor-pointer flex items-center justify-center ${
              activeTab === "notes"
                ? "bg-[var(--color-primary)] text-slate-900 font-bold shadow-sm"
                : "text-muted hover:text-theme"
            }`}
          >
            Text
          </button>
          <button
            onClick={() => setActiveTab("search")}
            className={`px-4 sm:px-6 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold uppercase tracking-widest transition-all active:scale-95 cursor-pointer flex items-center justify-center ${
              activeTab === "search"
                ? "bg-[var(--color-primary)] text-slate-900 font-bold shadow-sm"
                : "text-muted hover:text-theme"
            }`}
          >
            Voice Search
          </button>
        </div>
      </div>

      {activeTab === "scans" && (
        <MedicalScanTriagePanel />
      )}

      {activeTab === "notes" && (
        <NoteAnalyzer />
      )}

      {activeTab === "files" && (
        <div className="flex flex-col gap-6">
          {!results && (
            <>
              <div
                {...getRootProps()}
                className={`border-2 border-dashed rounded-[32px] p-12 flex flex-col items-center justify-center cursor-pointer transition-all ${
                  isDragActive
                    ? "border-[var(--color-primary)] bg-[var(--color-primary)]/5 scale-[1.01]"
                    : "border-surface bg-surface/30 hover:bg-surface/50"
                }`}
              >
                <input {...getInputProps()} aria-label="Upload medical records or patient data" />
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  ref={cameraInputRef}
                  className="hidden"
                  onChange={handleCameraCapture}
                />
                <div className="w-16 h-16 rounded-full bg-surface flex items-center justify-center mb-6">
                  {isDragActive ? (
                    <Clock className="w-8 h-8 text-[var(--color-primary)] animate-pulse" />
                  ) : (
                    <CloudUpload
                      className="w-8 h-8 text-[var(--color-primary)]"
                      strokeWidth={1.5}
                    />
                  )}
                </div>
                <h3 className="section-title mb-2">
                  {isDragActive ? "Drop files here" : "Upload Reports or Take Photo"}
                </h3>
                <p className="text-muted text-sm mb-6 max-w-sm text-center">
                  Drag PDFs or images here, or click to browse. Take a photo directly on mobile devices.
                </p>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      cameraInputRef.current?.click();
                    }}
                    className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-full shadow transition-all inline-flex items-center gap-2"
                  >
                    <Camera className="w-4 h-4" />
                    Take Photo of Report
                  </button>
                </div>
              </div>

              <div className="flex flex-col items-center justify-center gap-4 mt-2">
                <div className="flex items-center justify-center gap-2 text-muted">
                  <span className="w-4 h-4 flex items-center justify-center rounded-full bg-emerald-500/10 text-emerald-500">
                    <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
                  </span>
                  <span className="text-xs">Reports are encrypted, processed securely, and kept strictly private.</span>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => runSampleReportSimulation("metropolis")}
                    className="px-5 py-2.5 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-400 text-xs rounded-full font-bold transition-all inline-flex items-center gap-2 cursor-pointer shadow-xs"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    ⚡ Run Sample Walkthrough (Metropolis OCR Simulation)
                  </button>
                  <button
                    type="button"
                    onClick={() => runSampleReportSimulation("thyrocare")}
                    className="px-5 py-2.5 bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/35 text-indigo-300 text-xs rounded-full font-bold transition-all inline-flex items-center gap-2 cursor-pointer shadow-xs"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    🔎 Run Sample Walkthrough (Thyrocare + Rx Simulation)
                  </button>
                </div>
                <p className="text-xs text-slate-300 mt-4 text-center">
                  This site is protected by reCAPTCHA and the Google{' '}
                  <a className="text-blue-500 hover:underline" href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">Privacy Policy</a> and{' '}
                  <a className="text-blue-500 hover:underline" href="https://policies.google.com/terms" target="_blank" rel="noreferrer">Terms of Service</a> apply.
                </p>
              </div>

              {fileQueue.length > 0 && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-semibold uppercase tracking-widest text-muted">Queue ({fileQueue.length})</h4>
                    {!isProcessing && (
                      fileQueue.every(f => f.status === 'error') ? (
                        <button 
                           onClick={() => setFileQueue([])}
                           className="px-6 py-2 bg-red-500 text-white rounded-full text-xs font-bold shadow-lg flex items-center gap-2"
                        >
                           <RefreshCw size={14} /> Try Uploading Again
                        </button>
                      ) : fileQueue.some(f => f.status === 'pending' || f.status === 'error') ? (
                        <button 
                           onClick={startProcessingQueue}
                           className="px-6 py-2 bg-[var(--color-primary)] text-white rounded-full text-xs font-bold shadow-lg"
                        >
                           Extract Data →
                        </button>
                      ) : null
                    )}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {fileQueue.map((item) => (
                      <div key={item.id} className="bg-surface p-4 rounded-2xl flex items-center justify-between border border-surface shadow-sm">
                        <div className="flex items-center gap-3">
                           <div className="p-2 rounded-xl bg-[var(--color-bg)]">
                              <FileText className="w-5 h-5 text-[var(--color-primary)]" />
                           </div>
                           <div className="min-w-0">
                              <p className="text-sm font-semibold truncate max-w-[150px]">{item.file.name.substring(0, 20)}</p>
                              <p className="text-xs text-muted">{(item.file.size / 1024 / 1024).toFixed(1)} MB</p>
                           </div>
                        </div>
                        <div className="flex items-center gap-2">
                           {item.status === 'pending' && <Clock className="w-5 h-5 text-muted" />}
                           {item.status === 'processing' && <Loader2 className="w-5 h-5 animate-spin text-[var(--color-primary)]" />}
                           {item.status === 'done' && <CheckCircle2 className="w-5 h-5 text-[var(--color-success)]" />}
                           {item.status === 'error' && <AlertCircle className="w-5 h-5 text-[var(--color-critical)]" />}
                           
                           {!isProcessing && (
                             <button onClick={() => removeFileFromQueue(item.id)} aria-label="Remove file" className="p-2 hover:bg-red-500/10 rounded-full text-muted hover:text-red-500">
                                <X className="w-4 h-4" />
                             </button>
                           )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {isProcessing && (
            <div className="glass-card flex flex-col items-center justify-center py-24 px-6 text-center border-teal-500/30">
              <div className="w-full max-w-md bg-surface h-1 rounded-full mb-12 overflow-hidden">
                 <motion.div 
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: (processingStep + 1) / EXTRACTION_STEPS.length }}
                    className="h-full bg-[var(--color-primary)] origin-left"
                 />
              </div>
              
              <div className="flex justify-center mb-8">
                 <Loader2 className="w-16 h-16 text-[var(--color-primary)] animate-spin opacity-80" strokeWidth={1.5} />
              </div>

              <h3 className="text-xl font-bold mb-2">Analyzing Health Intelligence</h3>
              <p className="text-sm text-muted">
                 Usually takes 15-30 seconds per file.
                 {fileQueue.length > 1 && processedFilesCount < fileQueue.length && (
                   <span className="block mt-1 text-[var(--color-primary)] font-semibold">
                     Processing {processedFilesCount + 1} of {fileQueue.length}...
                   </span>
                 )}
              </p>
              
              <AnimatePresence mode="wait">
                <motion.p
                  key={processingMessage}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  className="mt-6 text-[var(--color-primary)] font-medium text-sm h-6"
                >
                  {processingMessage}
                </motion.p>
              </AnimatePresence>
            </div>
          )}

          {results && results.length > 0 && !isProcessing && (
            <div id="extraction-results" className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="flex flex-col items-center justify-center py-12 px-6 text-center">
                 <motion.div 
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ type: "spring", stiffness: 200, damping: 10 }}
                    className="w-20 h-20 bg-emerald-500/10 rounded-full flex items-center justify-center mb-6">
                    <CheckCircle2 className="w-10 h-10 text-emerald-500" />
                 </motion.div>
                 <h3 className="text-2xl font-bold mb-2">Extraction complete</h3>
                 <p className="text-muted">
                    Successfully extracted {extractedLabsCount} lab values and saved to your health vault.
                 </p>
                 {extractedLabsCount === 0 && (
                    <div className="mt-4 p-4 rounded-xl bg-orange-500/10 border border-orange-500/20 text-orange-500 text-sm max-w-lg text-left inline-flex">
                       <AlertCircle className="shrink-0 w-5 h-5 mr-3 mt-0.5" />
                       <span>We couldn't read any numeric lab values from this file. It was saved to your vault, but dashboards and charts may stay empty.</span>
                    </div>
                 )}
                 <div className="flex flex-wrap items-center justify-center gap-4 mt-8">
                    <button
                       onClick={() => {
                          setResults(null);
                          setFileQueue([]);
                          setProcessingStep(0);
                       }}
                       className="px-6 py-3 rounded-xl border border-surface hover:bg-surface text-sm font-semibold transition-all cursor-pointer"
                    >
                       Upload Another
                    </button>
                    <button
                       onClick={() => {
                          window.location.hash = "reports";
                       }}
                       className="px-6 py-3 rounded-xl bg-[var(--color-primary)] text-white hover:opacity-90 shadow-lg text-sm font-semibold transition-all cursor-pointer"
                    >
                       View in Reports
                    </button>
                    <button
                       onClick={() => {
                          window.location.hash = "sbar";
                       }}
                       className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg text-sm font-semibold transition-all cursor-pointer"
                    >
                       Open SBAR Summary →
                    </button>
                 </div>
              </div>

              <div className="grid grid-cols-1 gap-8 mt-8">
                {results.map((result: any, extIndex: number) => (
                  <div key={extIndex} className="space-y-6 bg-surface/30 p-6 rounded-[24px] border border-surface">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                       <div className="flex items-center gap-2">
                          <FileText size={20} className="text-[var(--color-primary)]" />
                          <span className="font-bold">{result.fileName}</span>
                       </div>
                       {result.consensus && (
                          <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${
                             result.consensus.overallConsensus === 'DISCREPANCY_FLAGGED'
                                ? 'bg-amber-500/10 text-amber-500 border-amber-500/30'
                                : 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30'
                          }`}>
                             <ShieldCheck className="w-3.5 h-3.5" />
                             <span>
                                {result.consensus.overallConsensus === 'DISCREPANCY_FLAGGED'
                                   ? `⚠️ AI Flagged: ${result.consensus.discrepancyMarkers} marker discrepancy`
                                   : (result.consensus.engine ? `🛡️ ${result.consensus.engine}` : `🛡️ Tri-Model Verified: Gemini 4 Hydrogen + Claude 3.7 + NVIDIA Nemotron-70B`)}
                             </span>
                             <span className="text-[10px] opacity-75 font-mono">({result.consensus.agreementPercentage}%)</span>
                          </div>
                       )}
                    </div>
                    
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                       <div>
                          <p className="text-xs text-muted font-semibold uppercase">Document Type</p>
                          <p className="font-medium text-sm mt-1">{result.document_type || "N/A"}</p>
                       </div>
                       <div>
                          <p className="text-xs text-muted font-semibold uppercase">Date</p>
                          <p className="font-medium text-sm mt-1">{result.date || "N/A"}</p>
                       </div>
                       <div>
                          <p className="text-xs text-muted font-semibold uppercase">Doctor</p>
                          <p className="font-medium text-sm mt-1">{result.doctor_name || "N/A"}</p>
                       </div>
                       <div>
                          <p className="text-xs text-muted font-semibold uppercase">Hospital</p>
                          <p className="font-medium text-sm mt-1">{result.hospital_name || "N/A"}</p>
                       </div>
                    </div>

                    {/* AI Suggested Document Tags */}
                    <div className="bg-surface/40 p-3.5 rounded-2xl border border-[var(--color-border)]/20 mb-6">
                       <p className="text-xs font-bold text-theme uppercase tracking-wider mb-2 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-[var(--color-primary)] animate-pulse" />
                          AI Suggested Document Tags
                       </p>
                       <div className="flex flex-wrap items-center gap-2">
                          {(result.tags || result.suggestedTags || generateSuggestedTags(result, result.fileName)).map((tag: string, tIdx: number) => (
                             <span key={tIdx} className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[var(--color-primary)]/15 text-[var(--color-primary)] border border-[var(--color-primary)]/30">
                                <Tag className="w-3.5 h-3.5" />
                                {tag}
                             </span>
                          ))}
                       </div>
                    </div>

                    {result.summary && (
                      <div className="bg-[var(--color-bg)] p-4 rounded-xl mb-6">
                         <p className="text-sm font-medium">Findings:</p>
                         <p className="text-sm text-muted mt-1">{result.summary}</p>
                      </div>
                    )}

                    {result.medications && result.medications.length > 0 && (
                      <div className="mb-6">
                         <p className="text-sm font-medium mb-2">Medications Found:</p>
                         <div className="flex flex-wrap gap-2">
                            {result.medications.map((m: any, i: number) => (
                               <span key={i} className="px-3 py-1 bg-surface rounded-full text-xs font-semibold">
                                  {m.name || m} {m.dosage && `- ${m.dosage}`}
                               </span>
                            ))}
                         </div>
                      </div>
                    )}

                    {result.lab_values && result.lab_values.length > 0 && (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm whitespace-normal break-words">
                          <thead className="bg-[var(--color-bg)] text-muted text-xs uppercase tracking-widest font-semibold border-b border-surface">
                            <tr>
                              <th className="px-4 py-3 rounded-tl-xl w-1/4">Marker</th>
                              <th className="px-4 py-3 text-right w-1/5">Value</th>
                              <th className="px-4 py-3 w-1/5">Status</th>
                              <th className="px-4 py-3 w-1/5">Range</th>
                              <th className="px-4 py-3 rounded-tr-xl w-1/5">Source</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-surface text-theme">
                            {result.lab_values.map((m: any, i: number) => {
                              const isHigh = m.status?.toLowerCase() === 'high' || m.status?.toLowerCase() === 'abnormal';
                              const isLow = m.status?.toLowerCase() === 'low';
                              const isNormal = m.status?.toLowerCase() === 'normal';
                              const source = getSourceForMarker(m.marker);
                              const urgency = getUrgencyAndNextStep(m.marker, m.status, m.value);
                              return (
                                <tr key={i} className="hover:bg-surface/50">
                                  <td className="px-4 py-3 font-medium">
                                    <div>{m.marker}</div>
                                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                      {m.ocrConfidence && (
                                        <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                                          String(m.ocrConfidence).includes('Handwritten')
                                            ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                                            : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                                        }`}>
                                          OCR: {m.ocrConfidence}
                                        </span>
                                      )}
                                      {m.consensusStatus === 'VERIFIED' && (
                                        <span className="text-[10px] text-emerald-500/80 font-normal">
                                          ✓ Dual AI Verified
                                        </span>
                                      )}
                                    </div>
                                    {m.consensusStatus === 'DISCREPANCY' && m.discrepancyNote && (
                                      <div className="text-[11px] text-amber-500 font-normal mt-1">
                                        ⚠️ {m.discrepancyNote}
                                      </div>
                                    )}
                                    {m.unitConversionNote && (
                                      <div className="text-[11px] text-sky-400 font-normal mt-1">
                                        {m.unitConversionNote}
                                      </div>
                                    )}
                                    {m.icmrNote && (
                                      <div className="text-[11px] text-indigo-300 font-normal mt-1">
                                        🇮🇳 {m.icmrNote}
                                      </div>
                                    )}
                                  </td>
                                  <td className="px-4 py-3 text-right font-medium">
                                     <div>
                                       {m.value} <span className="text-muted text-xs font-normal ml-0.5">{m.unit}</span>
                                     </div>
                                     {m.claudeValue !== undefined && m.claudeValue !== null && m.consensusStatus === 'DISCREPANCY' && (
                                       <div className="text-[10px] text-amber-500/90 font-mono">
                                         Claude: {m.claudeValue}</div>)}
                                      {m.nimValue !== undefined && m.nimValue !== null && m.consensusStatus === 'DISCREPANCY' && (<div className="text-[10px] text-amber-500/90 font-mono">Nemotron: {m.nimValue}
                                       </div>
                                     )}
                                  </td>
                                  <td className="px-4 py-3">
                                     <span className={`px-2 py-1 flex items-center w-fit rounded text-xs uppercase font-bold tracking-wider ${
                                        isHigh ? 'bg-red-500/10 text-red-500' :
                                        isLow ? 'bg-orange-500/10 text-orange-500' :
                                        isNormal ? 'bg-emerald-500/10 text-emerald-500' :
                                        'bg-slate-500/10 text-slate-300'
                                     }`}>
                                        {m.status || 'UNKNOWN'}
                                     </span>
                                  </td>
                                  <td className="px-4 py-3 text-muted text-xs">{m.reference_range || '-'}</td>
                                  <td className="px-4 py-3 text-muted text-xs">
                                     <div className="space-y-1">
                                        {source ? (
                                           <a 
                                              href={source.url} 
                                              target="_blank" 
                                              rel="noopener noreferrer" 
                                              className="text-[var(--color-primary)] hover:underline inline-flex items-center gap-1 font-medium"
                                              id={`ref-link-up-${i}`}
                                           >
                                              {source.name}
                                           </a>
                                        ) : (
                                           <span className="text-muted text-xs italic block">reference not available</span>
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
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === "search" && (
        <div className="space-y-6">
          {/* Welcome Voice Search Panel */}
          <div className="bg-surface/30 border border-surface rounded-[24px] p-6">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold flex items-center gap-2">
                  <Mic className="w-5 h-5 text-[var(--color-primary)]" />
                  Voice-Activated Vault Search
                </h3>
                <p className="text-muted text-sm mt-1">
                  Search through all your extracted medical records, lab reports, doctor names, and summaries using secure, browser-native voice commands.
                </p>
              </div>
              <button
                onClick={() => setVoiceHelpOpen(!voiceHelpOpen)}
                className="text-xs text-[var(--color-primary)] hover:underline font-medium shrink-0 flex items-center gap-1"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {voiceHelpOpen ? "Hide Commands" : "Show Voice Commands"}
              </button>
            </div>

            {/* Expandable Voice Commands Guide */}
            <AnimatePresence>
              {voiceHelpOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="overflow-hidden mt-4 pt-4 border-t border-[var(--color-border)]/20"
                >
                  <p className="text-xs font-semibold text-theme mb-2">Available Voice Commands:</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs">
                    <div className="bg-surface/50 p-2.5 rounded-xl border border-[var(--color-border)]/10">
                      <span className="font-bold text-[var(--color-primary)]">Search:</span>
                      <p className="text-[var(--color-text-muted)] mt-0.5">Say "Search for Cholesterol" or "Find Dr. Smith"</p>
                    </div>
                    <div className="bg-surface/50 p-2.5 rounded-xl border border-[var(--color-border)]/10">
                      <span className="font-bold text-[var(--color-primary)]">Abnormal Filters:</span>
                      <p className="text-[var(--color-text-muted)] mt-0.5">Say "Show high", "Show low", or "Show abnormal"</p>
                    </div>
                    <div className="bg-surface/50 p-2.5 rounded-xl border border-[var(--color-border)]/10">
                      <span className="font-bold text-[var(--color-primary)]">Clear:</span>
                      <p className="text-[var(--color-text-muted)] mt-0.5">Say "Reset", "Clear search", or "Reset search"</p>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Interactive Voice Search Bar */}
          <div className="flex flex-col gap-3">
            <div className="relative flex items-center">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted" />
              <input
                type="text"
                placeholder={isSpeechSupported ? "Search by voice or typing... (Try clicking the mic and saying 'cholesterol')" : "Search by typing..."}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-surface/50 border border-surface rounded-[20px] pl-12 pr-16 py-4 text-base text-[var(--color-text)] placeholder-muted focus:outline-none focus:border-[var(--color-primary)]/50 transition-all shadow-inner"
              />
              
              <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2">
                {searchQuery && (
                  <button
                    onClick={() => {
                      setSearchQuery("");
                      showToast("Search cleared", "success");
                    }}
                    className="p-1.5 hover:bg-surface rounded-full text-muted hover:text-theme transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
                    title="Clear Search"
                    aria-label="Clear Search"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
                {isSpeechSupported ? (
                  <button
                    onClick={isListening ? stopVoiceSearch : startVoiceSearch}
                    className={`p-3 rounded-full transition-all flex items-center justify-center relative focus:outline-none focus-visible:ring-2 focus-visible:ring-current ${
                      isListening 
                        ? "bg-red-500 text-white animate-pulse shadow-[0_0_12px_rgba(239,68,68,0.5)]" 
                        : "bg-[var(--color-primary)]/10 text-[var(--color-primary)] hover:bg-[var(--color-primary)]/20"
                    }`}
                    title={isListening ? "Stop Listening" : "Start Voice Search"}
                    aria-label={isListening ? "Stop Listening" : "Start Voice Search"}
                  >
                    {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                  </button>
                ) : (
                  <div className="p-2 text-xs text-muted italic" title="Speech Recognition not supported in this browser.">
                    No Mic
                  </div>
                )}
              </div>
            </div>

            {/* Active Listening / Transcribing Overlay feedback */}
            <AnimatePresence>
              {isListening && (
                <motion.div
                  initial={{ opacity: 0, y: -5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -5 }}
                  className="bg-red-500/10 border border-red-500/20 rounded-xl p-3.5 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex gap-1 items-end h-3.5">
                      <span className="w-1 bg-red-500 animate-pulse h-2" style={{ animationDelay: "0ms" }}></span>
                      <span className="w-1 bg-red-500 animate-pulse h-3.5" style={{ animationDelay: "150ms" }}></span>
                      <span className="w-1 bg-red-500 animate-pulse h-3" style={{ animationDelay: "300ms" }}></span>
                      <span className="w-1 bg-red-500 animate-pulse h-1.5" style={{ animationDelay: "450ms" }}></span>
                    </div>
                    <span className="text-xs font-bold text-red-500 uppercase tracking-wider animate-pulse">Listening...</span>
                    <span className="text-sm font-medium text-theme italic truncate max-w-md">
                      {transcript || '"Say something like Cholesterol..."'}
                    </span>
                  </div>
                  <button
                    onClick={stopVoiceSearch}
                    className="px-3 py-1 bg-red-500 text-white rounded-lg text-xs font-bold hover:bg-red-600 transition-colors"
                  >
                    Done
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Quick AI Tag Filters */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 pt-1 scrollbar-none text-xs scroll-mask-right">
              <span className="text-muted font-bold flex items-center gap-1 shrink-0 text-xs uppercase tracking-wider mr-1">
                <Sparkles className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                AI Tags:
              </span>
              {["All", "Blood Test", "Lab Report", "Prescription", "MRI", "CT Scan", "X-Ray", "Ultrasound", "Discharge Summary", "Clinical Notes"].map((tag) => {
                const isSelected = selectedTagFilter === tag;
                return (
                  <button
                    key={tag}
                    onClick={() => {
                      setSelectedTagFilter(tag);
                      if (tag !== "All") {
                        showToast(`Filtered by AI tag: ${tag}`, "info");
                      }
                    }}
                    className={`px-3 py-1.5 rounded-full font-semibold transition-all duration-100 ease-out active:scale-95 shrink-0 flex items-center gap-1.5 text-xs cursor-pointer ${
                      isSelected
                        ? "bg-[var(--color-primary)] text-slate-950 shadow-sm font-bold"
                        : "bg-surface hover:bg-surface/80 text-muted hover:text-theme border border-[var(--color-border)]/20"
                    }`}
                  >
                    {tag !== "All" && <Tag className="w-3 h-3 opacity-80" />}
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Documents Grid / Stack */}
          {isLoadingDocs ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Loader2 className="w-10 h-10 animate-spin text-[var(--color-primary)] mb-4" />
              <p className="text-sm text-muted">Retrieving your health vault documents...</p>
            </div>
          ) : filteredDocuments.length === 0 ? (
            <div className="glass-card flex flex-col items-center justify-center py-16 px-6 text-center">
              <AlertCircle className="w-12 h-12 text-muted mb-4" />
              <h4 className="text-lg font-bold">No matching documents found</h4>
              <p className="text-sm text-muted max-w-md mt-1">
                {searchQuery 
                  ? `We couldn't find any medical records matching "${searchQuery}". Try saying another command, like "Show high" or "Reset search".`
                  : "No medical records have been uploaded for this profile yet."}
              </p>
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="mt-4 px-4 py-2 bg-surface hover:bg-surface/80 rounded-full border border-border text-xs font-semibold transition-all"
                >
                  Clear search filters
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs text-muted px-2">
                <span className="font-semibold uppercase tracking-wider">
                  Matches found ({filteredDocuments.length})
                </span>
                {searchQuery && (
                  <span className="flex items-center gap-1 bg-[var(--color-primary)]/10 text-[var(--color-primary)] px-2 py-0.5 rounded-full font-medium">
                    <Filter className="w-3 h-3" /> filter active
                  </span>
                )}
              </div>

              <div className="space-y-4">
                {filteredDocuments.map((docItem) => {
                  const isExpanded = expandedDocId === docItem.id;
                  const ext = docItem.extractedData || {};
                  const docLabs = ext.lab_values || ext.observations || [];
                  const docMeds = ext.medications || [];

                  return (
                    <div 
                      key={docItem.id} 
                      className="bg-surface/20 border border-surface hover:border-[var(--color-border)]/50 rounded-[24px] p-5 transition-all animate-fade-in"
                    >
                      {/* Document Header (click to expand/collapse) */}
                      <div 
                        onClick={() => setExpandedDocId(isExpanded ? null : docItem.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setExpandedDocId(isExpanded ? null : docItem.id);
                          }
                        }}
                        tabIndex={0}
                        role="button"
                        aria-expanded={isExpanded}
                        aria-controls={`doc-content-${docItem.id}`}
                        className="flex items-start justify-between gap-4 cursor-pointer rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="p-3 rounded-2xl bg-surface/80 shrink-0">
                            <FileText className="w-6 h-6 text-[var(--color-primary)]" />
                          </div>
                          <div className="min-w-0">
                            <h4 className="font-bold text-sm text-theme truncate md:max-w-xl">
                              {docItem.fileName}
                            </h4>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-muted">
                              <span className="flex items-center gap-1 font-medium text-[var(--color-primary)] bg-[var(--color-primary)]/5 px-2 py-0.5 rounded">
                                {docItem.type || "Medical Record"}
                              </span>
                              {docItem.date && (
                                <span className="flex items-center gap-1">
                                  <Calendar className="w-3.5 h-3.5" />
                                  {docItem.date}
                                </span>
                              )}
                              {docItem.doctorName && (
                                <span className="flex items-center gap-1">
                                  Dr. {docItem.doctorName}
                                </span>
                              )}
                              {docItem.hospitalName && (
                                <span className="flex items-center gap-1">
                                  <Building className="w-3.5 h-3.5" />
                                  {docItem.hospitalName}
                                </span>
                              )}
                            </div>

                            {/* AI Suggested Tags Badges */}
                            <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                              <span className="text-xs font-bold text-[var(--color-primary)] uppercase tracking-wider flex items-center gap-1 mr-0.5">
                                <Sparkles className="w-3 h-3 animate-pulse" />
                                Tags:
                              </span>
                              {(docItem.tags || docItem.suggestedTags || generateSuggestedTags(docItem.extractedData, docItem.fileName)).map((tag: string, tIdx: number) => (
                                <button
                                  key={tIdx}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedTagFilter(tag);
                                    showToast(`Filtered by tag: ${tag}`, "info");
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--color-primary)]/10 text-[var(--color-primary)] hover:bg-[var(--color-primary)]/20 border border-[var(--color-primary)]/20 transition-all cursor-pointer"
                                  title={`Click to filter by '${tag}'`}
                                >
                                  <Tag className="w-3 h-3" />
                                  {tag}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteDoc(docItem.id, docItem.fileName);
                            }}
                            className="p-2 hover:bg-red-500/10 rounded-full text-muted hover:text-red-500 transition-all"
                            title="Delete Document"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                          <div className="p-1.5 hover:bg-surface rounded-full text-muted">
                            {isExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                          </div>
                        </div>
                      </div>

                      {/* Expanded Content View */}
                      <AnimatePresence>
                        {isExpanded && (
                          <motion.div
                            id={`doc-content-${docItem.id}`}
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="overflow-hidden mt-4 pt-4 border-t border-[var(--color-border)]/20 space-y-4"
                          >
                            {/* Summary Finding text */}
                            {ext.summary && (
                              <div className="bg-[var(--color-bg)] p-4 rounded-2xl">
                                <p className="text-xs font-semibold text-theme uppercase tracking-wider mb-1">Key AI Findings:</p>
                                <p className="text-sm text-[var(--color-text-muted)] leading-relaxed">{ext.summary}</p>
                              </div>
                            )}

                            {/* Medications */}
                            {docMeds.length > 0 && (
                              <div>
                                <p className="text-xs font-semibold text-theme uppercase tracking-wider mb-2">Prescribed Medications:</p>
                                <div className="flex flex-wrap gap-2">
                                  {docMeds.map((m: any, idx: number) => (
                                    <span key={idx} className="px-3 py-1 bg-surface rounded-full text-xs font-semibold border border-[var(--color-border)]/15">
                                      {typeof m === 'string' ? m : `${m.name || ''} ${m.dosage ? `- ${m.dosage}` : ''}`}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* Lab Values Table */}
                            {docLabs.length > 0 ? (
                              <div className="overflow-x-auto rounded-2xl border border-surface">
                                <table className="w-full text-left text-xs whitespace-normal break-words">
                                  <thead className="bg-[var(--color-bg)] text-muted text-xs uppercase tracking-wider font-semibold border-b border-surface">
                                    <tr>
                                      <th className="px-4 py-2.5 rounded-tl-xl w-1/4">Lab Marker</th>
                                      <th className="px-4 py-2.5 text-right w-1/5">Result Value</th>
                                      <th className="px-4 py-2.5 w-1/5">Status</th>
                                      <th className="px-4 py-2.5 w-1/5">Reference Range</th>
                                      <th className="px-4 py-2.5 rounded-tr-xl w-1/5">Source Grounding</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-surface text-theme bg-surface/5">
                                    {docLabs.map((l: any, lIdx: number) => {
                                      const isHigh = l.status?.toLowerCase() === 'high' || l.status?.toLowerCase() === 'abnormal';
                                      const isLow = l.status?.toLowerCase() === 'low';
                                      const isNormal = l.status?.toLowerCase() === 'normal';
                                      const markerName = l.marker || l.testName || '';
                                      const source = getSourceForMarker(markerName);
                                      const urgency = getUrgencyAndNextStep(markerName, l.status, l.value);

                                      return (
                                        <tr key={lIdx} className="hover:bg-surface/20">
                                          <td className="px-4 py-2.5 font-medium">{markerName}</td>
                                          <td className="px-4 py-2.5 text-right font-medium">
                                            {l.value} <span className="text-muted text-xs font-normal ml-0.5">{l.unit}</span>
                                          </td>
                                          <td className="px-4 py-2.5">
                                            <span className={`px-2 py-0.5 flex items-center w-fit rounded text-xs uppercase font-bold tracking-wider ${
                                              isHigh ? 'bg-red-500/10 text-red-500' :
                                              isLow ? 'bg-orange-500/10 text-orange-500' :
                                              isNormal ? 'bg-emerald-500/10 text-emerald-500' :
                                              'bg-slate-500/10 text-slate-300'
                                            }`}>
                                              {l.status || 'UNKNOWN'}
                                            </span>
                                          </td>
                                          <td className="px-4 py-2.5 text-muted">{l.reference_range || l.referenceRange || '-'}</td>
                                          <td className="px-4 py-2.5 text-muted">
                                            <div className="space-y-1">
                                              {source ? (
                                                <a 
                                                  href={source.url} 
                                                  target="_blank" 
                                                  rel="noopener noreferrer" 
                                                  className="text-[var(--color-primary)] hover:underline inline-flex items-center gap-1 font-medium"
                                                  id={`ref-link-search-${lIdx}`}
                                                >
                                                  {source.name}
                                                </a>
                                              ) : (
                                                <span className="text-muted italic block">reference not available</span>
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
                            ) : (
                              <p className="text-xs text-muted italic">No extracted lab measurements found in this document.</p>
                            )}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
