import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Users,
  UserPlus,
  Shield,
  Dna,
  ArrowRight,
  Check,
  X,
  Clock,
  Heart,
  Activity,
  AlertCircle,
  Share2,
  Loader2,
  ChevronDown,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useProfile } from "../../context/ProfileContext";
import { isMinor, calculateAge } from "../../services/privacy/dpdpPaediatricService";
import { getFamilyRelations, db } from "../../lib/firebase/firestore";
import {
  collection,
  addDoc,
  serverTimestamp,
  query,
  where,
  onSnapshot,
} from "firebase/firestore";
import {
  analyzeSharedRisks,
  GeneticRiskAnalysis,
} from "../../services/ai/geneticService";
import { UserProfile, LabResult } from "../../types/medical";

export default function FamilyHub() {
  const { user } = useAuth();
  const { profiles, activeProfile } = useProfile();

  const [relations, setRelations] = useState<any[]>([]);
  const [inviteEmail, setInviteEmail] = useState("");
  const [isInviting, setIsInviting] = useState(false);
  const [activeTab, setActiveTab] = useState<"members" | "risk">("members");

  const [risks, setRisks] = useState<GeneticRiskAnalysis[]>([]);
  const [isAnalyzingRisk, setIsAnalyzingRisk] = useState(false);
  const [copiedPulseId, setCopiedPulseId] = useState<string | null>(null);

  const handleCopyCaregiverSummary = async (profileItem: UserProfile) => {
    const label = profileItem.fullName || profileItem.name || "Family Member";
    const conditions =
      Array.isArray(profileItem.chronicConditions) && profileItem.chronicConditions.length > 0
        ? profileItem.chronicConditions.join(", ")
        : "None recorded";
    const medsCount = Array.isArray(profileItem.medications) ? profileItem.medications.length : 0;
    const labsCount = Array.isArray(profileItem.labValues) ? profileItem.labValues.length : 0;
    const summary = [
      `Aegis Health Pulse — ${label}`,
      `Tracked Conditions: ${conditions}`,
      `Recorded Medications: ${medsCount} | Recorded Lab Markers: ${labsCount}`,
      `Suggested Preventive Cadence: Re-check HbA1c & Lipids every 90 days with your doctor (RMP).`,
      `Shared privately by family caregiver via Aegis Health AI (educational summary only, not medical advice).`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(summary);
      setCopiedPulseId(profileItem.id);
      setTimeout(() => setCopiedPulseId(null), 2500);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
  };

  useEffect(() => {
    if (!user) return;

    const q = query(
      collection(db, "users", user.uid, "familyRelations"),
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const data = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
        setRelations(data);
      },
      (error) => {
        console.warn("[FamilyHub] familyRelations onSnapshot error:", error);
      }
    );

    return () => unsubscribe();
  }, [user]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !inviteEmail.trim()) return;

    setIsInviting(true);
    try {
      await addDoc(collection(db, "users", user.uid, "familyRelations"), {
        userId: user.uid,
        relatedEmail: inviteEmail.trim(),
        relationType: "dependent",
        accessLevel: "read",
        status: "pending",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setInviteEmail("");
    } catch (error) {
      console.error("Invite failed:", error);
    } finally {
      setIsInviting(false);
    }
  };

  const handleAnalyzeRisk = async () => {
    setIsAnalyzingRisk(true);
    try {
      if (!activeProfile) return;

      const profilesData = [
        { profile: activeProfile, labs: activeProfile.labValues || [] },
      ];
      const results = await analyzeSharedRisks(profilesData);
      setRisks(results);
    } catch (error) {
      console.error("Risk analysis failed:", error);
    } finally {
      setIsAnalyzingRisk(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 bg-[var(--color-surface)] p-8 rounded-[40px] border border-[var(--color-border)]">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-500/20 rounded-lg">
              <Users className="w-5 h-5 text-indigo-400" />
            </div>
            <h2 className="text-3xl font-bold text-[var(--color-text)] tracking-tight">
              Family Hub
            </h2>
          </div>
          <p className="text-[var(--color-text-muted)] text-sm font-light max-w-xl">
            Aura's Multi-User interface allows you to manage dependents, share
            records securely, and analyze collective health risks across
            generations.
          </p>
        </div>

        <div className="flex bg-[var(--color-bg)] p-1.5 rounded-2xl border border-[var(--color-border)]">
          <button
            onClick={() => setActiveTab("members")}
            className={`px-6 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest transition-all ${
              activeTab === "members"
                ? "bg-indigo-600 text-white shadow-xl shadow-indigo-500/20"
                : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
            }`}
          >
            Manage Access
          </button>
          <button
            onClick={() => setActiveTab("risk")}
            className={`px-6 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest transition-all ${
              activeTab === "risk"
                ? "bg-indigo-600 text-white shadow-xl shadow-indigo-500/20"
                : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
            }`}
          >
            Cross-Genetic Risk
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {activeTab === "members" ? (
          <>
            {/* Left Column: Invite & Stats */}
            <div className="space-y-6">
              <div className="bg-indigo-600 rounded-[32px] p-8 text-white shadow-2xl shadow-indigo-500/20">
                <Shield className="w-10 h-10 mb-4 opacity-80 text-white" />
                <h3 className="text-2xl font-bold mb-2 text-white">Invite Caretaker</h3>
                <p className="text-white/90 text-sm mb-6 leading-relaxed">
                  Securely share access to your health profile with a trusted
                  family member or physician.
                </p>
                <form onSubmit={handleInvite} className="space-y-3">
                  <div className="relative">
                    <input
                      type="email"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="Email Address"
                      aria-label="Caretaker Email Address"
                      className="w-full bg-white text-slate-900 placeholder:text-slate-500 dark:bg-slate-950/40 dark:text-white dark:placeholder:text-indigo-200 border border-white/30 rounded-xl py-3 px-4 text-sm focus:outline-none focus:ring-2 focus:ring-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isInviting || !inviteEmail}
                    className="w-full bg-slate-950 text-white dark:bg-white dark:text-indigo-900 py-3 rounded-xl font-bold text-sm hover:opacity-95 transition-all flex items-center justify-center gap-2 group disabled:opacity-60 cursor-pointer"
                  >
                    Send Secure Invite
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </button>
                </form>
              </div>

              <div className="bg-[var(--color-surface)] dark:bg-white/5 border border-[var(--color-border)] dark:border-white/10 rounded-[32px] p-8">
                <h4 className="text-xs font-black text-[var(--color-text-muted)] uppercase tracking-widest mb-6">
                  Security Invariants
                </h4>
                <div className="space-y-4">
                  {[
                    { icon: Shield, text: "End-to-End Vault Encryption" },
                    { icon: Clock, text: "Timed Access Revocation" },
                    { icon: AlertCircle, text: "Granular PII Masking" },
                  ].map((inv, i) => (
                    <div key={i} className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-[var(--color-bg)] dark:bg-white/5 border border-[var(--color-border)] dark:border-transparent flex items-center justify-center">
                        <inv.icon className="w-4 h-4 text-[var(--color-text-muted)]" />
                      </div>
                      <span className="text-xs text-[var(--color-text)] font-medium">
                        {inv.text}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Column: Connection List */}
            <div className="lg:col-span-2 space-y-6">
              {/* Family Profiles & Paediatric Dependents */}
              <div className="bg-[var(--color-surface)] dark:bg-white/5 border border-[var(--color-border)] dark:border-white/10 rounded-[32px] p-6 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <Users className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                    <h4 className="text-xs font-black text-[var(--color-text)] uppercase tracking-widest">
                      Family Profiles &amp; Dependents ({profiles.length})
                    </h4>
                  </div>
                  <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-800 dark:text-indigo-300 font-bold border border-indigo-500/30">
                    DPDP ACT 2023 AUDITED
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {profiles.map((p) => {
                    const minor = isMinor(p.dob);
                    const age = calculateAge(p.dob);
                    return (
                      <div
                        key={p.id}
                        className={`p-4 rounded-2xl border transition-all ${
                          minor
                            ? "bg-amber-500/10 dark:bg-amber-950/10 border-amber-500/30"
                            : "bg-[var(--color-bg)] dark:bg-black/20 border-[var(--color-border)] dark:border-white/5"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-sm font-bold text-[var(--color-text)] truncate">{p.fullName || p.name}</div>
                            <div className="text-xs text-[var(--color-text-muted)] mt-0.5">
                              {p.dob ? `DOB: ${p.dob}${age !== null ? ` (${age} yrs)` : ''}` : 'DOB not specified'}
                            </div>
                          </div>
                          {minor && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/30 shrink-0 flex items-center gap-1">
                              <ShieldCheck className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                              Child Profile
                            </span>
                          )}
                        </div>

                        {minor && (
                          <div className="mt-3 pt-2.5 border-t border-amber-500/20 space-y-1 text-[11px]">
                            {p.paediatricConsent?.guardianConsentGiven ? (
                              <div className="text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                                <Check className="w-3.5 h-3.5" />
                                <span>Guardian Verified: <strong>{p.paediatricConsent.guardianName}</strong> ({p.paediatricConsent.guardianRelationship})</span>
                              </div>
                            ) : (
                              <div className="text-amber-700 dark:text-amber-400 flex items-center gap-1">
                                <AlertCircle className="w-3.5 h-3.5" />
                                <span>Pending DPDP Sec 9 Guardian Verification</span>
                              </div>
                            )}
                            <div className="text-[10px] text-[var(--color-text-muted)]">
                              Zero AI Training • Zero Tracking • 72h Erasure SLA
                            </div>
                          </div>
                        )}

                        {/* Phase 5: Parents Health Pulse Caregiver Summary */}
                        <div className="mt-3 pt-2.5 border-t border-[var(--color-border)]/40 flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-[11px] text-[var(--color-text-muted)]">
                            {Array.isArray(p.chronicConditions) && p.chronicConditions.length > 0
                              ? `${p.chronicConditions.length} tracked condition(s)`
                              : "Preventive 90-day cadence"}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopyCaregiverSummary(p)}
                            data-testid={`copy-caregiver-pulse-${p.id}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-500/15 hover:bg-teal-500/25 border border-teal-500/30 text-[11px] font-bold text-teal-700 dark:text-teal-300 transition-colors cursor-pointer"
                          >
                            {copiedPulseId === p.id ? (
                              <>
                                <Check className="w-3 h-3" /> Copied for WhatsApp
                              </>
                            ) : (
                              <>
                                <Share2 className="w-3 h-3" /> Caregiver Pulse
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between px-4">
                <h4 className="text-xs font-black text-[var(--color-text-muted)] uppercase tracking-widest">
                  Active Connections
                </h4>
                <div className="px-3 py-1 bg-[var(--color-surface)] dark:bg-white/5 border border-[var(--color-border)] dark:border-white/10 rounded-full text-xs text-[var(--color-text-muted)] font-bold uppercase tracking-widest">
                  {relations.length} Active Links
                </div>
              </div>

              <div className="space-y-3">
                {relations.map((rel) => (
                  <motion.div
                    layout
                    key={rel.id}
                    className="bg-[var(--color-surface)] dark:bg-white/5 border border-[var(--color-border)] dark:border-white/5 hover:border-indigo-500/30 dark:hover:border-white/10 p-6 rounded-3xl transition-all flex flex-col md:flex-row md:items-center justify-between gap-6 group"
                  >
                    <div className="flex items-center gap-4">
                      <div
                        className={`w-12 h-12 rounded-2xl flex items-center justify-center ${
                          rel.status === "active"
                            ? "bg-emerald-500/10"
                            : "bg-amber-500/10"
                        }`}
                      >
                        {rel.status === "active" ? (
                          <Share2 className="w-6 h-6 text-emerald-400" />
                        ) : (
                          <Clock className="w-6 h-6 text-amber-400" />
                        )}
                      </div>
                      <div>
                        <div className="text-[var(--color-text)] font-bold text-sm tracking-tight">
                          {rel.relatedEmail}
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-xs text-[var(--color-text-muted)] uppercase font-bold tracking-widest">
                            {rel.relationType}
                          </span>
                          <span className="w-1 h-1 rounded-full bg-[var(--color-border)]" />
                          <span
                            className={`text-xs font-black uppercase tracking-widest ${
                              rel.status === "active"
                                ? "text-emerald-500"
                                : "text-amber-500"
                            }`}
                          >
                            {rel.status}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      {rel.status === "active" ? (
                        <>
                          <button className="px-4 py-2 bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white rounded-xl text-xs font-black uppercase tracking-widest transition-all">
                            Revoke
                          </button>
                          <button className="px-4 py-2 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 rounded-xl text-xs font-black uppercase tracking-widest transition-all border border-indigo-500/20">
                            Edit Access
                          </button>
                        </>
                      ) : (
                        <button className="px-4 py-2 bg-white/5 hover:bg-red-500/10 text-slate-400 hover:text-red-400 rounded-xl text-xs font-black uppercase tracking-widest transition-all">
                          Cancel Request
                        </button>
                      )}
                    </div>
                  </motion.div>
                ))}

                {relations.length === 0 && (
                  <div className="text-center py-24 bg-[var(--color-surface)] border border-dashed border-[var(--color-border)] rounded-[40px]">
                    <div className="w-16 h-16 bg-[var(--color-bg)] rounded-full flex items-center justify-center mx-auto mb-4">
                      <Users className="w-8 h-8 text-[var(--color-text-muted)]" />
                    </div>
                    <h5 className="text-[var(--color-text)] font-bold">
                      No Active Family Links
                    </h5>
                    <p className="text-xs text-[var(--color-text-muted)] mt-2 max-w-sm mx-auto leading-relaxed">
                      Share access to manage chronic conditions together or
                      compare genetic lab markers.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </>
        ) : (
          /* Risk Tab Placeholder - D3 Visuals later */
          <div className="lg:col-span-3 space-y-8">
            <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[40px] p-12 text-center">
              <Dna className="w-16 h-16 text-indigo-400 mx-auto mb-6 animate-pulse" />
              <h3 className="text-2xl font-bold text-[var(--color-text)] mb-4">
                Genetic Marker Cross-Analysis
              </h3>
              <p className="text-[var(--color-text-muted)] max-w-2xl mx-auto leading-relaxed font-light mb-8">
                Aura securely visualizes patterns across linked family accounts
                to provide insight into shared health histories. This
                functionality allows you to review historical data together for
                care coordination.
              </p>

              <button
                onClick={handleAnalyzeRisk}
                disabled={isAnalyzingRisk || relations.length === 0}
                className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white px-8 py-4 rounded-2xl font-bold transition-all shadow-xl shadow-indigo-500/20 flex items-center justify-center gap-3 mx-auto"
              >
                {isAnalyzingRisk ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Analyzing Hereditary Patterns...
                  </>
                ) : (
                  <>
                    <Activity className="w-5 h-5" />
                    Launch Genetic Scan
                  </>
                )}
              </button>

              {relations.length === 0 && (
                <div className="mt-6 p-4 bg-amber-500/10 border border-amber-500/20 rounded-2xl flex items-center justify-center gap-3 max-w-md mx-auto">
                  <AlertCircle className="w-5 h-5 text-amber-400" />
                  <span className="text-xs text-amber-200 font-medium">
                    Link at least one family member to enable cross-analysis.
                  </span>
                </div>
              )}
            </div>

            {risks.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
              >
                {risks.map((risk, i) => (
                  <div
                    key={i}
                    className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[32px] p-8 flex flex-col h-full"
                  >
                    <div className="flex items-center justify-between mb-6">
                      <div className="px-3 py-1 bg-indigo-500/10 border border-indigo-500/20 rounded-full text-xs text-indigo-400 font-black uppercase tracking-widest">
                        Analysis Complete
                      </div>
                      <Dna className="w-5 h-5 text-indigo-400/50" />
                    </div>

                    <h5 className="text-xl font-bold text-[var(--color-text)] mb-2">
                      {risk.condition}
                    </h5>
                    <p className="text-xs text-[var(--color-text-muted)] leading-relaxed mb-6 flex-grow">
                      {risk.description}
                    </p>

                    <div className="space-y-4 mb-6">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-slate-300 uppercase tracking-widest">
                          Hereditary Risk
                        </span>
                        <span className="text-indigo-400">
                          {risk.sharedRiskScore}%
                        </span>
                      </div>
                      <div className="h-2 bg-white/5 rounded-full overflow-hidden">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${risk.sharedRiskScore}%` }}
                          className="h-full bg-indigo-500"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <span className="text-xs font-black text-slate-300 uppercase tracking-widest block mb-2">
                        Preventive Route
                      </span>
                      {risk.recommendations.map((rec, j) => (
                        <div
                          key={j}
                          className="flex items-start gap-2 text-xs text-slate-200 bg-white/5 p-2 rounded-xl border border-white/5"
                        >
                          <Check className="w-3 h-3 text-emerald-500 mt-0.5 shrink-0" />
                          {rec}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </motion.div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
