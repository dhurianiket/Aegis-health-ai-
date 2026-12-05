import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Inbox,
  Loader2,
  ShieldCheck,
  XCircle,
  Download,
  Building2,
} from "lucide-react";
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "../../lib/firebase/config";
import { useAuth } from "../../context/AuthContext";
import { useProfile } from "../../context/ProfileContext";

export interface InboundLabBiomarkerItem {
  name: string;
  value: number;
  unit: string;
  referenceRange?: string;
  loincCode?: string;
  flag?: "low" | "normal" | "high" | "critical";
}

export interface InboundLabDeliveryRecord {
  id: string;
  deliveryId: string;
  partnerId: string;
  externalOrderId: string;
  profileId?: string;
  labName: string;
  nablAccreditationId?: string;
  reportTitle: string;
  reportDate: string;
  biomarkers: InboundLabBiomarkerItem[];
  biomarkerCount: number;
  signatureVerified: boolean;
  status: "pending_review" | "imported" | "dismissed";
}

export default function InboundLabInboxPanel() {
  const { user } = useAuth();
  const { activeProfile } = useProfile();
  const [deliveries, setDeliveries] = useState<InboundLabDeliveryRecord[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.uid) {
      setDeliveries([]);
      return;
    }

    const q = query(
      collection(db, "users", user.uid, "inboundLabReports"),
      where("status", "==", "pending_review"),
    );

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<InboundLabDeliveryRecord, "id">),
        }));
        setDeliveries(items);
      },
      () => {
        setDeliveries([]);
      },
    );

    return () => unsubscribe();
  }, [user?.uid]);

  if (!user || deliveries.length === 0) {
    return null;
  }

  const handleImport = async (item: InboundLabDeliveryRecord) => {
    setBusyId(item.id);
    setFeedback(null);
    try {
      const profileId = activeProfile?.id || item.profileId || "Myself";
      const createdDoc = await addDoc(collection(db, "users", user.uid, "documents"), {
        profileId,
        type: "Lab Report",
        fileName: `${item.labName} — ${item.reportTitle}`,
        hospitalName: item.labName,
        date: item.reportDate,
        source: "inbound_lab_webhook",
        partnerId: item.partnerId,
        externalOrderId: item.externalOrderId,
        ...(item.nablAccreditationId ? { nablAccreditationId: item.nablAccreditationId } : {}),
        extractedData: {
          observations: item.biomarkers.map((b) => ({
            marker: b.name,
            value: b.value,
            unit: b.unit,
            referenceRange: b.referenceRange || "",
            loincCode: b.loincCode || "",
            status: b.flag || "normal",
          })),
          lab_values: item.biomarkers.map((b) => ({
            marker: b.name,
            value: b.value,
            unit: b.unit,
            referenceRange: b.referenceRange || "",
            status: b.flag || "normal",
          })),
          summary: `Direct HMAC-verified NABL lab delivery from ${item.labName} (${item.biomarkers.length} biomarkers).`,
        },
        aiSummary: `Imported directly from ${item.labName} (${item.externalOrderId}).`,
        createdAt: serverTimestamp(),
      });

      // Matches strict Firestore rules: only status, importedAt (request.time), linkedDocumentId
      await updateDoc(doc(db, "users", user.uid, "inboundLabReports", item.id), {
        status: "imported",
        importedAt: serverTimestamp(),
        linkedDocumentId: createdDoc.id,
      });

      setFeedback(`Imported "${item.reportTitle}" from ${item.labName} into your lab timeline.`);
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : "Failed to import partner lab delivery.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDismiss = async (item: InboundLabDeliveryRecord) => {
    setBusyId(item.id);
    try {
      await updateDoc(doc(db, "users", user.uid, "inboundLabReports", item.id), {
        status: "dismissed",
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      data-testid="inbound-lab-inbox-panel"
      className="rounded-2xl border-2 border-emerald-500/35 bg-emerald-500/5 p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <Inbox className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
          <h3 className="text-sm font-bold text-[var(--color-text)]">
            Direct Partner Lab Deliveries ({deliveries.length} pending review)
          </h3>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
          <ShieldCheck className="w-3.5 h-3.5" /> HMAC-SHA256 Verified
        </span>
      </div>

      {feedback && (
        <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">{feedback}</p>
      )}

      <div className="space-y-2.5">
        {deliveries.map((item) => (
          <div
            key={item.id}
            className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <Building2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="text-sm font-bold text-[var(--color-text)]">
                  {item.reportTitle}
                </span>
                {item.nablAccreditationId && (
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300">
                    NABL {item.nablAccreditationId}
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--color-text-muted)]">
                {item.labName} · Order <code>{item.externalOrderId}</code> · {item.reportDate} ·{" "}
                <strong>{item.biomarkers.length}</strong> biomarkers
              </p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {item.biomarkers.slice(0, 5).map((bm, i) => (
                  <span
                    key={i}
                    className="text-[11px] px-2 py-0.5 rounded-md bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)]"
                  >
                    {bm.name}: <strong>{bm.value}</strong> {bm.unit}
                  </span>
                ))}
                {item.biomarkers.length > 5 && (
                  <span className="text-[11px] text-[var(--color-text-muted)] self-center">
                    +{item.biomarkers.length - 5} more
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={busyId === item.id}
                onClick={() => void handleImport(item)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
              >
                {busyId === item.id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                Import Report
              </button>
              <button
                type="button"
                disabled={busyId === item.id}
                onClick={() => void handleDismiss(item)}
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-[var(--color-border)] text-xs font-semibold text-[var(--color-text-muted)] hover:text-red-500"
                title="Dismiss delivery"
              >
                <XCircle className="w-3.5 h-3.5" /> Dismiss
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
