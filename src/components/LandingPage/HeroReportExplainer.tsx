import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ExternalLink,
  FileText,
  HeartPulse,
  HelpCircle,
  RefreshCw,
  Sparkles,
  Square,
  Stethoscope,
  Volume2,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ATLAS_LANGUAGES,
  BODY_ATLAS_MARKERS,
  buildSpokenExplanation,
  type AtlasLanguage,
  type BodyAtlasMarker,
} from './bodyAtlasData';
import {
  HEALTH_IQ_QUIZ,
  getOrganKnowledgeByMarkerId,
} from './organKnowledge';
import { ShareInsightButton } from './ShareInsightButton';
import { trackLandingEvent } from '../../lib/landingAnalytics';

export type TwinLabMode = 'report' | 'explore' | 'quiz';

export interface HeroReportExplainerProps {
  activeMarker: BodyAtlasMarker;
  onSelectMarker: (markerId: BodyAtlasMarker['id']) => void;
  language: AtlasLanguage;
  onSelectLanguage: (lang: AtlasLanguage) => void;
  heartRateBpm?: number;
  onHeartRateChange?: (bpm: number) => void;
}

const MODE_TABS: ReadonlyArray<{
  id: TwinLabMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'report', label: 'Sample Report', icon: FileText },
  { id: 'explore', label: 'Organ Facts', icon: BookOpen },
  { id: 'quiz', label: '30s Quiz', icon: HelpCircle },
];

