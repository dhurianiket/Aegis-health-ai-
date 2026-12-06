import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  sanitizeAnalyticsParams,
  sanitizeAnalyticsPath,
} from "../../utils/analytics";

const REPO_ROOT = path.resolve(__dirname, "../../..");

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(REPO_ROOT, relPath), "utf-8");
}

describe("Phase 5 — SEO, Google Discover, Zero-PHI Analytics & Security Compliance", () => {
  it("enforces GA4 Consent Mode v2 privacy defaults, RSS link, SearchAction, and zero synthetic AggregateRating in index.html", () => {
    const html = readRepoFile("index.html");

    // No synthetic AggregateRating (Google Manual Action protection)
    expect(html).not.toContain("AggregateRating");
    expect(html).not.toContain('"ratingValue"');

    // Consent Mode v2 must execute before gtag('config')
    const consentIdx = html.indexOf("gtag('consent', 'default'");
    const configIdx = html.indexOf("gtag('config', 'G-KKGF16H7CY'");
    expect(consentIdx).toBeGreaterThan(-1);
    expect(configIdx).toBeGreaterThan(consentIdx);
    expect(html).toContain("ad_storage: 'denied'");
    expect(html).toContain("ad_user_data: 'denied'");
    expect(html).toContain("ad_personalization: 'denied'");
    expect(html).toContain("send_page_view: false");

    // Discover RSS autodiscovery + SearchAction + accurate 1200x630 OG image
    expect(html).toContain('type="application/rss+xml"');
    expect(html).toContain('href="https://aegishealthai.co.in/rss.xml"');
    expect(html).toContain('"@type": "SearchAction"');
    expect(html).toContain("/blogs?q={search_term_string}");
    expect(html).toContain('<meta property="og:image:width" content="1200" />');
    expect(html).toContain('<meta property="og:image:height" content="630" />');
  });

  it("scrubs PII/PHI from SPA analytics paths, query strings, and event parameters", () => {
    expect(
      sanitizeAnalyticsPath(
        "/shared/secret-share-abc123",
        "?token=xyz&email=patient@example.com&utm_source=google&lang=hi",
      ),
    ).toBe("/shared/[redacted]?utm_source=google&lang=hi");

    expect(
      sanitizeAnalyticsPath(
        "/users/uid-9988/reports/1234-5678-9012/+919876543210",
        "?aadhaar=123456789012&patient=Aarav",
      ),
    ).toBe("/users/[redacted]/reports/[redacted-id]/[redacted-phone]");

    const sanitizedParams = sanitizeAnalyticsParams({
      email: "hidden@test.in",
      aadhaar: "2345 6789 0123",
      phone: "+91 9876543210",
      token: "Bearer-secret",
      slug: "egfr-calculator-india",
      note: "Contact test@example.com or 9876543210",
      score: 88,
      ok: true,
    });

    expect(sanitizedParams).not.toHaveProperty("email");
    expect(sanitizedParams).not.toHaveProperty("aadhaar");
    expect(sanitizedParams).not.toHaveProperty("phone");
    expect(sanitizedParams).not.toHaveProperty("token");
    expect(sanitizedParams.slug).toBe("egfr-calculator-india");
    expect(sanitizedParams.note).toBe("Contact [redacted] or [redacted]");
    expect(sanitizedParams.score).toBe(88);
    expect(sanitizedParams.ok).toBe(true);
  });

  it("keeps llms.txt, llms-full.txt, robots.txt, and prerender-routes.mjs compliant and free of legacy persona/proxy claims", () => {
    const llmsTxt = readRepoFile("public/llms.txt");
    const llmsFullTxt = readRepoFile("public/llms-full.txt");
    const robotsTxt = readRepoFile("public/robots.txt");
    const prerenderScript = readRepoFile("scripts/prerender-routes.mjs");

    const forbiddenLegacyPatterns = [
      "Dr. Anya Patel",
      "Dr. Rajesh Rao",
      "Dr. Meera Iyer",
      "Dr. Vikram Sethi",
      "Anthropic Claude Proxy",
    ];

    for (const content of [llmsTxt, llmsFullTxt, prerenderScript]) {
      for (const forbidden of forbiddenLegacyPatterns) {
        expect(content).not.toContain(forbidden);
      }
    }

    for (const llmDoc of [llmsTxt, llmsFullTxt]) {
      expect(llmDoc).toContain("/tools");
      expect(llmDoc).toContain("/blogs");
      expect(llmDoc).toContain("/rss.xml");
      expect(llmDoc).toContain("UDYAM-MH-33-0782403");
      expect(llmDoc).toContain("DICOM");
      expect(llmDoc).toContain("AMIE");
    }

    expect(robotsTxt).toContain("Sitemap: https://aegishealthai.co.in/sitemap.xml");
    expect(robotsTxt).toContain("https://aegishealthai.co.in/rss.xml");
  });

  it("maintains route parity across firebase.json, public/sitemap.xml, and public/rss.xml with security headers", () => {
    const firebaseConfig = JSON.parse(readRepoFile("firebase.json"));
    const sitemapXml = readRepoFile("public/sitemap.xml");
    const rssXml = readRepoFile("public/rss.xml");
    const workerSrc = readRepoFile("workers/aegishealthai-edge/src/index.ts");

    const rewriteSources = new Set(
      (firebaseConfig.hosting.rewrites as Array<{ source: string }>).map((r) => r.source),
    );

    const requiredPublicRoutes = [
      "/tools",
      "/tools/egfr-calculator-india",
      "/tools/hba1c-calculator-india",
      "/tools/fib4-fatty-liver-calculator",
      "/tools/homa-ir-calculator",
      "/tools/icmr-south-asian-bmi",
      "/tools/indian-lab-unit-converter",
      "/blogs",
      "/blog-vitamin-d-india",
      "/blog-fatty-liver-sgpt-fib4",
      "/blog-thyroid-tsh-india",
      "/blog-creatinine-egfr-kidney",
    ];

    for (const route of requiredPublicRoutes) {
      expect(rewriteSources.has(route)).toBe(true);
      expect(sitemapXml).toContain(`<loc>https://aegishealthai.co.in${route}</loc>`);
    }

    // Hosting security, trailing-slash 301 normalization, /__/ noindex & feed headers
    const headersText = JSON.stringify(firebaseConfig.hosting.headers);
    expect(headersText).toContain("Cross-Origin-Resource-Policy");
    expect(headersText).toContain("same-origin");
    expect(headersText).toContain("application/rss+xml; charset=utf-8");
    expect(headersText).toContain("application/xml; charset=utf-8");
    expect(headersText).toContain("X-Robots-Tag");
    expect(headersText).toContain("noindex, nofollow");

    const redirects = (firebaseConfig.hosting.redirects || []) as Array<{
      regex?: string;
      destination?: string;
      type?: number;
    }>;
    expect(
      redirects.some((r) => r.regex === "^/(.+)/$" && r.destination === "/:1" && r.type === 301),
    ).toBe(true);

    // Sitemap hygiene: only canonical HTML pages (prevents GSC "Crawled - currently not indexed")
    expect(sitemapXml).not.toContain("/llms.txt</loc>");
    expect(sitemapXml).not.toContain("/llms-full.txt</loc>");
    expect(sitemapXml).not.toContain("<loc>https://aegishealthai.co.in/demo</loc>");

    // Mobile-first high-CTR homepage <title> (<= 65 chars prevents mobile truncation)
    const indexHtml = readRepoFile("index.html");
    const titleMatch = indexHtml.match(/<title>([^<]+)<\/title>/i);
    expect(titleMatch).not.toBeNull();
    expect(titleMatch![1].length).toBeLessThanOrEqual(65);

    // Cloudflare Edge Worker security headers
    expect(workerSrc).toContain('"X-Content-Type-Options", "nosniff"');
    expect(workerSrc).toContain('"Cross-Origin-Resource-Policy", "same-site"');
    expect(workerSrc).toContain("no-store, private");

    // RSS 2.0 + Google Discover media:content 1200x630
    expect(rssXml).toContain('<rss version="2.0"');
    expect(rssXml).toContain('width="1200" height="630"');
    expect(rssXml).toContain("https://aegishealthai.co.in/blog-vitamin-d-india");
    expect(rssXml).toContain("https://aegishealthai.co.in/blog-fatty-liver-sgpt-fib4");
    expect(rssXml).toContain("https://aegishealthai.co.in/blog-thyroid-tsh-india");
    expect(rssXml).toContain("https://aegishealthai.co.in/blog-creatinine-egfr-kidney");
    expect(rssXml).toContain("https://aegishealthai.co.in/tools");
  });
});
