import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Users,
  Edit2,
  Trash2,
  Plus,
  X,
  AlertTriangle,
  Save,
  Activity,
  ShieldCheck,
  Check,
  Clock,
} from "lucide-react";
import { useProfile } from "../../context/ProfileContext";
import { Gender, UserProfile } from "../../types/medical";
import { validateProfileName } from "../../lib/validation";
import { logger } from "../../lib/logger";
import { getUserUsageStats } from "../../services/billing/usageService";
import { auth } from "../../lib/firebase/config";
import { version } from "../../../package.json";
import CycleTrackingSettings from "./CycleTrackingSettings";
import AutoSizeTextarea from "../Form/AutoSizeTextarea";
import {
  isMinor,
  calculateAge,
  createPaediatricConsent,
  request72HourErasure,
} from "../../services/privacy/dpdpPaediatricService";
import PaediatricAvatarPicker from "./PaediatricAvatarPicker";
import { ProceduralAvatar } from "../Avatars/ProceduralAvatar";
import {
  PaediatricAvatarConfig,
  resolveProfileAvatar,
} from "../../data/avatars/avatarPresets";

export default function ProfileManagement() {
  const {
    profiles,
    activeProfile,
    setActiveProfile,
    createProfile,
    updateProfile,
    deleteProfile,
  } = useProfile();

  const [usageStats, setUsageStats] = useState<any>(null);

  useEffect(() => {
    if (auth.currentUser?.uid) {
       getUserUsageStats(auth.currentUser.uid).then(stats => {
          if (stats) setUsageStats(stats);
       }).catch(console.error);
    }
  }, [auth.currentUser?.uid]);

  const [isCreating, setIsCreating] = useState(false);
  const [newProfileName, setNewProfileName] = useState("");
  const [createError, setCreateError] = useState("");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editFullName, setEditFullName] = useState("");
  const [editDob, setEditDob] = useState("");
  const [editGender, setEditGender] = useState<Gender | "">("");
  const [editBloodType, setEditBloodType] = useState("");
  const [editHeight, setEditHeight] = useState<number | "">("");
  const [editWeight, setEditWeight] = useState<number | "">("");
  const [editGoogleFormId, setEditGoogleFormId] = useState("");
  const [editDoctorNotes, setEditDoctorNotes] = useState("");
  const [editError, setEditError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);

  // DPDP Act 2023 Section 9 Paediatric State
  const [editGuardianName, setEditGuardianName] = useState("");
  const [editGuardianRelationship, setEditGuardianRelationship] = useState<
    'Parent' | 'Lawful Guardian' | 'Legal Representative'
  >('Parent');
  const [editGuardianConsentGiven, setEditGuardianConsentGiven] = useState(false);
  const [editAvatarConfig, setEditAvatarConfig] = useState<PaediatricAvatarConfig | undefined>(undefined);
  const [erasureFeedback, setErasureFeedback] = useState<string | null>(null);

  // BMI Calculation Helper
  const calculateBMI = (weight: number | "", height: number | "") => {
    if (!weight || !height) return null;
    const heightInMeters = height / 100;
    return (weight / (heightInMeters * heightInMeters)).toFixed(1);
  };

  const getBMICategory = (bmi: number) => {
    if (bmi < 18.5) return "Underweight";
    if (bmi < 25) return "Healthy range";
    if (bmi < 30) return "Overweight";
    return "Obese";
  };

  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError("");

    const validation = validateProfileName(newProfileName);
    if (!validation.isValid) {
      setCreateError(validation.error || "Invalid name");
      return;
    }

    try {
      await createProfile(newProfileName.trim());
      setIsCreating(false);
      setNewProfileName("");
    } catch (error: any) {
      logger.error("Failed to create profile", { error });
      setCreateError("Failed to create profile");
    }
  };

  const handleEdit = (p: UserProfile) => {
    setEditingId(p.id);
    setEditFullName(p.fullName || p.name || "");
    setEditDob(p.dob || "");
    setEditGender((p.gender as Gender) || "");
    setEditBloodType(p.bloodType || "");
    setEditHeight(p.height || "");
    setEditWeight(p.weight || "");
    setEditGoogleFormId(p.googleFormId || "");
    setEditDoctorNotes(p.clinicalNotes || p.doctorNotes?.join("\n") || "");
    setEditGuardianName(p.paediatricConsent?.guardianName || "");
    setEditGuardianRelationship(p.paediatricConsent?.guardianRelationship || 'Parent');
    setEditGuardianConsentGiven(p.paediatricConsent?.guardianConsentGiven || false);
    setEditAvatarConfig(p.avatarConfig);
    setErasureFeedback(null);
    setEditError("");
  };

  const handleUpdate = async (id: string) => {
    try {
      setIsSaving(true);
      setEditError("");

      let paediatricConsent = profiles.find((pr) => pr.id === id)?.paediatricConsent;
      if (isMinor(editDob)) {
        if (!editGuardianConsentGiven || !editGuardianName.trim()) {
          setEditError("Under DPDP Act 2023 Section 9, diagnostic records for minors require verified parental consent.");
          setIsSaving(false);
          return;
        }
        paediatricConsent = createPaediatricConsent(
          editGuardianName,
          editGuardianRelationship,
          editFullName,
          editDob
        );
      }

      const updates: Partial<UserProfile> = {
        fullName: editFullName.trim(),
        name: editFullName.trim(),
        dob: editDob,
        gender: editGender as Gender,
        bloodType: editBloodType,
        height: editHeight ? Number(editHeight) : undefined,
        weight: editWeight ? Number(editWeight) : undefined,
        bmi: (editHeight && editWeight) ? Number(calculateBMI(Number(editWeight), Number(editHeight))) : undefined,
        clinicalNotes: editDoctorNotes,
        googleFormId: editGoogleFormId?.trim() || undefined,
        doctorNotes: editDoctorNotes.split("\n").filter(Boolean),
        ...(paediatricConsent ? { paediatricConsent } : {}),
        ...(editAvatarConfig ? { avatarConfig: editAvatarConfig } : {}),
      };
      await updateProfile(id, updates);
      setIsSaving(false);
      setIsSaved(true);
      setTimeout(() => {
        setIsSaved(false);
        setEditingId(null);
      }, 2000);
    } catch (error: any) {
      setIsSaving(false);
      logger.error("Failed to update profile", { error });
      setEditError(error?.message || "Failed to update profile");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteProfile(id);
      setDeletingId(null);
    } catch (error: any) {
      logger.error("Failed to delete profile", { error });
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto px-4 sm:px-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-[var(--color-text)] flex items-center gap-2">
            <Users className="w-6 h-6 text-indigo-400" />
            Profile Management
          </h2>
          <p className="text-[var(--color-text-muted)] text-sm mt-1">
            Manage multiple records and views
          </p>
        </div>
        {!isCreating && (
          <button
            onClick={() => {
              setIsCreating(true);
              setCreateError("");
              setNewProfileName("");
            }}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-sm font-medium transition-colors shadow-lg shadow-indigo-500/20"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">Add Profile</span>
          </button>
        )}
      </div>

      {usageStats && (
        <div className="bg-slate-100 dark:bg-slate-800/50 backdrop-blur-md rounded-[24px] border border-slate-200 dark:border-slate-700/50 p-6 flex flex-col sm:flex-row divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-700/50">
          <div className="flex-1 px-4 py-2 sm:py-0">
             <p className="text-slate-800 dark:text-slate-200 text-sm font-semibold mb-1">Documents Uploaded</p>
             <p className="text-2xl font-bold text-slate-900 dark:text-white">{usageStats.documentsUploaded || 0}</p>
          </div>
          <div className="flex-1 px-4 py-2 sm:py-0">
             <p className="text-slate-800 dark:text-slate-200 text-sm font-semibold mb-1">Storage Used</p>
             <p className="text-2xl font-bold text-slate-900 dark:text-white">
                {((usageStats.totalStorageBytes || 0) / (1024 * 1024)).toFixed(2)} MB
             </p>
          </div>
          <div className="flex-1 px-4 py-2 sm:py-0 text-indigo-600 dark:text-indigo-300">
             <p className="text-indigo-700 dark:text-indigo-300 text-sm font-semibold mb-1">AI Interactions (This Month)</p>
             <p className="text-2xl font-bold">
                {((usageStats.monthlyUsage && usageStats.monthlyUsage[new Date().toISOString().substring(0, 7)]) || 0).toLocaleString()}
             </p>
          </div>
        </div>
      )}

      <AnimatePresence>
        {isCreating && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <form
              onSubmit={handleCreate}
              className="bg-[var(--color-surface)] backdrop-blur-md border border-indigo-500/30 p-6 rounded-2xl relative mb-6"
            >
              <div className="flex justify-between items-center mb-4">
                <h3 className="font-semibold text-[var(--color-text)]">Create New Profile</h3>
                <button
                  type="button"
                  onClick={() => setIsCreating(false)}
                  aria-label="Close create profile form"
                  className="text-[var(--color-text-muted)] hover:text-[var(--color-text)] focus:outline-none focus-visible:ring-2 focus-visible:ring-current rounded-md"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <input
                type="text"
                autoFocus
                value={newProfileName}
                onChange={(e) => setNewProfileName(e.target.value)}
                placeholder="Enter patient name..."
                className={`w-full bg-[var(--color-bg)] border ${createError ? "border-red-500" : "border-[var(--color-border)]"} rounded-xl px-4 py-3 text-[var(--color-text)] focus:outline-none focus:border-indigo-500 mb-2`}
              />
              {createError && (
                <p className="text-red-400 text-xs mb-4">{createError}</p>
              )}

              <div className="flex justify-end mt-4">
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl transition-colors font-medium"
                >
                  Create Profile
                </button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-start">
        {profiles.map((p) => (
          <motion.div
            key={p.id}
            layout
            className={`relative bg-[var(--color-surface)] border backdrop-blur-sm p-5 sm:p-6 rounded-2xl transition-all ${
              editingId === p.id ? "md:col-span-2 lg:col-span-3" : ""
            } ${
              activeProfile?.id === p.id
                ? "border-indigo-500/50 shadow-[0_0_15px_rgba(99,102,241,0.1)]"
                : "border-[var(--color-border)] hover:border-[var(--color-border)]"
            }`}
          >
            {activeProfile?.id === p.id && (
              <div className="absolute top-3 pl-3 text-xs font-bold tracking-widest text-indigo-400 uppercase">
                Active Profile
              </div>
            )}

            <div className={`mt-4 ${editingId === p.id ? "mb-2" : "mb-6"}`}>
              {editingId === p.id ? (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* Left Column: Demographics, Vitals & DPDP Guardian Verification */}
                    <div className="lg:col-span-5 space-y-4">
                      <div>
                        <label className="block text-xs text-[var(--color-text-muted)] mb-1">Full Name</label>
                        <input
                          type="text"
                          value={editFullName}
                          onChange={(e) => setEditFullName(e.target.value)}
                          className="w-full bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl px-3.5 py-2 text-[var(--color-text)] text-sm"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs text-[var(--color-text-muted)] mb-1">DOB</label>
                          <input
                            type="date"
                            value={editDob}
                            onChange={(e) => setEditDob(e.target.value)}
                            className="w-full bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl px-3.5 py-2 text-[var(--color-text)] text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-[var(--color-text-muted)] mb-1">Gender</label>
                          <select
                            value={editGender}
                            onChange={(e) => setEditGender(e.target.value as Gender)}
                            className="w-full bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl px-3.5 py-2 text-[var(--color-text)] text-sm"
                          >
                            <option value="">Select</option>
                            {Object.values(Gender).map((g) => (
                              <option key={g} value={g}>{g.charAt(0).toUpperCase() + g.slice(1)}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs text-[var(--color-text-muted)] mb-1">Blood Type</label>
                          <select
                            value={editBloodType}
                            onChange={(e) => setEditBloodType(e.target.value)}
                            className="w-full bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl px-3 py-2 text-[var(--color-text)] text-sm"
                          >
                            <option value="">Select</option>
                            {['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'].map(bt => <option key={bt} value={bt}>{bt}</option>)}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs text-[var(--color-text-muted)] mb-1">Height (cm)</label>
                          <input
                            type="number"
                            value={editHeight}
                            onChange={(e) => setEditHeight(e.target.value ? Number(e.target.value) : "")}
                            className="w-full bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl px-3 py-2 text-[var(--color-text)] text-sm"
                            placeholder="cm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-[var(--color-text-muted)] mb-1">Weight (kg)</label>
                          <input
                            type="number"
                            value={editWeight}
                            onChange={(e) => setEditWeight(e.target.value ? Number(e.target.value) : "")}
                            className="w-full bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl px-3 py-2 text-[var(--color-text)] text-sm"
                            placeholder="kg"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs text-[var(--color-text-muted)] mb-1">Google Forms Intake ID (Optional)</label>
                        <input
                          type="text"
                          value={editGoogleFormId}
                          onChange={(e) => setEditGoogleFormId(e.target.value)}
                          className="w-full bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl px-3.5 py-2 text-[var(--color-text)] text-sm"
                          placeholder="e.g. 1FAIpQLScX..."
                        />
                        <p className="text-xs text-[var(--color-text-muted)] mt-1">If provided, AI will fetch your form responses as clinical context.</p>
                      </div>

                      <div>
                        <label className="block text-xs text-[var(--color-text-muted)] mb-1">Clinical Notes</label>
                        <AutoSizeTextarea
                          value={editDoctorNotes}
                          onChange={(e: any) => setEditDoctorNotes(e.target.value)}
                          className="w-full bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl px-3.5 py-2 text-[var(--color-text)] text-sm"
                          placeholder="Medical history, allergies, or notes..."
                          minLines={3}
                        />
                      </div>

                      {/* DPDP Act 2023 Section 9 Paediatric Privacy Section */}
                      {isMinor(editDob) && (
                        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-3">
                          <div className="flex items-start gap-2.5">
                            <ShieldCheck className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                            <div>
                              <h4 className="text-xs font-bold text-amber-300 uppercase tracking-wider">
                                DPDP Act 2023 Section 9 — Paediatric Privacy Guardrail
                              </h4>
                              <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
                                Age {calculateAge(editDob)} is legally classified as a child. Indian law mandates verifiable parental/guardian consent before processing diagnostic health data.
                              </p>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                                Parent / Lawful Guardian Full Name *
                              </label>
                              <input
                                type="text"
                                value={editGuardianName}
                                onChange={(e) => setEditGuardianName(e.target.value)}
                                placeholder="e.g. Ramesh Sharma"
                                className="w-full bg-[var(--color-bg)] border border-[var(--color-border)] rounded-lg px-3 py-1.5 text-[var(--color-text)] text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                                Relationship *
                              </label>
                              <select
                                value={editGuardianRelationship}
                                onChange={(e) => setEditGuardianRelationship(e.target.value as any)}
                                className="w-full bg-[var(--color-bg)] border border-[var(--color-border)] rounded-lg px-3 py-1.5 text-[var(--color-text)] text-xs"
                              >
                                <option value="Parent">Parent</option>
                                <option value="Lawful Guardian">Lawful Guardian</option>
                                <option value="Legal Representative">Legal Representative</option>
                              </select>
                            </div>
                          </div>

                          <label className="flex items-start gap-2.5 pt-1 text-xs text-slate-200 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={editGuardianConsentGiven}
                              onChange={(e) => setEditGuardianConsentGiven(e.target.checked)}
                              className="mt-0.5 rounded border-amber-400/40 text-amber-500 focus:ring-amber-400"
                            />
                            <span className="text-[11px] leading-relaxed">
                              I verify as the parent/lawful guardian that I consent to secure health data management under <strong>Section 9 of the DPDP Act 2023</strong>. I acknowledge this profile is strictly barred from AI model training, commercial profiling, and targeted tracking.
                            </span>
                          </label>

                          {/* Statutory Protections Guarantee Banner */}
                          <div className="p-3 bg-black/40 rounded-xl border border-white/5 space-y-1.5 text-[11px] text-slate-300">
                            <div className="flex items-center gap-1.5 text-emerald-400 font-semibold">
                              <Check className="w-3.5 h-3.5 shrink-0" /> Zero AI Training: Never ingested for machine learning.
                            </div>
                            <div className="flex items-center gap-1.5 text-emerald-400 font-semibold">
                              <Check className="w-3.5 h-3.5 shrink-0" /> Zero Behavioral Tracking: Marketing and profiling disabled.
                            </div>
                            <div className="flex items-center gap-1.5 text-indigo-300 font-semibold">
                              <Clock className="w-3.5 h-3.5 shrink-0" /> 72-Hour Hard-Erasure Right: 1-click statutory data purge.
                            </div>
                          </div>

                          {/* 72-Hour Erasure Action */}
                          {p.paediatricConsent?.guardianConsentGiven && (
                            <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-amber-500/20 text-xs">
                              <span className="text-[11px] text-slate-400">
                                Consent ID: <span className="font-mono text-amber-300">{p.paediatricConsent.guardianConsentId}</span>
                              </span>
                              <button
                                type="button"
                                onClick={async () => {
                                  const uid = auth.currentUser?.uid || "sandbox-demo-user";
                                  const res = await request72HourErasure(uid, p.id);
                                  setErasureFeedback(`Statutory 72-hour erasure scheduled (Ref: ${res.receiptId}). Data will be fully purged by ${new Date(res.scheduledEraseAt).toLocaleString()}.`);
                                }}
                                className="px-2.5 py-1 text-[11px] font-bold text-rose-400 hover:text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 rounded-md transition-colors"
                              >
                                Request 72h Data Purge
                              </button>
                            </div>
                          )}

                          {erasureFeedback && (
                            <div className="p-2 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-mono">
                              {erasureFeedback}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Right Column: Spacious Procedural SVG Avatar Studio */}
                    <div className="lg:col-span-7 space-y-4">
                      <PaediatricAvatarPicker
                        value={editAvatarConfig}
                        onChange={setEditAvatarConfig}
                        isMinorProfile={isMinor(editDob)}
                      />

                      {editError && (
                        <p className="text-red-400 text-xs font-medium">{editError}</p>
                      )}

                      <div className="flex items-center justify-end gap-3 pt-2">
                        <button
                          onClick={() => setEditingId(null)}
                          disabled={isSaving}
                          className="text-xs font-semibold px-4 py-2 rounded-xl border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-white/5 transition-colors"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={() => handleUpdate(p.id)}
                          disabled={isSaving || isSaved}
                          className={`flex items-center gap-1.5 text-xs font-semibold px-5 py-2 rounded-xl transition-colors shadow-md ${
                            isSaved ? "bg-green-600 text-white" : "bg-indigo-600 text-white hover:bg-indigo-500"
                          }`}
                        >
                          {isSaving ? "Saving..." : isSaved ? "Saved ✓" : <><Save className="w-3.5 h-3.5" /> Save</>}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div>
                  <div className="flex items-start gap-3 mb-2.5">
                    <div className="w-12 h-12 rounded-2xl bg-slate-900/80 border border-indigo-500/30 flex items-center justify-center p-0.5 shrink-0 shadow-sm overflow-hidden">
                      <ProceduralAvatar
                        definition={resolveProfileAvatar(p.avatarConfig, isMinor(p.dob))}
                        expression={p.avatarConfig?.expression}
                        size={42}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3
                        className="text-base sm:text-lg font-semibold text-[var(--color-text)] leading-snug break-words"
                        title={p.fullName || p.name}
                      >
                        {p.fullName || p.name}
                      </h3>
                      {(isMinor(p.dob) || p.avatarConfig) && (
                        <div className="text-[11px] font-medium text-indigo-400 mt-0.5">
                          {resolveProfileAvatar(p.avatarConfig, isMinor(p.dob)).name}
                        </div>
                      )}
                    </div>
                  </div>

                  {isMinor(p.dob) && (
                    <div className="mb-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-300 border border-amber-500/30">
                      <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
                      DPDP Paediatric Protected ({calculateAge(p.dob)} yrs)
                    </div>
                  )}
                  {p.paediatricConsent?.guardianName && (
                    <div className="text-[11px] text-[var(--color-text-muted)] mb-1">
                      Guardian: <span className="text-[var(--color-text)] font-medium">{p.paediatricConsent.guardianName}</span> ({p.paediatricConsent.guardianRelationship})
                    </div>
                  )}
                  
                  <div className="flex flex-col gap-2 mt-3">
                     <div className="flex items-center gap-4 text-xs text-[var(--color-text-muted)]">
                        {p.dob && <div><span className="text-[var(--color-text-muted)]">DOB:</span> {p.dob}</div>}
                        {p.bloodType && <div><span className="text-[var(--color-text-muted)]">Type:</span> <span className="font-bold text-red-600 dark:text-red-400">{p.bloodType}</span></div>}
                     </div>
                     
                     {p.googleFormId && (
                       <div className="mt-2 bg-indigo-500/10 border border-indigo-500/20 rounded-lg p-2 flex items-center gap-2 text-xs text-indigo-700 dark:text-indigo-300">
                         <div className="w-1.5 h-1.5 rounded-full bg-indigo-500 dark:bg-indigo-400 animate-pulse" />
                         Google Forms Intake Linked
                       </div>
                     )}

                     <div className="bg-[var(--color-surface)] rounded-lg p-3 border border-[var(--color-border)] flex items-center justify-between">
                        <div>
                           <div className="text-xs text-[var(--color-text-muted)] mb-0.5">BMI</div>
                           {p.weight && p.height ? (
                              <div className="flex items-center gap-2">
                                 <span className="text-sm font-bold text-[var(--color-text)]">{calculateBMI(p.weight, p.height)}</span>
                                 <span className="text-xs uppercase tracking-wider text-indigo-700 dark:text-indigo-400 bg-indigo-500/10 px-2 py-0.5 rounded-full">{getBMICategory(Number(calculateBMI(p.weight, p.height)))}</span>
                              </div>
                           ) : (
                              <div className="text-xs text-[var(--color-text-muted)]">Add height and weight to calculate BMI</div>
                           )}
                        </div>
                     </div>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-3 border-t border-[var(--color-border)] pt-4">
              <button
                onClick={() => {
                  if (activeProfile?.id !== p.id) setActiveProfile(p);
                }}
                disabled={activeProfile?.id === p.id}
                className={`flex-1 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                  activeProfile?.id === p.id
                    ? "bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 cursor-default"
                    : "border border-[var(--color-border)] text-[var(--color-text)] bg-[var(--color-surface)]"
                }`}
              >
                {activeProfile?.id === p.id ? "Viewing" : "Switch To"}
              </button>

              <button
                onClick={() => handleEdit(p)}
                aria-label="Edit Profile"
                className="p-1.5 text-[var(--color-text-muted)] hover:text-indigo-600 dark:hover:text-indigo-400 bg-[var(--color-surface)] hover:bg-indigo-500/10 rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                title="Edit Profile"
              >
                <Edit2 className="w-4 h-4" />
              </button>

              <button
                onClick={() => setDeletingId(p.id)}
                disabled={profiles.length <= 1}
                aria-label="Delete Profile"
                className="p-1.5 text-[var(--color-text-muted)] hover:text-red-600 dark:hover:text-red-400 bg-[var(--color-surface)] hover:bg-red-500/10 rounded-lg transition-colors disabled:opacity-30 disabled:hover:text-[var(--color-text-muted)] disabled:hover:bg-[var(--color-surface)] focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                title={
                  profiles.length <= 1
                    ? "Cannot delete last profile"
                    : "Delete Profile"
                }
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        ))}
      </div>

      {activeProfile && (
         <div className="mt-8">
            <CycleTrackingSettings profile={activeProfile} />
         </div>
      )}

      <AnimatePresence>
        {deletingId && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, pointerEvents: "none" }}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm pointer-events-auto"
            onClick={(e) => {
              if (e.target === e.currentTarget) setDeletingId(null);
            }}
          >
            <motion.div
              initial={{ scale: 0.95 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.95 }}
              className="bg-[var(--color-surface)] dark:bg-[#0F172A] border border-red-500/30 rounded-2xl p-6 max-w-sm w-full shadow-2xl relative overflow-hidden"
            >
              <div className="w-12 h-12 bg-red-500/10 rounded-full flex items-center justify-center mb-4">
                <AlertTriangle className="w-6 h-6 text-red-600 dark:text-red-500" />
              </div>
              <h3 className="text-xl font-bold text-[var(--color-text)] dark:text-white mb-2">
                Delete Profile?
              </h3>
              <p className="text-[var(--color-text-muted)] dark:text-slate-300 text-sm mb-6 leading-relaxed">
                Are you sure you want to delete this profile? This action will
                permanently delete all associated medical records, timeline
                events, and insights. This action cannot be undone.
              </p>
              <div className="flex gap-3 justify-end">
                <button
                  onClick={() => setDeletingId(null)}
                  className="px-4 py-2 text-sm font-medium text-[var(--color-text-muted)] dark:text-slate-300 hover:bg-slate-500/10 dark:hover:bg-white/5 rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={() => handleDelete(deletingId)}
                  className="px-4 py-2 text-sm font-medium bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/50 rounded-xl transition-colors"
                >
                  Delete Profile
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      
      <div className="text-center text-slate-300 text-xs mt-12 pb-8">
        Built by <a href="https://aniket.aegishealthai.co.in/" target="_blank" rel="noopener noreferrer" className="hover:text-slate-400 underline decoration-slate-600 transition-colors">Aniket Dhuri</a> • Version {version}
      </div>
    </div>
  );
}