export const HeroReportExplainer: React.FC<HeroReportExplainerProps> = ({
  activeMarker,
  onSelectMarker,
  language,
  onSelectLanguage,
  heartRateBpm = 72,
  onHeartRateChange,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [mode, setMode] = useState<TwinLabMode>('report');
  const [factIndex, setFactIndex] = useState(0);
  const [quizIndex, setQuizIndex] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<BodyAtlasMarker['id'] | null>(null);
  const [quizScore, setQuizScore] = useState(0);
  const [quizFinished, setQuizFinished] = useState(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [audioStatusNote, setAudioStatusNote] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rowRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    setFactIndex(0);
  }, [activeMarker.id]);

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore unsupported browser errors
      }
    }
    setIsPlaying(false);
    setAudioStatusNote(null);
  }, []);

  useEffect(() => {
    stopAudio();
    return () => {
      stopAudio();
    };
  }, [activeMarker.id, language, mode, stopAudio]);

  const speakWithBrowserFallback = useCallback(
    (marker: BodyAtlasMarker, lang: AtlasLanguage) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setIsPlaying(false);
        setAudioStatusNote('Audio preview is unavailable in this browser.');
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const langMeta = ATLAS_LANGUAGES.find((l) => l.code === lang) ?? ATLAS_LANGUAGES[0];
        const utterance = new SpeechSynthesisUtterance(buildSpokenExplanation(marker, lang));
        utterance.lang = langMeta.speechLang;
        utterance.rate = 0.96;
        utterance.onend = () => setIsPlaying(false);
        utterance.onerror = () => setIsPlaying(false);
        setIsPlaying(true);
        window.speechSynthesis.speak(utterance);
      } catch {
        setIsPlaying(false);
        setAudioStatusNote('Audio preview is unavailable in this browser.');
      }
    },
    [],
  );

  const handleToggleAudio = useCallback(() => {
    if (isPlaying) {
      stopAudio();
      return;
    }

    trackLandingEvent('listen_click', { marker: activeMarker.id, language });
    setAudioStatusNote(null);
    const clipUrl = activeMarker.audioSrc[language];

    if (typeof Audio === 'undefined') {
      speakWithBrowserFallback(activeMarker, language);
      return;
    }

    try {
      const audio = new Audio(clipUrl);
      audioRef.current = audio;
      setIsPlaying(true);

      audio.onended = () => {
        setIsPlaying(false);
        audioRef.current = null;
      };
      audio.onerror = () => {
        audioRef.current = null;
        speakWithBrowserFallback(activeMarker, language);
      };

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          audioRef.current = null;
          speakWithBrowserFallback(activeMarker, language);
        });
      }
    } catch {
      speakWithBrowserFallback(activeMarker, language);
    }
  }, [isPlaying, stopAudio, activeMarker, language, speakWithBrowserFallback]);

  const handleRowKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    const count = BODY_ATLAS_MARKERS.length;
    let nextIdx: number | null = null;

    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      nextIdx = (idx + 1) % count;
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      nextIdx = (idx - 1 + count) % count;
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = count - 1;
    }

    if (nextIdx !== null) {
      e.preventDefault();
      const target = BODY_ATLAS_MARKERS[nextIdx];
      trackLandingEvent('marker_click', { marker: target.id, source: 'keyboard' });
      onSelectMarker(target.id);
      rowRefs.current[nextIdx]?.focus();
    }
  };

  const handleSwitchMode = (nextMode: TwinLabMode) => {
    setMode(nextMode);
    trackLandingEvent('mode_switch', { mode: nextMode });
    if (nextMode === 'explore') {
      trackLandingEvent('organ_fact_open', { marker: activeMarker.id });
    }
  };

  const handleAnswerQuiz = (choiceId: BodyAtlasMarker['id']) => {
    if (selectedAnswer !== null) return;
    const currentQ = HEALTH_IQ_QUIZ[quizIndex];
    setSelectedAnswer(choiceId);
    onSelectMarker(currentQ.targetMarkerId);
    if (choiceId === currentQ.targetMarkerId) {
      setQuizScore((s) => s + 1);
    }
  };

  const handleNextQuizQuestion = () => {
    if (quizIndex + 1 < HEALTH_IQ_QUIZ.length) {
      setQuizIndex((idx) => idx + 1);
      setSelectedAnswer(null);
    } else {
      setQuizFinished(true);
      trackLandingEvent('quiz_complete', { score: quizScore, total: HEALTH_IQ_QUIZ.length });
    }
  };

  const handleRestartQuiz = () => {
    setQuizIndex(0);
    setSelectedAnswer(null);
    setQuizScore(0);
    setQuizFinished(false);
  };

  const localized = activeMarker.copy[language];
  const knowledge = getOrganKnowledgeByMarkerId(activeMarker.id);
  const activeLangMeta = ATLAS_LANGUAGES.find((l) => l.code === language) ?? ATLAS_LANGUAGES[0];
  const isAttention = activeMarker.status === 'attention';
  const currentFact = knowledge.facts[factIndex % knowledge.facts.length];
  const currentQuiz = HEALTH_IQ_QUIZ[quizIndex];

  return (
    <div className="aegis-hairline-surface aegis-conic-border rounded-[28px] p-4 sm:p-6 flex flex-col justify-between gap-4 h-full">
      {/* Top Bar: Interactive Mode Tabs + Language Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Digital Twin interactive modes"
          className="inline-flex items-center rounded-full bg-[#050B1F]/90 border border-white/12 p-1"
        >
          {MODE_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = tab.id === mode;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSwitchMode(tab.id)}
                className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${
                  active ? 'text-[#050B1F]' : 'text-slate-300 hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={prefersReducedMotion ? undefined : 'twin-lab-active-tab'}
                    transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                    className="absolute inset-0 rounded-full bg-gradient-to-r from-teal-300 via-sky-300 to-indigo-300"
                  />
                )}
                <Icon className="relative z-10 w-3.5 h-3.5" />
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div
          role="group"
          aria-label="Choose explanation language"
          className="inline-flex items-center rounded-full bg-[#050B1F]/90 border border-white/12 p-1"
        >
          {ATLAS_LANGUAGES.map((opt) => {
            const active = opt.code === language;
            return (
              <button
                key={opt.code}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectLanguage(opt.code)}
                className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${
                  active
                    ? 'bg-sky-400/20 text-sky-200 border border-sky-400/40'
                    : 'text-slate-300 hover:text-white border border-transparent'
                }`}
              >
                {opt.nativeLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* ─── MODE 1: SAMPLE BLOOD REPORT ─── */}
      {mode === 'report' && (
        <>
          <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
            <span className="font-medium text-white">Tap a test result to inspect on the 3D body</span>
            <span className="text-slate-400">Sample report — not a real patient</span>
          </div>

          <div
            role="radiogroup"
            aria-label="Sample blood report results"
            className="space-y-1.5"
          >
            {BODY_ATLAS_MARKERS.map((marker, idx) => {
              const isSelected = marker.id === activeMarker.id;
              const markerAttention = marker.status === 'attention';
              const mk = getOrganKnowledgeByMarkerId(marker.id);

              return (
                <button
                  key={marker.id}
                  ref={(el) => {
                    rowRefs.current[idx] = el;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  tabIndex={isSelected ? 0 : -1}
                  onClick={() => {
                    trackLandingEvent('marker_click', { marker: marker.id, source: 'row' });
                    onSelectMarker(marker.id);
                  }}
                  onKeyDown={(e) => handleRowKeyDown(e, idx)}
                  className={`w-full text-left rounded-2xl px-3.5 py-2.5 border transition-[background-color,border-color,transform] duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 flex items-center justify-between gap-3 ${
                    isSelected
                      ? 'bg-gradient-to-r from-[#122552]/95 via-[#0E1E44]/90 to-[#0B1738]/95 border-sky-400/45 shadow-[0_0_24px_-8px_rgba(56,189,248,0.45)]'
                      : 'bg-white/[0.03] border-white/[0.08] hover:bg-white/[0.06] hover:border-white/[0.18]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{
                          backgroundColor: mk.accentHex,
                          boxShadow: isSelected ? `0 0 10px ${mk.accentHex}` : undefined,
                        }}
                      />
                      <span className="text-sm font-semibold text-white truncate">
                        {marker.label}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300/80 pl-4.5 truncate">{marker.shortTag}</p>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <div className="text-right">
                      <div className="text-sm font-bold text-white tabular-nums">
                        {marker.value}
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        Usual: {marker.range}
                      </div>
                    </div>
                    <span
                      className={`hidden sm:inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                        markerAttention
                          ? 'bg-amber-500/15 text-amber-200 border-amber-400/35'
                          : 'bg-emerald-500/15 text-emerald-200 border-emerald-400/35'
                      }`}
                    >
                      {marker.statusLabel}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <div
            aria-live="polite"
            className={`rounded-2xl p-4 border ${
              isAttention
                ? 'bg-gradient-to-br from-amber-500/[0.09] via-[#0B1836]/90 to-[#07112B]/90 border-amber-400/30'
                : 'bg-gradient-to-br from-teal-500/[0.09] via-[#0B1836]/90 to-[#07112B]/90 border-teal-400/30'
            }`}
          >
            <div className="flex items-start justify-between gap-3 mb-2">
              <div>
                <p
                  className="text-xs font-semibold"
                  style={{ color: knowledge.accentHex }}
                >
                  {localized.organTitle} · {activeMarker.value}
                </p>
                <h3 className="text-base font-bold text-white mt-0.5">{localized.headline}</h3>
              </div>

              <button
                type="button"
                onClick={handleToggleAudio}
                aria-label={
                  isPlaying
                    ? `Stop ${activeLangMeta.label} voice explanation`
                    : `Listen to explanation in ${activeLangMeta.label}`
                }
                className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${
                  isPlaying
                    ? 'bg-gradient-to-r from-teal-300 to-sky-300 text-[#050B1F] border-teal-200'
                    : 'bg-white/[0.09] hover:bg-white/[0.15] text-white border-white/20'
                }`}
              >
                {isPlaying ? (
                  <>
                    <Square className="w-3 h-3 fill-current" />
                    <span>Stop</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-teal-300" />
                    <span>Listen</span>
                  </>
                )}
              </button>
            </div>

            <p className="text-sm text-slate-200 leading-relaxed">{localized.plainSummary}</p>

            <div className="mt-3 pt-3 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2">
                <Stethoscope className="w-4 h-4 text-teal-300 shrink-0 mt-0.5" />
                <p className="text-xs text-slate-300 leading-relaxed">{localized.askDoctor}</p>
              </div>
              <ShareInsightButton
                title={`${activeMarker.label} (${activeMarker.value}) — ${localized.organTitle}`}
                summary={localized.plainSummary}
                sourceLabel={knowledge.source.label}
                shareContext={`report_${activeMarker.id}_${language}`}
                className="shrink-0 self-start sm:self-center"
              />
            </div>

            {audioStatusNote && (
              <p className="mt-2 text-[11px] text-amber-200">{audioStatusNote}</p>
            )}
          </div>
        </>
      )}

      {/* ─── MODE 2: INTERACTIVE ORGAN KNOWLEDGE & FACTS ─── */}
      {mode === 'explore' && (
        <div className="space-y-4 flex-1 flex flex-col justify-between" aria-live="polite">
          {/* Organ Selector Pills */}
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Select organ to learn facts">
            {BODY_ATLAS_MARKERS.map((marker) => {
              const mk = getOrganKnowledgeByMarkerId(marker.id);
              const active = marker.id === activeMarker.id;
              return (
                <button
                  key={marker.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    trackLandingEvent('organ_fact_open', { marker: marker.id });
                    onSelectMarker(marker.id);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${
                    active
                      ? 'bg-[#122654] text-white border-sky-400/50 shadow-[0_0_20px_-6px_rgba(56,189,248,0.5)]'
                      : 'bg-white/[0.04] text-slate-300 border-white/10 hover:text-white hover:border-white/20'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: mk.accentHex }}
                  />
                  <span>{mk.organName[language]}</span>
                </button>
              );
            })}
          </div>

          {/* Organ What-It-Does + Rotating Fact Card */}
          <div className="rounded-2xl bg-[#081434]/90 border border-white/12 p-4 space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${knowledge.badgeClasses}`}>
                  <Sparkles className="w-3 h-3" />
                  Did you know?
                </span>
                <h3 className="text-lg font-bold text-white mt-2">
                  {knowledge.organName[language]}
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setFactIndex((i) => (i + 1) % knowledge.facts.length)}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 px-3 py-1 text-xs font-medium text-sky-200 transition-colors duration-150"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Next fact ({(factIndex % knowledge.facts.length) + 1}/{knowledge.facts.length})</span>
              </button>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              <strong className="text-white">What it does: </strong>
              {knowledge.whatItDoes[language]}
            </p>

            <div className="rounded-xl bg-gradient-to-r from-indigo-500/12 via-sky-500/10 to-teal-500/12 border border-sky-400/25 p-3.5">
              <p className="text-sm font-medium text-white leading-relaxed">
                {currentFact[language]}
              </p>
              <a
                href={knowledge.source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1 text-[11px] text-sky-300 hover:text-sky-200 underline underline-offset-2"
              >
                <span>Reference: {knowledge.source.label}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            {/* NIH Human Reference Atlas Microscopic Tissue Unit (FTU) Insight */}
            <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3 flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono uppercase tracking-wider text-teal-300 font-semibold">
                  Microscopic Tissue Unit (NIH HRA)
                </span>
                <span className="text-[11px] font-semibold text-white">
                  {knowledge.ftu.name}
                </span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {knowledge.ftu.detail[language]}
              </p>
            </div>

            {/* Related blood tests & lifestyle factors */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Related blood tests
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {knowledge.relatedTests.map((t) => (
                    <span
                      key={t}
                      className="rounded-full bg-teal-500/12 border border-teal-400/25 px-2.5 py-0.5 text-[11px] text-teal-200 font-medium"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  What affects it
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {knowledge.whatAffectsIt[language].map((factor) => (
                    <span
                      key={factor}
                      className="rounded-full bg-white/[0.05] border border-white/10 px-2.5 py-0.5 text-[11px] text-slate-200"
                    >
                      {factor}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Heart Rate Simulator + Share */}
          <div className="rounded-2xl bg-[#07122F]/90 border border-white/10 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-1 min-w-[200px]">
              <HeartPulse className="w-4 h-4 text-rose-400 shrink-0" />
              <div className="flex-1">
                <div className="flex items-center justify-between text-xs mb-1">
                  <label htmlFor="twin-bpm-slider" className="text-slate-200 font-medium">
                    Live 3D Heartbeat Speed
                  </label>
                  <span className="font-mono font-bold text-rose-300 tabular-nums">{heartRateBpm} bpm</span>
                </div>
                <input
                  id="twin-bpm-slider"
                  type="range"
                  min={52}
                  max={120}
                  value={heartRateBpm}
                  onChange={(e) => onHeartRateChange?.(Number(e.target.value))}
                  className="w-full accent-rose-400 cursor-pointer"
                />
              </div>
            </div>
            <ShareInsightButton
              title={`Did you know? (${knowledge.organName[language]})`}
              summary={currentFact[language]}
              sourceLabel={knowledge.source.label}
              shareContext={`fact_${activeMarker.id}_${language}`}
            />
          </div>
        </div>
      )}

      {/* ─── MODE 3: 30-SECOND HEALTH IQ MINI-QUIZ ─── */}
      {mode === 'quiz' && (
        <div className="space-y-4 flex-1 flex flex-col justify-between" aria-live="polite">
          {!quizFinished ? (
            <>
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-indigo-300">
                  Question {quizIndex + 1} of {HEALTH_IQ_QUIZ.length}
                </span>
                <span className="text-slate-400 tabular-nums">Score: {quizScore}</span>
              </div>

              <div className="rounded-2xl bg-[#081434]/90 border border-white/12 p-5 space-y-4">
                <h3 className="text-base sm:text-lg font-bold text-white leading-snug">
                  {currentQuiz.question}
                </h3>

                <div className="space-y-2">
                  {currentQuiz.options.map((opt) => {
                    const isPicked = selectedAnswer === opt.id;
                    const isCorrect = opt.id === currentQuiz.targetMarkerId;
                    const showResult = selectedAnswer !== null;

                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={showResult}
                        onClick={() => handleAnswerQuiz(opt.id)}
                        className={`w-full text-left rounded-xl px-4 py-3 text-sm font-medium border transition-colors duration-150 flex items-center justify-between gap-2 ${
                          showResult
                            ? isCorrect
                              ? 'bg-emerald-500/18 border-emerald-400/50 text-emerald-100'
                              : isPicked
                                ? 'bg-rose-500/18 border-rose-400/45 text-rose-100'
                                : 'bg-white/[0.02] border-white/[0.06] text-slate-400'
                            : 'bg-white/[0.04] border-white/12 text-slate-100 hover:bg-indigo-500/15 hover:border-indigo-400/40'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {showResult && isCorrect && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {selectedAnswer !== null && (
                  <div className="rounded-xl bg-teal-500/10 border border-teal-400/30 p-3.5 space-y-2.5">
                    <p className="text-xs text-slate-200 leading-relaxed">
                      {currentQuiz.explanation}
                    </p>
                    <button
                      type="button"
                      onClick={handleNextQuizQuestion}
                      className="rounded-full bg-gradient-to-r from-teal-400 to-sky-400 text-[#050B1F] font-bold text-xs px-4 py-1.5"
                    >
                      {quizIndex + 1 < HEALTH_IQ_QUIZ.length ? 'Next question →' : 'See my score →'}
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="rounded-2xl bg-gradient-to-br from-indigo-500/15 via-[#09163A] to-teal-500/15 border border-teal-400/35 p-6 text-center space-y-4 my-auto">
              <div className="mx-auto h-12 w-12 rounded-2xl bg-teal-400/20 border border-teal-300/40 flex items-center justify-center text-teal-300">
                <Sparkles className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-teal-300">
                  Blood Report IQ Complete
                </p>
                <h3 className="text-2xl font-bold text-white mt-1 tabular-nums">
                  You scored {quizScore} / {HEALTH_IQ_QUIZ.length}
                </h3>
                <p className="text-sm text-slate-300 mt-1.5">
                  Every organ on the 3D body connects directly to everyday blood tests you can upload free in Aegis.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <ShareInsightButton
                  title={`I scored ${quizScore}/${HEALTH_IQ_QUIZ.length} on the Aegis 3D Blood Report Quiz`}
                  summary="Test your family's blood report IQ on an interactive 3D human body in English, Hindi, or Marathi."
                  shareContext={`quiz_${quizScore}_of_${HEALTH_IQ_QUIZ.length}`}
                />
                <button
                  type="button"
                  onClick={handleRestartQuiz}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] hover:bg-white/[0.12] px-4 py-1.5 text-xs font-semibold text-white"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Play again</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default HeroReportExplainer;
