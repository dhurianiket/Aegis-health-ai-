import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';

interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

const FAQ_ITEMS: ReadonlyArray<FaqItem> = [
  {
    id: 'not-a-doctor',
    question: 'Is Aegis Health AI a doctor?',
    answer:
      'No. Aegis Health AI is an educational health-intelligence companion. It explains what each blood test measures in everyday language and creates a Doctor Visit Prep summary, but it never diagnoses conditions or prescribes medicines. Always consult a qualified doctor.',
  },
  {
    id: 'really-free',
    question: 'Is it really free?',
    answer:
      'Yes. Aegis Health AI is 100% free (₹0) for individuals and families — with no credit card required and no paywall blocking your report explanations, trends, or Doctor Visit Prep summaries.',
  },
  {
    id: 'which-labs',
    question: 'Which pathology labs and report formats work?',
    answer:
      'You can upload digital PDFs or clear phone photos from Thyrocare, Dr. Lal PathLabs, Metropolis, Apollo Diagnostics, SRL / Agilus, hospital labs, and local neighbourhood diagnostic centres.',
  },
  {
    id: 'languages',
    question: 'Can my parents read or listen in Hindi or Marathi?',
    answer:
      'Yes. You can switch explanations and spoken voice playback between Indian English, Hindi (हिन्दी), and Marathi (मराठी) so parents and elders can follow along comfortably.',
  },
  {
    id: 'who-sees',
    question: 'Who can see my uploaded health reports?',
    answer:
      'Only you, inside your signed-in private account. We do not sell health records to insurance companies, pharmaceutical marketers, or advertisers.',
  },
  {
    id: 'family-profiles',
    question: 'Can I keep reports for my parents in the same account?',
    answer:
      'Yes. You can create separate profiles for yourself, your parents, or family members so each person has their own clean timeline and Doctor Visit Prep notes.',
  },
  {
    id: 'try-without-signup',
    question: 'Do I have to create an account just to see how it works?',
    answer:
      'No. You can explore the interactive 3D body, organ facts, quiz, and sample blood report right here on this page with zero sign-up. You only sign in when you are ready to save and analyze your own reports.',
  },
  {
    id: 'scans-and-breathing',
    question: 'Can I check X-rays, skin photos, or breathing/cough audio?',
    answer:
      'Yes. Inside Scan AI and the Pulmonologist Guide, Aegis runs dedicated Google HAI-DEF visual triage (MedSigLIP-448 + MedGemma 2 26B-A4B) and HeAR respiratory acoustic wellness checks (paired with your local AQI) to help you prepare clear questions for your specialist — always educational and non-diagnostic.',
  },
  {
    id: 'medicine-safety',
    question: 'Can Aegis check drug interactions and kidney/liver medicine safety?',
    answer:
      'Yes. Inside Pharmacy, Aegis pairs deterministic RxNorm and renal/hepatic drug–lab rules with Google HAI-DEF TxGemma 9B pharmacology & ADME checks to highlight potential enzyme (CYP450) overlaps, meal/chai spacing, and kidney or liver questions to discuss with your doctor — never advising you to start, stop, or alter doses.',
  },
  {
    id: 'ambient-scribe',
    question: 'Can Aegis summarize my Hindi, Marathi, or Hinglish doctor visit?',
    answer:
      'Yes. Our Ambient Doctor Visit Scribe transcribes Hindi, Marathi, Hinglish, or English consultations into clean, structured follow-up notes and medication checklists you can save or share with family.',
  },
  {
    id: 'delete-data',
    question: 'Can I delete my reports or account later?',
    answer:
      'Yes. You stay in complete control and can delete individual reports or permanently remove your entire account from Settings at any time.',
  },
];

export const Faq: React.FC = () => {
  const [openId, setOpenId] = useState<string | null>(FAQ_ITEMS[0].id);

  return (
    <section id="faq" className="py-12 sm:py-18 px-6">
      <div className="max-w-4xl mx-auto">
        <div className="mb-8">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-sky-300 mb-2">
            Common questions
          </p>
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
            Clear answers{' '}
            <span className="aegis-aurora-text">before you upload anything.</span>
          </h2>
        </div>

        <div className="divide-y divide-white/10 aegis-hairline-surface rounded-[26px] overflow-hidden">
          {FAQ_ITEMS.map((item) => {
            const isOpen = openId === item.id;
            const panelId = `faq-panel-${item.id}`;
            return (
              <div key={item.id}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpenId(isOpen ? null : item.id)}
                  className="w-full px-6 py-4.5 flex items-center justify-between gap-4 text-left hover:bg-white/[0.03] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-400"
                >
                  <span className="text-sm sm:text-base font-semibold text-white">
                    {item.question}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-sky-300 shrink-0 transition-transform duration-200 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div id={panelId} className="px-6 pb-5 pt-0.5 text-sm text-slate-300 leading-relaxed">
                    {item.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default Faq;
