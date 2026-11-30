import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Square, Stethoscope, Volume2 } from 'lucide-react';
import {
  ATLAS_LANGUAGES,
  BODY_ATLAS_MARKERS,
  buildSpokenExplanation,
  type AtlasLanguage,
  type BodyAtlasMarker,
} from './bodyAtlasData';

export interface HeroReportExplainerProps {
  activeMarker: BodyAtlasMarker;
  onSelectMarker: (markerId: BodyAtlasMarker['id']) => void;
  language: AtlasLanguage;
  onSelectLanguage: (lang: AtlasLanguage) => void;
}

export const HeroReportExplainer: React.FC<HeroReportExplainerProps> = ({
  activeMarker,
  onSelectMarker,
  language,
  onSelectLanguage,
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioStatusNote, setAudioStatusNote] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rowRefs = useRef<Array<HTMLButtonElement | null>>([]);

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
        // ignore speech synthesis cancellation errors in unsupported browsers
      }
    }
    setIsPlaying(false);
    setAudioStatusNote(null);
  }, []);

  // Stop any playing clip if the user changes marker or language, or on unmount
  useEffect(() => {
    stopAudio();
    return () => {
      stopAudio();
    };
  }, [activeMarker.id, language, stopAudio]);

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
      onSelectMarker(target.id);
      rowRefs.current[nextIdx]?.focus();
    }
  };

  const localized = activeMarker.copy[language];
  const activeLangMeta = ATLAS_LANGUAGES.find((l) => l.code === language) ?? ATLAS_LANGUAGES[0];
  const isAttention = activeMarker.status === 'attention';

  return (
    <div className="aegis-hairline-surface rounded-[28px] p-4 sm:p-5 flex flex-col justify-between gap-3.5 h-full">
      {/* Header: sample disclaimer + language selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-white">Tap a test result</p>
          <p className="text-xs text-slate-400">Sample report — not a real patient</p>
        </div>

        <div
          role="group"
          aria-label="Choose explanation language"
          className="inline-flex items-center rounded-full bg-[#040B16]/85 border border-white/10 p-1"
        >
          {ATLAS_LANGUAGES.map((opt) => {
            const active = opt.code === language;
            return (
              <button
                key={opt.code}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectLanguage(opt.code)}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${
                  active
                    ? 'bg-teal-400/20 text-teal-200 border border-teal-400/35'
                    : 'text-slate-300 hover:text-white border border-transparent'
                }`}
              >
                {opt.nativeLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive sample blood report rows */}
      <div
        role="radiogroup"
        aria-label="Sample blood report results"
        className="space-y-1.5"
      >
        {BODY_ATLAS_MARKERS.map((marker, idx) => {
          const isSelected = marker.id === activeMarker.id;
          const markerAttention = marker.status === 'attention';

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
              onClick={() => onSelectMarker(marker.id)}
              onKeyDown={(e) => handleRowKeyDown(e, idx)}
              className={`w-full text-left rounded-2xl px-3.5 py-2 border transition-[background-color,border-color,transform] duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 flex items-center justify-between gap-3 ${
                isSelected
                  ? markerAttention
                    ? 'bg-amber-500/[0.09] border-amber-400/40'
                    : 'bg-teal-500/[0.10] border-teal-400/40'
                  : 'bg-white/[0.025] border-white/[0.07] hover:bg-white/[0.05] hover:border-white/[0.14]'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2 w-2 rounded-full shrink-0 ${
                      markerAttention ? 'bg-amber-400' : 'bg-teal-400'
                    }`}
                  />
                  <span className="text-sm font-semibold text-white truncate">
                    {marker.label}
                  </span>
                </div>
                <p className="text-xs text-slate-400 pl-4 truncate">{marker.shortTag}</p>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <div className="text-right">
                  <div className="text-sm font-semibold text-white tabular-nums">
                    {marker.value}
                  </div>
                  <div className="text-[11px] text-slate-400 tabular-nums">
                    Usual: {marker.range}
                  </div>
                </div>
                <span
                  className={`hidden sm:inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium border ${
                    markerAttention
                      ? 'bg-amber-500/12 text-amber-200 border-amber-400/30'
                      : 'bg-teal-500/12 text-teal-200 border-teal-400/30'
                  }`}
                >
                  {marker.statusLabel}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Plain-language explanation card */}
      <div
        aria-live="polite"
        className={`rounded-2xl p-3.5 sm:p-4 border ${
          isAttention
            ? 'bg-amber-500/[0.05] border-amber-400/25'
            : 'bg-teal-500/[0.05] border-teal-400/25'
        }`}
      >
        <div className="flex items-start justify-between gap-3 mb-2">
          <div>
            <p
              className={`text-xs font-semibold ${
                isAttention ? 'text-amber-300' : 'text-teal-300'
              }`}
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
                ? 'bg-teal-400 text-[#040B16] border-teal-300'
                : 'bg-white/[0.07] hover:bg-white/[0.12] text-white border-white/15'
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

        <div className="mt-3 pt-3 border-t border-white/10 flex items-start gap-2">
          <Stethoscope className="w-4 h-4 text-teal-300 shrink-0 mt-0.5" />
          <p className="text-xs text-slate-300 leading-relaxed">{localized.askDoctor}</p>
        </div>

        {audioStatusNote && (
          <p className="mt-2 text-[11px] text-amber-200">{audioStatusNote}</p>
        )}
      </div>
    </div>
  );
};

export default HeroReportExplainer;
