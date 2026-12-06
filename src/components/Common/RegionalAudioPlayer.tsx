import React, { useState, useEffect } from 'react';
import { Volume2, Play, Pause, Square, Globe, Download, Loader2 } from 'lucide-react';
import {
  regionalVoiceService,
  INDIAN_LANGUAGES,
  type AudioPlaybackSource,
} from '../../services/ai/regionalVoiceService';
import { trackEvent } from '../../utils/analytics';

interface RegionalAudioPlayerProps {
  textToNarrate: string;
  title?: string;
  className?: string;
  downloadFileName?: string;
}

export const RegionalAudioPlayer: React.FC<RegionalAudioPlayerProps> = ({
  textToNarrate,
  title = 'Clinical Audio Summary',
  className = '',
  downloadFileName = 'aegis-report-brief.mp3',
}) => {
  const [selectedLang, setSelectedLang] = useState<string>('en-IN');
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1.0);
  const [progress, setProgress] = useState<number>(0);
  const [audioSource, setAudioSource] = useState<AudioPlaybackSource | null>(null);
  const [downloadingMp3, setDownloadingMp3] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      regionalVoiceService.stop();
    };
  }, []);

  const handlePlayPause = () => {
    if (!textToNarrate) return;

    if (isPlaying && !isPaused) {
      regionalVoiceService.pause();
      setIsPaused(true);
    } else if (isPlaying && isPaused) {
      regionalVoiceService.resume();
      setIsPaused(false);
    } else {
      setIsPlaying(true);
      setIsPaused(false);
      setProgress(0);

      regionalVoiceService.speakText(
        textToNarrate,
        selectedLang,
        playbackRate,
        (pct) => setProgress(pct),
        () => {
          setIsPlaying(false);
          setIsPaused(false);
          setProgress(100);
        },
        () => {
          setIsPlaying(false);
          setIsPaused(false);
        },
        (source) => {
          setAudioSource(source);
        }
      );
    }
  };

  const handleStop = () => {
    regionalVoiceService.stop();
    setIsPlaying(false);
    setIsPaused(false);
    setProgress(0);
    setAudioSource(null);
  };

  const handleRateToggle = () => {
    const nextRates = [1.0, 1.25, 1.5];
    const nextIdx = (nextRates.indexOf(playbackRate) + 1) % nextRates.length;
    const newRate = nextRates[nextIdx];
    setPlaybackRate(newRate);
    if (isPlaying) {
      handleStop();
    }
  };

  const currentLangObj = INDIAN_LANGUAGES.find((l) => l.code === selectedLang) || INDIAN_LANGUAGES[0];

  return (
    <div
      className={`bg-slate-900/90 dark:bg-slate-900/95 backdrop-blur-2xl border border-teal-500/30 rounded-3xl p-4 md:p-5 shadow-xl ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-teal-500/20 text-teal-400 border border-teal-500/30">
            <Volume2 className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-white tracking-wide flex items-center gap-1.5">
              {title}
              <span className="px-2 py-0.5 rounded-full bg-teal-500/10 border border-teal-500/30 text-teal-300 font-mono text-[10px] font-semibold">
                {audioSource === 'cloud' ? 'Cloud HD' : audioSource === 'browser' ? 'Device Voice' : '10+ Languages'}
              </span>
            </h4>
            <p className="text-[11px] text-slate-400 font-light">
              Narrating in <span className="text-teal-300 font-semibold">{currentLangObj.name} ({currentLangObj.nativeName})</span>
            </p>
          </div>
        </div>

        {/* Language Picker Dropdown */}
        <div className="flex items-center gap-2">
          <Globe className="w-3.5 h-3.5 text-teal-400 shrink-0" />
          <select
            value={selectedLang}
            onChange={(e) => {
              setSelectedLang(e.target.value);
              if (isPlaying) handleStop();
            }}
            className="bg-slate-950 border border-white/15 text-slate-200 text-xs rounded-xl px-3 py-1.5 font-medium focus:outline-none focus:border-teal-400 cursor-pointer"
          >
            {INDIAN_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.flag} {lang.name} — {lang.nativeName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Control Bar & Progress */}
      <div className="bg-slate-950/80 rounded-2xl p-3 border border-white/10 flex items-center gap-3">
        <button
          onClick={handlePlayPause}
          aria-label={isPlaying && !isPaused ? "Pause playback" : "Start playback"}
          className="p-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-400 hover:to-emerald-500 text-slate-950 font-extrabold transition-all shadow-md active:scale-95 cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
        >
          {isPlaying && !isPaused ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
        </button>

        {isPlaying && (
          <button
            onClick={handleStop}
            aria-label="Stop playback"
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-rose-400 transition-colors border border-white/10 shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
            title="Stop Playback"
          >
            <Square className="w-3.5 h-3.5" />
          </button>
        )}

        {/* Progress Bar */}
        <div className="flex-1 space-y-1">
          <div className="flex justify-between text-[10px] text-slate-400 font-mono">
            <span>{isPlaying ? (isPaused ? 'PAUSED' : 'PLAYING') : 'READY'}</span>
            <span>{progress}%</span>
          </div>
          <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-teal-400 to-emerald-400 transition-all duration-200"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        {/* Speed Toggle Button */}
        <button
          type="button"
          onClick={handleRateToggle}
          aria-label={`Change playback speed, current is ${playbackRate}x`}
          className="px-2.5 py-1.5 min-h-[36px] rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-mono font-bold text-teal-300 transition-colors shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
          title="Playback Speed"
        >
          {playbackRate}x
        </button>

        {/* Download WhatsApp MP3 Voice Note Button */}
        <button
          type="button"
          disabled={downloadingMp3 || !textToNarrate}
          onClick={async () => {
            setDownloadingMp3(true);
            setDownloadError(null);
            try {
              await regionalVoiceService.downloadCloudAudioMp3(
                textToNarrate,
                selectedLang,
                playbackRate,
                downloadFileName,
              );
              trackEvent('audio_brief_downloaded', 'ClinicalAudio', selectedLang);
            } catch (err) {
              setDownloadError(
                err instanceof Error
                  ? err.message
                  : 'Sign in to download Cloud HD MP3 voice notes for WhatsApp.',
              );
            } finally {
              setDownloadingMp3(false);
            }
          }}
          aria-label="Download MP3 voice brief for WhatsApp or family"
          title="Download Cloud HD MP3 for WhatsApp"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-[11px] font-bold text-emerald-300 disabled:opacity-50 transition-colors shrink-0 cursor-pointer"
        >
          {downloadingMp3 ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Download className="w-3.5 h-3.5" />
          )}
          <span className="hidden sm:inline">MP3</span>
        </button>
      </div>
      {downloadError && (
        <p className="mt-2 text-[11px] text-amber-300">{downloadError}</p>
      )}
    </div>
  );
};
