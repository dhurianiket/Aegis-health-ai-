import React from 'react';
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { render, screen, within, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LandingPage from '../LandingPage';
import { FOUNDER_MILESTONES } from '../FounderJourney';
import { STARTUP_PROGRAMS } from '../ProgramsShowcase';

vi.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({
    user: null,
    signIn: vi.fn(),
    logOut: vi.fn(),
    loading: false,
    isSigningIn: false,
  }),
}));

vi.mock('../../../lib/firebase/config', () => ({
  db: {},
  auth: {},
  storage: {},
}));

describe('LandingPage v4 Aurora Digital Twin & Consumer Clarity', () => {
  const originalIntersectionObserver = global.IntersectionObserver;

  beforeAll(() => {
    global.IntersectionObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof IntersectionObserver;
  });

  afterAll(() => {
    global.IntersectionObserver = originalIntersectionObserver;
  });

  it('keeps the hero plain-English with zero technical jargon and provides >= 4 /dashboard CTAs', () => {
    const { container } = render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    );

    const hero = container.querySelector('#hero');
    expect(hero).not.toBeNull();
    const heroText = hero?.textContent ?? '';

    expect(heroText).toMatch(/Your blood report/i);
    expect(heroText).toMatch(/explained in plain words/i);
    expect(heroText).toMatch(/Sample report — not a real patient/i);
    expect(heroText).toMatch(/Doctor Visit Prep/i);

    // Readability guard: technical protocol jargon must stay out of the hero
    expect(heroText).not.toMatch(/\b(FHIR|ABDM|LOINC|SNOMED|asia-south1|Model Armor|HL7|SBAR)\b/i);

    // Unverified numeric claims must not appear anywhere on the page
    const fullText = container.textContent ?? '';
    expect(fullText).not.toMatch(/99\.4%|<\s*450\s*ms|100%\s*DPDP/i);

    // NIH CC BY 4.0 attribution must appear in footer
    expect(fullText).toMatch(/NIH Human Reference Atlas/i);
    expect(fullText).toMatch(/CC BY 4\.0/i);

    const dashboardLinks = container.querySelectorAll('a[href="/dashboard"]');
    expect(dashboardLinks.length).toBeGreaterThanOrEqual(4);
  });

  it('showcases all 4 startup programs with compliant non-endorsement wording', () => {
    const { container } = render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    );

    const fullText = container.textContent ?? '';
    expect(fullText).toMatch(/NVIDIA Inception/i);
    expect(fullText).toMatch(/Google for Startups/i);
    expect(fullText).toMatch(/AWS Activate/i);
    expect(fullText).toMatch(/Microsoft for Startups Founders Hub/i);

    // Guard against prohibited endorsement claims
    expect(fullText).not.toMatch(/backed by google|in partnership with/i);

    // Verified startup program acceptance dates (Microsoft kept year-only until email verified)
    expect(STARTUP_PROGRAMS.find((p) => p.id === 'nvidia')?.verifiedDate).toBe('Nov 2026');
    expect(STARTUP_PROGRAMS.find((p) => p.id === 'google')?.verifiedDate).toBe('Nov 2026');
    expect(STARTUP_PROGRAMS.find((p) => p.id === 'aws')?.verifiedDate).toBe('Jun 2026');
    expect(STARTUP_PROGRAMS.find((p) => p.id === 'microsoft')?.verifiedDate).toBe('2026');
  });

  it('shows Mumbai across Founder Journey & Footer, uses exact verified milestone dates, and strips private PII', () => {
    const { container } = render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    );

    const fullText = container.textContent ?? '';
    expect(fullText).toMatch(/Mumbai, Maharashtra, India/i);
    expect(fullText).not.toMatch(/Dombivli/i);
    // Never expose private phone number, flat/building street address, or billing receipt IDs
    expect(fullText).not.toMatch(/9969330257|padu niwas|ganesh nagar|4087070693|720327008/i);

    // Guard against unverified placeholder milestone dates and verify exact primary-record dates
    for (const m of FOUNDER_MILESTONES) {
      expect(m.date).not.toContain('????');
      expect(m.tag).not.toContain('????');
      expect(m.title).not.toContain('????');
      expect(m.detail).not.toContain('????');
    }
    expect(FOUNDER_MILESTONES.find((m) => m.id === 'founded')?.date).toBe('May 2026');
    expect(FOUNDER_MILESTONES.find((m) => m.id === 'msme')?.date).toBe('June 2026');
    expect(FOUNDER_MILESTONES.find((m) => m.id === 'programs')?.date).toBe('Nov 2026');
    expect(FOUNDER_MILESTONES.find((m) => m.id === 'platform')?.date).toBe('Nov 2026');
    const abdmMilestone = FOUNDER_MILESTONES.find((m) => /ABDM/i.test(m.title));
    expect(abdmMilestone?.date).toBe('In Progress');
  });

  it('switches sample blood report markers, languages (EN / HI / MR), Organ Facts, and 30s Quiz cleanly', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    );

    const radioGroup = screen.getByRole('radiogroup', { name: /Sample blood report results/i });
    const ldlOption = within(radioGroup).getByRole('radio', { name: /LDL Cholesterol/i });
    fireEvent.click(ldlOption);

    expect(ldlOption.getAttribute('aria-checked')).toBe('true');
    expect(screen.getAllByText(/Higher than the ideal target/i).length).toBeGreaterThanOrEqual(1);

    // Switch to Hindi
    const langGroup = screen.getByRole('group', { name: /Choose explanation language/i });
    fireEvent.click(within(langGroup).getByRole('button', { name: 'हिन्दी' }));
    expect(screen.getAllByText(/आदर्श स्तर से कुछ ज़्यादा/i).length).toBeGreaterThanOrEqual(1);

    // Switch to Marathi
    fireEvent.click(within(langGroup).getByRole('button', { name: 'मराठी' }));
    expect(screen.getAllByText(/आदर्श पातळीपेक्षा काहीसे जास्त/i).length).toBeGreaterThanOrEqual(1);

    // Switch back to English and verify keyboard radio navigation
    fireEvent.click(within(langGroup).getByRole('button', { name: 'English' }));
    fireEvent.keyDown(ldlOption, { key: 'ArrowDown' });
    const altOption = within(radioGroup).getByRole('radio', { name: /ALT \(SGPT\)/i });
    expect(altOption.getAttribute('aria-checked')).toBe('true');

    // Switch to Organ Facts tab & verify NIH-sourced facts and live 3D heart-rate slider
    const tablist = screen.getByRole('tablist', { name: /Digital Twin interactive modes/i });
    const factsTab = within(tablist).getByRole('tab', { name: /Organ Facts/i });
    fireEvent.click(factsTab);
    expect(factsTab.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByLabelText(/Live 3D Heartbeat Speed/i)).not.toBeNull();
    expect(screen.getByText(/Reference:/i)).not.toBeNull();

    // Switch to 30s Quiz tab & answer Question 1
    const quizTab = within(tablist).getByRole('tab', { name: /30s Quiz/i });
    fireEvent.click(quizTab);
    expect(quizTab.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText(/Question 1 of 4/i)).not.toBeNull();
    const firstOptionBtn = screen.getAllByRole('button').find((btn) =>
      /Pancreas|Heart|Liver|Kidney|Lungs|HbA1c|LDL|ALT|Creatinine|Hemoglobin/i.test(btn.textContent ?? ''),
    );
    expect(firstOptionBtn).toBeDefined();
    fireEvent.click(firstOptionBtn as HTMLButtonElement);
    expect(screen.getByRole('button', { name: /Next question/i })).not.toBeNull();
  });

  it('keeps clinical/technical protocol specs collapsed by default and reveals them on demand', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    );

    const toggle = screen.getByRole('button', { name: /For clinics & technical readers/i });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText(/Cross-Lab Unit Normalization/i)).toBeNull();

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText(/ABDM, ABHA & HL7 FHIR R4/i)).not.toBeNull();
    expect(screen.getByText(/Mumbai Data Residency & DPDP Act 2023/i)).not.toBeNull();
    expect(screen.getByText(/Cross-Lab Unit Normalization/i)).not.toBeNull();
  });

  it('renders the simplified Free Access #pricing section and interactive FAQ', () => {
    const { container } = render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    );

    const pricingSection = container.querySelector('#pricing');
    expect(pricingSection).not.toBeNull();
    const pricing = within(pricingSection as HTMLElement);
    expect(pricing.getByText(/100% Free for Families/i)).not.toBeNull();
    expect(pricing.getByText(/Everything included\./i)).not.toBeNull();
    expect(pricing.getByText(/₹0, no credit card\./i)).not.toBeNull();
    expect(pricing.getByText(/1-page Doctor Visit Prep summary/i)).not.toBeNull();

    const faqSection = container.querySelector('#faq');
    expect(faqSection).not.toBeNull();
    const faq = within(faqSection as HTMLElement);
    const freeQuestion = faq.getByRole('button', { name: /Is it really free\?/i });
    expect(freeQuestion.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(freeQuestion);
    expect(freeQuestion.getAttribute('aria-expanded')).toBe('true');
    expect(faq.getByText(/no credit card required/i)).not.toBeNull();
  });

  it('supports Before / Split / After presets and language switching in the Before & After Dashboard showcase', () => {
    const { container } = render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    );

    const problemSection = container.querySelector('#problem');
    expect(problemSection).not.toBeNull();
    const problem = within(problemSection as HTMLElement);

    // Preset controls exist and update slider cleanly
    const rawPdfBtn = problem.getByRole('button', { name: /Raw Lab PDF/i });
    const aegisDashBtn = problem.getByRole('button', { name: /Aegis Dashboard/i });
    const slider = problem.getByRole('slider', {
      name: /Compare raw pathology report and Aegis Dashboard explanation/i,
    }) as HTMLInputElement;

    fireEvent.change(slider, { target: { value: '0' } });
    expect(slider.value).toBe('0');
    expect(aegisDashBtn.getAttribute('aria-pressed')).toBe('true');

    fireEvent.change(slider, { target: { value: '100' } });
    expect(slider.value).toBe('100');
    expect(rawPdfBtn.getAttribute('aria-pressed')).toBe('true');

    // Dashboard preview renders readiness score, range markers & Doctor Visit Prep
    expect(problem.getByText(/Health Overview/i)).not.toBeNull();
    expect(problem.getByText(/Doctor Visit Prep · 1-Page Sheet/i)).not.toBeNull();
  });
});
