import { isStandalone } from "../../lib/pwa";
import React, { useState } from "react";
import { motion } from "motion/react";
import {
  Upload,
  Pill,
  Calendar,
  Users,
  MessageSquare,
  LayoutDashboard,
  TrendingUp,
  Sparkles,
  FileText,
  Stethoscope,
  Settings,
  User,
  MoreHorizontal,
  ShieldAlert,
  Map,
  ShieldCheck,
} from "lucide-react";
import { BottomSheet } from "./BottomSheet";
import { useProfile } from "../../context/ProfileContext";
import { useAuth } from "../../context/AuthContext";
import { normalizeEmail } from "../../utils/security";

export interface AppNavProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
  onOpenChat: () => void;
}

const ALL_DESKTOP_TABS = [
  { id: "home", label: "Home", icon: LayoutDashboard },
  { id: "upload", label: "Ingest", icon: Upload },
  { id: "reports", label: "Lab Reports", icon: FileText },
  { id: "trends", label: "Trends", icon: TrendingUp },
  { id: "sbar", label: "SBAR Summary", icon: FileText },
  { id: "specialist", label: "Specialist Lounge", icon: Stethoscope },
  { id: "chat", label: "Aura AI", icon: Sparkles },
  null, // divider
  { id: "family", label: "Family Hub", icon: Users },
  { id: "medications", label: "Medications", icon: Pill },
  { id: "caremap", label: "Care Map", icon: Map },
  { id: "calendar", label: "Calendar Sync", icon: Calendar },
  { id: "settings", label: "Settings", icon: Settings },
  { id: "profile", label: "Profile", icon: User },
];

const bottomTabs = [
  { id: "home", label: "Home", icon: LayoutDashboard },
  { id: "reports", label: "Reports", icon: FileText },
  { id: "upload", label: "Upload", icon: Upload },
  { id: "trends", label: "Trends", icon: TrendingUp },
  { id: "chat", label: "Aura AI", icon: Sparkles },
  { id: "more", label: "More", icon: MoreHorizontal },
];

