import React, { useState } from 'react';
import { Check, Share2 } from 'lucide-react';
import { trackLandingEvent } from '../../lib/landingAnalytics';

export interface ShareInsightButtonProps {
  title: string;
  summary: string;
  sourceLabel?: string;
  shareContext: string;
  className?: string;
}

/**
 * One-tap family share helper tailored for Indian households (WhatsApp + native Web Share / copy fallback).
 * Shares only educational sample insights — zero personal health records or PII.
 */
export const ShareInsightButton: React.FC<ShareInsightButtonProps> = ({
  title,
  summary,
  sourceLabel,
  shareContext,
  className = '',
}) => {
  const [copied, setCopied] = useState(false);

  const handleShare = async () => {
    trackLandingEvent('share_click', { context: shareContext });

    const lines = [
      `*${title}*`,
      summary,
      sourceLabel ? `Source: ${sourceLabel}` : '',
      'Explore the interactive 3D body & free plain-English lab explainer at https://aegishealthai.co.in/',
    ].filter(Boolean);
    const message = lines.join('\n\n');

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Aegis Health AI — ${title}`,
          text: message,
          url: 'https://aegishealthai.co.in/',
        });
        return;
      } catch {
        // User cancelled or share unsupported; fall back to WhatsApp URL
      }
    }

    if (typeof window !== 'undefined') {
      const waUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
      const popup = window.open(waUrl, '_blank', 'noopener,noreferrer');
      if (!popup && navigator.clipboard) {
        try {
          await navigator.clipboard.writeText(message);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 2200);
        } catch {
          // ignore clipboard errors
        }
      }
    }
  };

  return (
    <button
      type="button"
      onClick={handleShare}
      className={`inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/12 hover:bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${className}`}
    >
      {copied ? (
        <>
          <Check className="w-3.5 h-3.5 text-emerald-300" />
          <span>Copied for family</span>
        </>
      ) : (
        <>
          <Share2 className="w-3.5 h-3.5 text-emerald-300" />
          <span>Share on WhatsApp</span>
        </>
      )}
    </button>
  );
};

export default ShareInsightButton;
