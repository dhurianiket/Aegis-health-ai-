import React from 'react';
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { render, screen, within, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LandingPage from '../LandingPage';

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

describe('LandingPage Consumer Clarity & Interactive 3D Body Atlas', () => {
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

  it('switches sample blood report markers and languages (EN / HI / MR) cleanly', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    );

    const radioGroup = screen.getByRole('radiogroup', { name: /Sample blood report results/i });
    const ldlOption = within(radioGroup).getByRole('radio', { name: /LDL Cholesterol/i });
    fireEvent.click(ldlOption);

    expect(ldlOption.getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText(/Higher than the ideal target/i)).not.toBeNull();

    // Switch to Hindi
    const langGroup = screen.getByRole('group', { name: /Choose explanation language/i });
    fireEvent.click(within(langGroup).getByRole('button', { name: 'हिन्दी' }));
    expect(screen.getByText(/आदर्श स्तर से कुछ ज़्यादा/i)).not.toBeNull();

    // Switch to Marathi
    fireEvent.click(within(langGroup).getByRole('button', { name: 'मराठी' }));
    expect(screen.getByText(/आदर्श पातळीपेक्षा काहीसे जास्त/i)).not.toBeNull();

    // Keyboard navigation advances radio group cleanly
    fireEvent.keyDown(ldlOption, { key: 'ArrowDown' });
    const altOption = within(radioGroup).getByRole('radio', { name: /ALT \(SGPT\)/i });
    expect(altOption.getAttribute('aria-checked')).toBe('true');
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
    expect(pricing.getByText(/Everything included\. ₹0, no credit card\./i)).not.toBeNull();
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
});
