#!/usr/bin/env node
/**
 * Deterministic Developer Guide & Documentation Auto-Sync Engine (Aegis-health-ai-)
 *
 * Extracts verified, code-derived facts directly from repository source files,
 * configs, Firestore/Storage rules, Edge Worker routes, Cloud Functions, and
 * GitHub Actions workflows, updating <!-- AUTO-SYNC:START:<id> --> blocks across
 * DEVELOPER_GUIDE.md and docs/*.md.
 *
 * Security Invariant: NEVER reads `.env`, `.env.local`, `.dev.vars`, or secret files.
 * Determinism Invariant: Emits zero wall-clock timestamps or HEAD hashes so `--check`
 * is strictly idempotent across local pre-commit hooks and CI.
 *
 * Usage:
 *   node scripts/sync-docs.mjs          # Regenerate auto-synced blocks in place
 *   node scripts/sync-docs.mjs --check  # Exit 1 if any doc block has drifted
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const CHECK_ONLY = process.argv.includes('--check');

function readText(relPath) {
  const full = path.join(ROOT, relPath);
  if (!fs.existsSync(full)) return '';
  return fs.readFileSync(full, 'utf8');
}

function readJson(relPath) {
  const raw = readText(relPath);
  if (!raw.trim()) return {};
  return JSON.parse(raw);
}

function escapeCell(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ')
    .trim();
}

function markdownTable(headers, rows) {
  const head = `| ${headers.map(escapeCell).join(' | ')} |`;
  const sep = `| ${headers.map(() => '---').join(' | ')} |`;
  const body = rows.map((row) => `| ${row.map(escapeCell).join(' | ')} |`);
  return [head, sep, ...body].join('\n');
}

function walkFiles(relDir, options = {}) {
  const { extRegex = null, excludeTests = false, maxDepth = Infinity } = options;
  const start = path.join(ROOT, relDir);
  if (!fs.existsSync(start)) return [];
  const results = [];
  function visit(dir, depth) {
    if (depth > maxDepth) return;
    const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (
        entry.name.startsWith('._') ||
        entry.name === '.DS_Store' ||
        entry.name === 'node_modules' ||
        entry.name === 'dist' ||
        entry.name === '.git' ||
        entry.name === 'coverage' ||
        entry.name === '.wrangler'
      ) {
        continue;
      }
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        visit(full, depth + 1);
      } else if (entry.isFile()) {
        const rel = path.relative(ROOT, full).split(path.sep).join('/');
        if (extRegex && !extRegex.test(rel)) continue;
        if (excludeTests && /(__tests__|\.test\.|\.spec\.)/.test(rel)) continue;
        results.push(rel);
      }
    }
  }
  visit(start, 0);
  return results;
}

function extractExports(source) {
  const names = new Set();
  const re = /^export\s+(?:default\s+)?(?:async\s+)?(?:function|const|let|var|class|interface|type|enum)\s+([A-Za-z0-9_]+)/gm;
  let m;
  while ((m = re.exec(source)) !== null) {
    names.add(m[1]);
  }
  return Array.from(names);
}

function lineCount(source) {
  if (!source) return 0;
  return source.replace(/\r?\n$/, '').split(/\r?\n/).length;
}

function collectCloudFunctionTriggers() {
  const fnExports = [];
  const triggerRe = /^export\s+const\s+([A-Za-z0-9_]+)\s*=\s*(onCall|onRequest|beforeUserCreated|beforeUserSignedIn|onSchedule|onDocumentCreated|onDocumentUpdated|onDocumentDeleted|onDocumentWritten)\b/gm;
  for (const rel of walkFiles('functions/src', { extRegex: /\.ts$/, excludeTests: true })) {
    const text = readText(rel);
    for (const m of text.matchAll(triggerRe)) {
      fnExports.push([`\`${m[1]}\``, `\`${m[2]}\``, `\`${rel}\``]);
    }
  }
  return fnExports;
}

function buildMetaSnapshot() {
  const pkg = readJson('package.json');
  const fnPkg = readJson('functions/package.json');
  const wrangler = readJson('workers/aegishealthai-edge/wrangler.json');
  const nvmrc = readText('.nvmrc').trim() || '22';

  const components = walkFiles('src/components', { extRegex: /\.(ts|tsx)$/, excludeTests: true });
  const contexts = walkFiles('src/context', { extRegex: /\.(ts|tsx)$/, excludeTests: true });
  const hooks = walkFiles('src/hooks', { extRegex: /\.(ts|tsx)$/, excludeTests: true });
  const services = walkFiles('src/services', { extRegex: /\.(ts|tsx)$/, excludeTests: true });
  const workerSrc = walkFiles('workers/aegishealthai-edge/src', { extRegex: /\.ts$/, excludeTests: true });
  const fnSrc = walkFiles('functions/src', { extRegex: /\.ts$/, excludeTests: true });
  const cloudrunServices = walkFiles('cloudrun', { extRegex: /\.py$/ });
  const fnTriggers = collectCloudFunctionTriggers();
  const unitTests = [
    ...walkFiles('src', { extRegex: /\.(test|spec)\.(ts|tsx)$/ }),
    ...walkFiles('workers/aegishealthai-edge/src', { extRegex: /\.(test|spec)\.ts$/ }),
    ...walkFiles('tests', { extRegex: /\.(test|spec)\.(ts|tsx)$/ }),
  ];
  const workflows = walkFiles('.github/workflows', { extRegex: /\.ya?ml$/ });

  return markdownTable(
    ['Metric', 'Verified Value'],
    [
      ['Node Runtime & Package', `Node \`${nvmrc}\` (\`.nvmrc\`) · Root v\`${pkg.version}\` · Functions runtime \`nodejs${fnPkg.engines?.node || '22'}\``],
      ['Core Frontend Stack', `React \`${pkg.dependencies?.react}\` · Vite \`${pkg.dependencies?.vite}\` · Router \`${pkg.dependencies?.['react-router-dom']}\` · Tailwind \`${pkg.dependencies?.['@tailwindcss/vite']}\` · Three.js \`${pkg.dependencies?.three}\` · Firebase \`${pkg.dependencies?.firebase}\``],
      ['Edge Worker (`wrangler.json`)', `\`${wrangler.name}\` (compat \`${wrangler.compatibility_date}\`, placement \`${wrangler.placement?.mode}\`, AI Gateway \`${wrangler.vars?.CF_AI_GATEWAY_ID}\`)`],
      ['Frontend Modules (`src/`)', `${components.length} components · ${contexts.length} contexts · ${hooks.length} hooks · ${services.length} services`],
      ['Backend & Edge Modules', `1 Express shell (\`server.ts\`) · ${workerSrc.length} Edge Worker modules · ${fnSrc.length} Cloud Functions modules (${fnTriggers.length} Gen 2 triggers) · ${cloudrunServices.length} Cloud Run L4 GPU services (\`cloudrun/\`)`],
      ['Automated Test Files', `${unitTests.length} Vitest/Playwright test suites across \`src/\`, \`workers/\`, and \`tests/\``],
      ['CI/CD Workflows (`.github/workflows/`)', `${workflows.length} active workflow files`],
    ]
  );
}

function buildServicesInventory() {
  const files = [
    ...walkFiles('src/context', { extRegex: /\.(ts|tsx)$/, excludeTests: true }),
    ...walkFiles('src/hooks', { extRegex: /\.(ts|tsx)$/, excludeTests: true }),
    ...walkFiles('src/lib', { extRegex: /\.(ts|tsx)$/, excludeTests: true }),
    ...walkFiles('src/services', { extRegex: /\.(ts|tsx)$/, excludeTests: true }),
  ];

  const rows = files.map((rel) => {
    const src = readText(rel);
    const exportsList = extractExports(src);
    const formatted = exportsList.length
      ? exportsList.slice(0, 4).map((e) => `\`${e}\``).join(', ') + (exportsList.length > 4 ? `, +${exportsList.length - 4} more` : '')
      : '_default / internal_';
    return [`\`${rel}\``, String(lineCount(src)), formatted];
  });

  return markdownTable(['Module Path', 'Lines', 'Primary Exported Symbols'], rows);
}

function buildScriptsTable() {
  const rootPkg = readJson('package.json');
  const fnPkg = readJson('functions/package.json');
  const rows = [];
  for (const [k, v] of Object.entries(rootPkg.scripts || {})) {
    rows.push(['Root (`package.json`)', `\`npm run ${k}\``, `\`${v}\``]);
  }
  for (const [k, v] of Object.entries(fnPkg.scripts || {})) {
    rows.push(['Cloud Functions (`functions/package.json`)', `\`npm --prefix functions run ${k}\``, `\`${v}\``]);
  }
  return markdownTable(['Package', 'Script', 'Command'], rows);
}

function stripLineComment(line) {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '\\' && (inSingle || inDouble)) {
      i += 1;
      continue;
    }
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (!inSingle && !inDouble && ch === '/' && line[i + 1] === '/') {
      return line.slice(0, i);
    }
  }
  return line;
}

function parseRulesMatchBlocks(rulesText) {
  const rows = [];
  const lines = rulesText.split(/\r?\n/).map(stripLineComment);
  const stack = [];
  let depth = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const m = line.match(/^\s*match\s+(\/\S+)\s*\{/);
    if (m) {
      const segment = m[1];
      const opensBefore = depth;
      depth += (line.match(/\{/g) || []).length - (line.match(/\}/g) || []).length;
      const isWrapper = segment.startsWith('/databases/') || segment.startsWith('/b/');
      stack.push({ segment, isWrapper, targetDepth: opensBefore + 1, allows: [] });
      continue;
    }

    const am = line.match(/^\s*allow\s+([^:]+):\s*if\s+(.+)/);
    if (am && stack.length > 0) {
      let expr = am[2].trim();
      let j = i;
      while (!expr.endsWith(';') && j + 1 < lines.length) {
        j += 1;
        expr += ' ' + lines[j].trim();
      }
      const top = stack[stack.length - 1];
      top.allows.push(`\`${am[1].trim()}\`: \`${expr.replace(/;$/, '').replace(/\s+/g, ' ')}\``);
      for (let k = i; k <= j; k += 1) {
        depth += (lines[k].match(/\{/g) || []).length - (lines[k].match(/\}/g) || []).length;
      }
      i = j;
    } else {
      depth += (line.match(/\{/g) || []).length - (line.match(/\}/g) || []).length;
    }

    while (stack.length > 0 && depth < stack[stack.length - 1].targetDepth) {
      const closed = stack.pop();
      if (!closed.isWrapper && closed.allows.length > 0) {
        const prefix = stack
          .filter((s) => !s.isWrapper)
          .map((s) => s.segment.replace(/\/$/, ''))
          .join('');
        const fullPath = `${prefix}${closed.segment}`;
        rows.push([`\`${fullPath}\``, closed.allows.join(' ; ')]);
      }
    }
  }
  return rows;
}

function buildFirestoreRulesMatrix() {
  const rulesText = readText('firestore.rules');
  const storageText = readText('storage.rules');
  const indexesJson = readJson('firestore.indexes.json');

  const helpers = [];
  const fnRe = /function\s+([A-Za-z0-9_]+)\s*\(([^)]*)\)/g;
  let fm;
  while ((fm = fnRe.exec(rulesText)) !== null) {
    helpers.push(`\`${fm[1]}(${fm[2].trim()})\``);
  }

  const matchRows = parseRulesMatchBlocks(rulesText);

  const indexRows = (indexesJson.indexes || []).map((idx) => {
    const fields = (idx.fields || []).map((f) => `\`${f.fieldPath}\` (${f.order || f.arrayConfig})`).join(', ');
    return [`\`${idx.collectionGroup}\``, `\`${idx.queryScope}\``, fields];
  });

  const storageRows = parseRulesMatchBlocks(storageText);

  return [
    `**Firestore Helper Functions (\`firestore.rules\`):** ${helpers.join(', ') || '_none_'}`,
    '',
    '### Firestore Match Blocks (`firestore.rules`)',
    markdownTable(['Match Path', 'Rules'], matchRows),
    '',
    '### Composite Indexes (`firestore.indexes.json`)',
    indexRows.length ? markdownTable(['Collection Group', 'Scope', 'Fields'], indexRows) : '_No composite indexes declared._',
    '',
    '### Firebase Storage Rules (`storage.rules`)',
    markdownTable(['Storage Path', 'Rules'], storageRows),
  ].join('\n');
}

function buildApiRoutesMatrix() {
  const wrangler = readJson('workers/aegishealthai-edge/wrangler.json');
  const workerIndex = readText('workers/aegishealthai-edge/src/index.ts');

  const routePatterns = (wrangler.routes || []).map((r) => `\`${r.pattern}\` (zone \`${r.zone_name}\`)`).join(', ');
  const corsMatch = workerIndex.match(/const\s+ALLOWED_ORIGINS\s*=\s*new\s+Set\(\[([\s\S]*?)\]\)/);
  const origins = corsMatch ? Array.from(corsMatch[1].matchAll(/"([^"]+)"/g)).map((m) => `\`${m[1]}\``) : [];
  const allowMethodsMatch = workerIndex.match(/"Access-Control-Allow-Methods":\s*"([^"]+)"/);
  const allowMethods = allowMethodsMatch ? `\`${allowMethodsMatch[1]}\`` : '_not parsed_';

  const workerPaths = new Set();
  for (const m of workerIndex.matchAll(/pathname\s*===\s*"([^"]+)"/g)) {
    workerPaths.add(m[1]);
  }

  const fnExports = collectCloudFunctionTriggers();

  const workerVarRows = Object.entries(wrangler.vars || {}).map(([k, v]) => [`\`${k}\``, `\`${v}\``]);

  return [
    '### Cloudflare Worker Runtime Config (`workers/aegishealthai-edge/wrangler.json`)',
    markdownTable(
      ['Property', 'Verified Value'],
      [
        ['Name & Entry', `\`${wrangler.name}\` -> \`${wrangler.main}\``],
        ['Mounted Routes', routePatterns || '_none_'],
        ['`workers_dev` / `preview_urls`', `\`${String(wrangler.workers_dev)}\` / \`${String(wrangler.preview_urls)}\``],
        ['Smart Placement & Compat', `\`${wrangler.placement?.mode}\` · \`${wrangler.compatibility_date}\` · ${(wrangler.compatibility_flags || []).map((f) => `\`${f}\``).join(', ')}`],
        ['CORS `ALLOWED_ORIGINS`', origins.join(', ') || '_not parsed_'],
        ['CORS `Access-Control-Allow-Methods`', allowMethods],
        ['Detected Worker Path Literals', Array.from(workerPaths).sort().map((p) => `\`${p}\``).join(', ')],
      ]
    ),
    '',
    '### Worker Plaintext `vars` (`wrangler.json`)',
    markdownTable(['Variable', 'Value'], workerVarRows),
    '',
    '### Deployed Firebase Cloud Functions Triggers (`functions/src/`)',
    markdownTable(['Exported Function', 'Gen 2 Trigger', 'Source File'], fnExports),
  ].join('\n');
}

function buildHostingConfigMatrix() {
  const fb = readJson('firebase.json');
  const hosting = fb.hosting || {};
  const rewriteRows = (hosting.rewrites || []).map((r) => [`\`${r.source}\``, `\`${r.destination}\``]);
  const headerRows = [];
  for (const rule of hosting.headers || []) {
    for (const h of rule.headers || []) {
      headerRows.push([`\`${rule.source}\``, `\`${h.key}\``, `\`${h.value}\``]);
    }
  }
  return [
    '### Firebase Hosting Rewrites (`firebase.json`)',
    markdownTable(['Source', 'Destination'], rewriteRows),
    '',
    '### Security & Cache Headers (`firebase.json`)',
    markdownTable(['Source Glob', 'Header', 'Value'], headerRows),
  ].join('\n');
}

function buildEnvInventory() {
  const rows = [];
  const seen = new Set();

  // 1. .env.example (NEVER reads .env or .env.local!)
  const envExample = readText('.env.example');
  for (const line of envExample.split(/\r?\n/)) {
    const m = line.match(/^\s*#?\s*([A-Z][A-Z0-9_]+)\s*=/);
    if (!m) continue;
    const name = m[1];
    if (seen.has(name)) continue;
    seen.add(name);
    const scope = name.startsWith('VITE_') ? 'Public Client (`VITE_*`)' : 'Server / Build';
    rows.push([`\`${name}\``, scope, '`.env.example`']);
  }

  // 2. Client VITE_* references in src/ (actual env accesses only, excluding comments/error string checks)
  for (const rel of walkFiles('src', { extRegex: /\.(ts|tsx)$/, excludeTests: true })) {
    const text = readText(rel);
    for (const m of text.matchAll(/(?:import\.meta\.env|env)\??\.(VITE_[A-Z0-9_]+)/g)) {
      const name = m[1];
      if (!seen.has(name)) {
        seen.add(name);
        rows.push([`\`${name}\``, 'Public Client (`VITE_*`)', `\`${rel}\``]);
      }
    }
  }

  // 3. Edge Worker Env interface & wrangler.json vars
  const wrangler = readJson('workers/aegishealthai-edge/wrangler.json');
  const wranglerVars = new Set(Object.keys(wrangler.vars || {}));
  for (const k of wranglerVars) {
    if (!seen.has(k)) {
      seen.add(k);
      rows.push([`\`${k}\``, 'Cloudflare Worker Var (`wrangler.json`)', '`workers/aegishealthai-edge/wrangler.json`']);
    }
  }
  const workerIndex = readText('workers/aegishealthai-edge/src/index.ts');
  const envIface = workerIndex.match(/export\s+interface\s+Env\s*\{([\s\S]*?)\n\}/);
  if (envIface) {
    for (const m of envIface[1].matchAll(/^\s*([A-Z0-9_]+)\??:\s*([^;]+);/gm)) {
      const k = m[1];
      const t = m[2].trim();
      if (!seen.has(k)) {
        seen.add(k);
        const scope = t.includes('RateLimit') || t.includes('limit(') || /_RATE_LIMITER$/.test(k)
          ? 'Cloudflare Worker Binding (Optional)'
          : 'Cloudflare Worker Secret / Env (Server-Only)';
        rows.push([`\`${k}\``, scope, '`workers/aegishealthai-edge/src/index.ts`']);
      }
    }
  }

  // 4. Cloud Functions secrets (pass 1: Secret Manager declarations) & runtime process.env (pass 2)
  const fnFiles = walkFiles('functions/src', { extRegex: /\.ts$/ });
  for (const rel of fnFiles) {
    const text = readText(rel);
    for (const m of text.matchAll(/secrets:\s*\[([^\]]+)\]/g)) {
      for (const sm of m[1].matchAll(/["']([A-Z0-9_]+)["']/g)) {
        const k = sm[1];
        if (!seen.has(k)) {
          seen.add(k);
          rows.push([`\`${k}\``, 'GCP Secret Manager (Cloud Functions)', `\`${rel}\``]);
        }
      }
    }
  }
  for (const rel of fnFiles) {
    const text = readText(rel);
    for (const m of text.matchAll(/process\.env\.([A-Z0-9_]+)/g)) {
      const k = m[1];
      if (!seen.has(k)) {
        seen.add(k);
        rows.push([`\`${k}\``, 'Cloud Functions Runtime Env', `\`${rel}\``]);
      }
    }
  }

  // 4b. Root build/dev tooling env vars (vite.config.ts, server.ts)
  for (const rel of ['vite.config.ts', 'server.ts']) {
    const text = readText(rel);
    for (const m of text.matchAll(/process\.env\.([A-Z0-9_]+)/g)) {
      const k = m[1];
      if (!seen.has(k)) {
        seen.add(k);
        rows.push([`\`${k}\``, 'Build / Local Server Env', `\`${rel}\``]);
      }
    }
  }

  // 5. GitHub Actions secrets.*
  for (const rel of walkFiles('.github/workflows', { extRegex: /\.ya?ml$/ })) {
    const wf = readText(rel);
    for (const m of wf.matchAll(/secrets\.([A-Z0-9_]+)/g)) {
      const k = m[1];
      if (!seen.has(k)) {
        seen.add(k);
        rows.push([`\`${k}\``, 'GitHub Actions Secret', `\`${rel}\``]);
      }
    }
  }

  rows.sort((a, b) => a[0].localeCompare(b[0]));
  return markdownTable(['Variable / Secret / Binding', 'Scope', 'Primary Declaration'], rows);
}

function buildWorkflowsMatrix() {
  const workflows = walkFiles('.github/workflows', { extRegex: /\.ya?ml$/ });
  const rows = workflows.map((rel) => {
    const text = readText(rel);
    const nameMatch = text.match(/^name:\s*['"]?(.+?)['"]?\s*$/m);
    const triggers = [];
    if (/^\s*push:/m.test(text) || /^on:\s*\[.*push/m.test(text)) triggers.push('`push`');
    if (/^\s*pull_request:/m.test(text) || /^on:\s*\[.*pull_request/m.test(text)) triggers.push('`pull_request`');
    if (/^\s*workflow_dispatch:/m.test(text)) triggers.push('`workflow_dispatch`');
    if (/^\s*schedule:/m.test(text)) triggers.push('`schedule`');
    if (/^\s*workflow_run:/m.test(text)) triggers.push('`workflow_run`');

    const jobsSection = text.split(/^jobs:\s*$/m)[1] || '';
    const jobs = [];
    for (const line of jobsSection.split(/\r?\n/)) {
      const jm = line.match(/^  ([A-Za-z0-9_-]+):\s*$/);
      if (jm) jobs.push(`\`${jm[1]}\``);
    }
    return [`\`${rel}\``, nameMatch ? nameMatch[1].trim() : '_unnamed_', triggers.join(', ') || '_custom_', jobs.join(', ') || '_none_'];
  });
  return markdownTable(['Workflow File', 'Name', 'Triggers', 'Jobs'], rows);
}

function buildTestInventory() {
  const groups = [
    ['Frontend SPA (`src/`)', walkFiles('src', { extRegex: /\.(test|spec)\.(ts|tsx)$/ })],
    ['Cloudflare Edge Worker (`workers/aegishealthai-edge/src/`)', walkFiles('workers/aegishealthai-edge/src', { extRegex: /\.(test|spec)\.ts$/ })],
    ['Integration & Stress (`tests/*.spec.*`)', walkFiles('tests', { extRegex: /\.(test|spec)\.(ts|tsx)$/, maxDepth: 0 })],
    ['Firestore Rules Emulator (`tests/rules/`)', walkFiles('tests/rules', { extRegex: /\.(test|spec)\.(ts|tsx)$/ })],
    ['Playwright E2E Smoke (`tests/e2e/`)', walkFiles('tests/e2e', { extRegex: /\.(test|spec)\.(ts|tsx)$/ })],
  ];

  const total = groups.reduce((sum, [, files]) => sum + files.length, 0);
  const rows = groups.map(([label, files]) => [
    label,
    String(files.length),
    files.length > 0 ? files.slice(0, 3).map((f) => `\`${f}\``).join(', ') + (files.length > 3 ? `, +${files.length - 3} more` : '') : '_none_',
  ]);
  rows.push(['**Total Automated Test Suites**', `**${total}**`, 'Run via `npm test`, `npm run test:rules`, and Playwright']);

  return markdownTable(['Test Suite Group', 'Files', 'Representative Paths'], rows);
}

const GENERATORS = {
  'meta-snapshot': buildMetaSnapshot,
  'services-inventory': buildServicesInventory,
  'scripts-table': buildScriptsTable,
  'firestore-rules-matrix': buildFirestoreRulesMatrix,
  'api-routes-matrix': buildApiRoutesMatrix,
  'hosting-config-matrix': buildHostingConfigMatrix,
  'env-inventory': buildEnvInventory,
  'workflows-matrix': buildWorkflowsMatrix,
  'test-inventory': buildTestInventory,
};

const TARGET_FILES = [
  'DEVELOPER_GUIDE.md',
  'docs/ARCHITECTURE.md',
  'docs/DATABASE.md',
  'docs/API.md',
  'docs/SECURITY.md',
  'docs/ENVIRONMENT.md',
  'docs/DEPLOYMENT.md',
  'docs/TESTING.md',
];

function syncFile(relPath) {
  const fullPath = path.join(ROOT, relPath);
  if (!fs.existsSync(fullPath)) return { relPath, changed: false, missing: true };
  const original = fs.readFileSync(fullPath, 'utf8');
  let updated = original;
  const touchedBlocks = [];

  const blockRe = /<!-- AUTO-SYNC:START:([a-z0-9-]+) -->[\s\S]*?<!-- AUTO-SYNC:END:\1 -->/g;
  updated = updated.replace(blockRe, (fullMatch, id) => {
    const gen = GENERATORS[id];
    if (!gen) {
      throw new Error(`Unknown AUTO-SYNC block id "${id}" in ${relPath}`);
    }
    const content = gen().trim();
    const replacement = `<!-- AUTO-SYNC:START:${id} -->\n${content}\n<!-- AUTO-SYNC:END:${id} -->`;
    if (replacement !== fullMatch) touchedBlocks.push(id);
    return replacement;
  });

  const changed = updated !== original;
  if (changed && !CHECK_ONLY) {
    fs.writeFileSync(fullPath, updated, 'utf8');
  }
  return { relPath, changed, touchedBlocks };
}

function main() {
  const results = TARGET_FILES.map(syncFile);
  const missing = results.filter((r) => r.missing);
  const drifted = results.filter((r) => r.changed);

  if (missing.length > 0) {
    console.error('✖ docs:sync error — required documentation target(s) missing:');
    for (const m of missing) {
      console.error(`  - ${m.relPath}`);
    }
    process.exit(1);
  }

  if (CHECK_ONLY) {
    if (drifted.length > 0) {
      console.error('✖ docs:check failed — auto-synced documentation is out of date:');
      for (const d of drifted) {
        console.error(`  - ${d.relPath} (blocks: ${d.touchedBlocks.join(', ')})`);
      }
      console.error('Run `npm run docs:sync` to update.');
      process.exit(1);
    }
    console.log('✔ docs:check passed — all Developer Guide & docs/* auto-sync blocks match live source.');
    return;
  }

  if (drifted.length === 0) {
    console.log('✔ docs:sync: all Developer Guide & docs/* files are already up to date.');
  } else {
    console.log(`✔ docs:sync updated ${drifted.length} file(s):`);
    for (const d of drifted) {
      console.log(`  - ${d.relPath} (${d.touchedBlocks.join(', ')})`);
    }
  }
}

main();