export function AppNav({ activeTab, onTabChange, onOpenChat }: AppNavProps) {
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const { activeProfile } = useProfile();
  const { user } = useAuth();
  
  const desktopTabs = [...ALL_DESKTOP_TABS];
  const isFounderAdmin = normalizeEmail(user?.email) === "dhurianiket@gmail.com";
  if (isFounderAdmin) {
    desktopTabs.push({ id: "admin", label: "Admin Console", icon: ShieldAlert });
  }

  const handleTabChange = (id: string) => {
    if (id === "chat") {
      onOpenChat();
      return;
    }
    if (id === "more") {
      setIsMoreOpen(true);
      return;
    }
    onTabChange(id);
    setIsMoreOpen(false);
  };

  const needsProfileUpdate = !activeProfile || !activeProfile.dob || !activeProfile.gender;

  return (
    <>
      <aside className="hidden md:flex flex-col w-64 bg-[var(--color-surface)] border-r border-[var(--color-border)] shrink-0 h-full">
        <div className="p-6 pb-2 shrink-0">
          <div className="flex flex-col gap-1 mb-8">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-gradient-to-br from-[#0A192F] to-[#042f2e] border border-emerald-400/30 rounded-[12px] flex items-center justify-center shadow-sm shrink-0">
                <ShieldCheck size={22} className="text-emerald-400" strokeWidth={2} />
              </div>
              <div>
                <span className="font-semibold text-lg tracking-tight text-[var(--color-text)] block">
                  Aegis <span className="font-normal opacity-70">Health</span>
                </span>
                <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-[#76B900] tracking-wider uppercase">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#76B900] animate-pulse" />
                  NVIDIA Inception
                </span>
              </div>
            </div>
          </div>
        </div>

        <nav className="flex-1 px-4 overflow-y-auto space-y-1">
          {desktopTabs.map((tab, idx) => {
            if (tab === null) {
              return (
                <div
                  key={`divider-${idx}`}
                  className="my-4 border-t border-[var(--color-border)] mx-4"
                ></div>
              );
            }
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => handleTabChange(tab.id)}
                aria-current={isActive ? "page" : undefined}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-[16px] transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] relative group cursor-pointer active:scale-[0.98] ${
                  isActive
                    ? "bg-[var(--color-primary)]/15 text-[var(--color-primary)] font-semibold shadow-sm shadow-[var(--color-primary)]/10"
                    : "text-[var(--color-text-muted)] hover:bg-[var(--color-surface)] hover:text-[var(--color-text)] font-medium"
                }`}
              >
                <tab.icon
                  size={20}
                  strokeWidth={isActive ? 2.5 : 2}
                  className="shrink-0 transition-transform duration-200 group-hover:scale-110"
                />
                <span className="text-sm tracking-tight">{tab.label}</span>
                {isActive && (
                  <motion.div
                    layoutId="desktop-nav-indicator"
                    className="absolute left-0 top-1/2 -translate-y-1/2 w-[3.5px] h-6 bg-[var(--color-primary)] rounded-full shadow-sm shadow-[var(--color-primary)]/50"
                    transition={{ type: "spring", stiffness: 400, damping: 35 }}
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 mx-4 mb-4 rounded-xl bg-black/10 border border-[var(--color-border)] flex flex-col gap-1.5 items-center text-center">
          <div className="bg-white p-1 rounded-md shadow-xs flex items-center justify-center min-w-[80px] min-h-[28px]">
            <img 
              src="/nvidia-inception-badge.svg" 
              alt="Member of the NVIDIA Inception program" 
              width={80}
              height={24}
              className="h-6 w-[80px] object-contain" 
            />
          </div>
          <span className="text-[10px] text-[var(--color-text-muted)] font-medium leading-tight">
            Member of the NVIDIA Inception program
          </span>
        </div>
      </aside>

      <div className="md:hidden fixed bottom-0 left-0 right-0 apple-blur-dock z-50 pb-safe pointer-events-auto">
        <div className="flex items-center justify-around px-2 py-2 relative pointer-events-auto">
          {bottomTabs.map((tab) => {
            const isActive =
              activeTab === tab.id ||
              (tab.id === "more" &&
                [
                  "sbar",
                  "specialist",
                  "family",
                  "medications",
                  "settings",
                  "profile",
                  "caremap",
                  "calendar",
                ].includes(activeTab));

            if (tab.id === "upload") {
              return (
                <button
                  key={tab.id}
                  onClick={() => handleTabChange(tab.id)}
                  aria-label="Upload Document"
                  className="flex flex-col items-center justify-center -mt-6 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-bg)] relative z-10 pointer-events-auto active:scale-90 transition-transform duration-100 ease-out"
                >
                  <div
                    className={`w-14 h-14 rounded-full flex items-center justify-center shadow-lg transition-transform bg-[var(--color-primary)] text-white shadow-[var(--color-primary)]/30`}
                  >
                    <Upload size={24} strokeWidth={2} />
                  </div>
                </button>
              );
            }

            return (
              <button
                key={tab.id}
                onClick={() => handleTabChange(tab.id)}
                aria-current={isActive ? "page" : undefined}
                aria-expanded={tab.id === "more" ? isMoreOpen : undefined}
                aria-controls={tab.id === "more" ? "more-menu-content" : undefined}
                className={`flex flex-col items-center justify-center min-w-[44px] min-h-[44px] w-16 h-12 gap-1 rounded-xl transition-all duration-100 ease-out active:scale-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] relative pointer-events-auto ${
                  isActive
                    ? "text-[var(--color-primary)]"
                    : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                }`}
              >
                <tab.icon size={22} strokeWidth={isActive ? 2.5 : 2} />
                <span className="text-xs font-medium leading-none">
                  {tab.label}
                </span>
                {tab.id === "more" && needsProfileUpdate && (
                  <div className="absolute top-2 right-4 w-2 h-2 bg-red-500 rounded-full border border-[var(--color-bg)]" />
                )}
                {isActive && (
                  <motion.div
                    layoutId="mobile-nav-indicator"
                    className="absolute -top-[10px] left-1/2 -translate-x-1/2 w-6 h-[2px] bg-[var(--color-primary)] rounded-full"
                    transition={{ type: "spring", stiffness: 400, damping: 35 }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      <BottomSheet isOpen={isMoreOpen} onClose={() => setIsMoreOpen(false)}>
        <div id="more-menu-content" className="grid grid-cols-2 gap-4">
          <button
            onClick={() => handleTabChange("settings")}
            className="p-4 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl flex flex-col items-center gap-3 relative focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] active:scale-95 transition-all duration-150 cursor-pointer hover:border-[var(--color-primary)]/40 hover:shadow-md"
          >
            <Settings className="w-8 h-8 text-[var(--color-primary)]" />
            <span className="font-medium text-sm text-[var(--color-text)]">
              Settings
            </span>
            {needsProfileUpdate && (
              <div className="absolute top-3 right-3 bg-red-500 text-white text-xs px-1.5 py-0.5 rounded-full font-bold uppercase">
                Update
              </div>
            )}
          </button>
          <button
            onClick={() => handleTabChange("caremap")}
            className="p-4 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl flex flex-col items-center gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] active:scale-95 transition-all duration-150 cursor-pointer hover:border-[var(--color-primary)]/40 hover:shadow-md"
          >
            <Map className="w-8 h-8 text-[var(--color-primary)] animate-pulse" style={{ animationDuration: "3s" }} />
            <span className="font-medium text-sm text-[var(--color-text)]">
              Care Map
            </span>
          </button>
          <button
            onClick={() => handleTabChange("calendar")}
            className="p-4 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl flex flex-col items-center gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] active:scale-95 transition-all duration-150 cursor-pointer hover:border-[var(--color-primary)]/40 hover:shadow-md"
          >
            <Calendar className="w-8 h-8 text-[var(--color-primary)]" />
            <span className="font-medium text-sm text-[var(--color-text)]">
              Calendar Sync
            </span>
          </button>
          <button
            onClick={() => handleTabChange("trends")}
            className="p-4 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl flex flex-col items-center gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] active:scale-95 transition-all duration-150 cursor-pointer hover:border-[var(--color-primary)]/40 hover:shadow-md"
          >
            <TrendingUp className="w-8 h-8 text-[var(--color-primary)]" />
            <span className="font-medium text-sm text-[var(--color-text)]">
              Trends
            </span>
          </button>
          <button
            onClick={() => handleTabChange("sbar")}
            className="p-4 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl flex flex-col items-center gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] active:scale-95 transition-all duration-150 cursor-pointer hover:border-[var(--color-primary)]/40 hover:shadow-md"
          >
            <FileText className="w-8 h-8 text-[var(--color-primary)]" />
            <span className="font-medium text-sm text-[var(--color-text)]">
              SBAR Summary
            </span>
          </button>
          <button
            onClick={() => handleTabChange("specialist")}
            className="p-4 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl flex flex-col items-center gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] active:scale-95 transition-all duration-150 cursor-pointer hover:border-[var(--color-primary)]/40 hover:shadow-md"
          >
            <Stethoscope className="w-8 h-8 text-[var(--color-primary)]" />
            <span className="font-medium text-sm text-[var(--color-text)]">
              Specialist Lounge
            </span>
          </button>
          <button
            onClick={() => handleTabChange("medications")}
            className="p-4 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl flex flex-col items-center gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] active:scale-95 transition-all duration-150 cursor-pointer hover:border-[var(--color-primary)]/40 hover:shadow-md"
          >
            <Pill className="w-8 h-8 text-[var(--color-primary)]" />
            <span className="font-medium text-sm text-[var(--color-text)]">
              Medications
            </span>
          </button>
          <button
            onClick={() => handleTabChange("family")}
            className="p-4 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl flex flex-col items-center gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] active:scale-95 transition-all duration-150 cursor-pointer hover:border-[var(--color-primary)]/40 hover:shadow-md"
          >
            <Users className="w-8 h-8 text-[var(--color-primary)]" />
            <span className="font-medium text-sm text-[var(--color-text)]">
              Family Hub
            </span>
          </button>
          <button
            onClick={() => handleTabChange("profile")}
            className="p-4 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl flex flex-col items-center gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] active:scale-95 transition-all duration-150 cursor-pointer hover:border-[var(--color-primary)]/40 hover:shadow-md"
          >
            <User className="w-8 h-8 text-[var(--color-primary)]" />
            <span className="font-medium text-sm text-[var(--color-text)]">
              Profile
            </span>
          </button>
          {!isStandalone() && (
            <button
              onClick={() => {
                setIsMoreOpen(false);
                window.dispatchEvent(new CustomEvent("aegis:trigger-pwa-install"));
              }}
              className="p-4 bg-teal-500/10 border border-teal-500/30 rounded-2xl flex flex-col items-center gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 active:scale-95 transition-all duration-150 cursor-pointer hover:bg-teal-500/20 col-span-2 sm:col-span-1"
            >
              <ShieldCheck className="w-8 h-8 text-emerald-400" strokeWidth={2} />
              <span className="font-semibold text-sm text-teal-300">
                Install Mobile App
              </span>
            </button>
          )}
          {isFounderAdmin && (
             <button
              onClick={() => handleTabChange("admin")}
              className="p-4 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl flex flex-col items-center gap-3 relative focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] active:scale-95 transition-all duration-150 cursor-pointer hover:border-[var(--color-primary)]/40 hover:shadow-md"
            >
              <ShieldAlert className="w-8 h-8 text-[var(--color-primary)]" />
              <span className="font-medium text-sm text-[var(--color-text)]">
                Admin Console
              </span>
            </button>
          )}
        </div>
      </BottomSheet>
    </>
  );
}
