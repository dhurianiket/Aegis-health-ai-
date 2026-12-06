import fs from 'fs';
import path from 'path';

type NodeCategory =
  | 'component'
  | 'service'
  | 'context'
  | 'type'
  | 'hook'
  | 'util'
  | 'config'
  | 'edge'
  | 'functions'
  | 'cloudrun';

interface GraphNode {
  file: string;
  category: NodeCategory;
  exports: string[];
  imports: string[];
}

const SRC_DIR = path.resolve('src');
const EDGE_DIR = path.resolve('workers/aegishealthai-edge/src');
const FUNCTIONS_DIR = path.resolve('functions/src');
const CLOUDRUN_DIR = path.resolve('cloudrun');
const OUTPUT_FILE = path.resolve('GRAPHIFY.md');

function getSrcCategory(filePath: string): NodeCategory {
  const rel = path.relative(SRC_DIR, filePath);
  if (rel.startsWith('components')) return 'component';
  if (rel.startsWith('services') || rel.startsWith('lib/firebase')) return 'service';
  if (rel.startsWith('context')) return 'context';
  if (rel.startsWith('types')) return 'type';
  if (rel.startsWith('hooks')) return 'hook';
  if (rel.startsWith('utils') || rel.startsWith('lib')) return 'util';
  return 'config';
}

function scanDirectory(dir: string, extensions: string[], fileList: string[] = []): string[] {
  if (!fs.existsSync(dir)) return fileList;
  const files = fs.readdirSync(dir);
  files.forEach((file) => {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);
    if (stat.isDirectory()) {
      if (
        !file.startsWith('.') &&
        file !== 'node_modules' &&
        file !== '__tests__' &&
        file !== '__pycache__' &&
        file !== 'dist' &&
        file !== 'lib'
      ) {
        scanDirectory(filePath, extensions, fileList);
      }
    } else if (extensions.some((ext) => file.endsWith(ext)) && !file.startsWith('.')) {
      fileList.push(filePath);
    }
  });
  return fileList;
}

function parseTsFile(filePath: string, category: NodeCategory): GraphNode {
  const content = fs.readFileSync(filePath, 'utf-8');
  const relativePath = path.relative(process.cwd(), filePath).split(path.sep).join('/');

  const exports: string[] = [];
  const imports: string[] = [];

  const exportMatches = content.matchAll(
    /export\s+(?:default\s+)?(?:async\s+)?(?:function|const|class|interface|type|enum)\s+([A-Za-z0-9_]+)/g,
  );
  for (const match of exportMatches) {
    if (match[1]) exports.push(match[1]);
  }
  if (content.includes('export default') && !exports.includes('default')) {
    exports.push('default');
  }

  const importMatches = content.matchAll(/from\s+['"](\.\.?[^'"]+)['"]/g);
  for (const match of importMatches) {
    if (match[1]) imports.push(match[1]);
  }

  return {
    file: relativePath,
    category,
    exports: Array.from(new Set(exports)),
    imports: Array.from(new Set(imports)),
  };
}

function parsePythonFile(filePath: string): GraphNode {
  const content = fs.readFileSync(filePath, 'utf-8');
  const relativePath = path.relative(process.cwd(), filePath).split(path.sep).join('/');

  const exports: string[] = [];
  const imports: string[] = [];

  const routeMatches = content.matchAll(/@app\.(get|post|put|delete)\(\s*["']([^"']+)["']/g);
  for (const match of routeMatches) {
    exports.push(`${match[1].toUpperCase()} ${match[2]}`);
  }

  const defMatches = content.matchAll(/^(?:async\s+)?def\s+([a-zA-Z][a-zA-Z0-9_]*)\s*\(/gm);
  for (const match of defMatches) {
    if (match[1] && !match[1].startsWith('_')) {
      exports.push(match[1]);
    }
  }

  const classMatches = content.matchAll(/^class\s+([A-Z][a-zA-Z0-9_]*)\b/gm);
  for (const match of classMatches) {
    if (match[1]) exports.push(match[1]);
  }

  const impMatches = content.matchAll(/^(?:from\s+([a-zA-Z0-9_.]+)\s+import|import\s+([a-zA-Z0-9_.]+))/gm);
  for (const match of impMatches) {
    const mod = match[1] || match[2];
    if (mod && !mod.startsWith('__')) imports.push(mod);
  }

  return {
    file: relativePath,
    category: 'cloudrun',
    exports: Array.from(new Set(exports)),
    imports: Array.from(new Set(imports)),
  };
}

function generateGraphifyMarkdown(nodes: GraphNode[]): string {
  const categories: Record<NodeCategory, GraphNode[]> = {
    component: [],
    service: [],
    context: [],
    hook: [],
    type: [],
    util: [],
    config: [],
    edge: [],
    functions: [],
    cloudrun: [],
  };

  nodes.forEach((node) => {
    categories[node.category].push(node);
  });

  let md = `# GRAPHIFY — Codebase Knowledge Graph & Dependency Sitemap\n\n`;
  md += `> Automatically generated knowledge graph for Aegis Health AI across all 5 runtime planes.\n`;
  md += `> Used by AI Coding Assistants for high-accuracy, low-token context retrieval.\n\n`;

  md += `## Architecture Overview\n`;
  md += `- **Stack**: React 19 + Vite 6 + TypeScript 5.8 + Tailwind CSS 4 + Three.js (NIH HRA v3) + Firebase Cloud Functions v2 & Firestore + Cloudflare Edge Worker (\`aegishealthai-edge\`) + Scale-to-Zero Cloud Run NVIDIA L4 GPU Microservices (\`asia-southeast1\`).\n`;
  md += `- **Multi-Cloud Clinical AI Engine**: Zero-client-secret Edge Gateway (\`api.aegishealthai.co.in\`) orchestrating Google Vertex AI (\`gemini-4-hydrogen\` / \`gemini-4-argon\` with Context Caching & true SSE streaming), AWS Mumbai Bedrock (\`ap-south-1\`: Claude Sonnet 4.6, Amazon Ergo-1.0, Mistral Large 3 675B, Qwen3-VL 235B, Kimi K2.5, Voxtral 24B) + Comprehend Medical, NVIDIA NIM real-time Safety Auditor, and Google Cloud Model Armor (\`asia-south1\`).\n`;
  md += `- **4-Model Google HAI-DEF L4 GPU Fleet (\`$0/hr\` idle, private OIDC IAM, zero runtime HF token)**:\n`;
  md += `  - \`aegis-medgemma-l4\` (\`POST /api/ai/medgemma\`): \`google/medgemma-2-26B-A4B-it\` MoE (\`UD-Q4_K_XL\` + \`mmproj-BF16\` on \`llama.cpp\` CUDA)\n`;
  md += `  - \`aegis-txgemma-l4\` (\`POST /api/ai/txgemma\`): \`google/txgemma-9b-chat\` (\`Q6_K\` on \`llama.cpp\` CUDA + deterministic pharmacology rules)\n`;
  md += `  - \`aegis-med-encoders-l4\` (\`POST /api/ai/med-image-triage\`, \`POST /api/ai/respiratory-screen\`): \`google/medsiglip-448\` + \`google/hear\`\n`;
  md += `- **Mumbai Clinical Stores & Growth Surface**: Google Cloud Healthcare FHIR R4 & DICOM Store (STOW-RS/QIDO-RS/WADO-RS in \`asia-south1\`), NHA ABDM v3 Edge Bridge, HMAC-SHA256 \`inboundLabWebhook\`, zero-login \`/tools/*\` deterministic clinical calculators, 6-guide \`/blogs\` + \`/rss.xml\`, and 24 prerendered SEO routes.\n`;
  md += `- **Canonical Docs**: See \`DEVELOPER_GUIDE.md\` and the 17-document Blueprint under \`docs/\` (ADRs & lessons in \`docs/DECISIONS.md\`).\n\n`;

  md += `## 🌐 Module Node Index (${nodes.length} Modules Indexed)\n\n`;

  const sectionTitles: Record<NodeCategory, string> = {
    component: '🧩 Frontend Components (`src/components/`)',
    service: '⚙️ Frontend Services & Clinical Engines (`src/services/`)',
    context: '🔄 React Context Providers (`src/context/`)',
    hook: '🪝 Custom Hooks (`src/hooks/`)',
    type: '📐 TypeScript Schemas & Types (`src/types/`)',
    util: '🛠️ Utilities & SDK Clients (`src/lib/`, `src/utils/`)',
    config: '⚙️ SPA Entrypoints & Config (`src/`)',
    edge: '🛡️ Cloudflare Edge Worker (`workers/aegishealthai-edge/src/`)',
    functions: '🔥 Firebase Cloud Functions Gen 2 (`functions/src/`)',
    cloudrun: '🚀 Scale-to-Zero Cloud Run NVIDIA L4 GPU Microservices (`cloudrun/`)',
  };

  (Object.keys(categories) as NodeCategory[]).forEach((cat) => {
    if (categories[cat].length === 0) return;
    md += `### ${sectionTitles[cat]}\n`;
    categories[cat]
      .sort((a, b) => a.file.localeCompare(b.file))
      .forEach((node) => {
        md += `- **[\`${node.file}\`](./${node.file})**\n`;
        if (node.exports.length > 0) {
          md += `  - *Exports*: \`${node.exports.join('`, `')}\`\n`;
        }
        if (node.imports.length > 0) {
          md += `  - *Imports*: \`${node.imports.slice(0, 6).join('`, `')}${node.imports.length > 6 ? '...' : ''}\`\n`;
        }
      });
    md += `\n`;
  });

  md += `## 🔗 Key Data Flow Relationships\n`;
  md += `- **Auth & Consent Flow**: \`AuthContext.tsx\` -> \`firebase/config.ts\` -> \`onAuthStateChanged\` -> \`App.tsx\` -> \`Dashboard.tsx\` (Guest Demo Mode at \`/dashboard\`, \`/demo\`, \`/tools\`)\n`;
  md += `- **Tri-Model Report Extraction & Sanity Guard**: \`UploadCenter.tsx\` -> Canvas compression -> \`consensusExtractionService.ts\` (Vertex Gemini 4 + AWS Mumbai Bedrock quorum) -> \`labSanityGuard.ts\` + \`icmrNutritionGuide.ts\` -> Firestore \`users/{userId}/documents\`\n`;
  md += `- **MedGemma 2 26B-A4B & MedSigLIP-448 Imaging / DICOM Flow**: \`DicomStudyVaultPanel.tsx\` / \`MedicalScanTriagePanel.tsx\` -> \`cloudDicomService.ts\` (\`GET /api/dicom/studies/:studyUid/rendered\`) -> \`haiDefService.ts\` -> Edge \`POST /api/ai/med-image-triage\` & \`POST /api/ai/medgemma\` (OIDC JWT + PHI De-ID) -> \`cloudrun/med-encoders/app.py\` & \`cloudrun/medgemma/app.py\`\n`;
  md += `- **TxGemma 9B Pharmacology & Drug–Lab Safety Flow**: \`Medications.tsx\` -> \`TxGemmaPharmacologyPanel.tsx\` & \`InteractionMatrix.tsx\` -> \`haiDefService.ts\` -> Edge \`POST /api/ai/txgemma\` (Model Armor + PHI De-ID + always-on Dosing Guard + OIDC JWT) -> \`cloudrun/txgemma/app.py\` (\`google/txgemma-9b-chat\` Q6_K + deterministic renal/hepatic/CYP3A4 flags)\n`;
  md += `- **AMIE Intake, 10-Specialist SSE Lounge & HeAR Respiratory Flow**: \`SpecialistLounge.tsx\` -> \`amieIntakeEngine.ts\` -> \`sourceGroundedService.ts\` -> Edge \`POST /api/ai/stream\` (sentence-buffered Dosing Guard + NIM Safety Auditor) + \`POST /api/ai/respiratory-screen\` -> \`cloudrun/med-encoders/app.py\` (\`google/hear\`)\n`;
  md += `- **Home Vitals -> Longitudinal Context -> SBAR & 1-Page OPD PDF**: \`HomeVitalsQuickLog.tsx\` -> Firestore \`users/{userId}/homeVitals\` (append-only) -> \`contextService.ts\` (\`fetchHomeVitalsSafe\`) -> \`SBARPreview.tsx\` & \`opdConsultationPdfService.ts\`\n`;
  md += `- **Ambient Indic OPD Audio Scribe**: \`AmbientScribePanel.tsx\` -> \`indicAmbientScribeService.ts\` -> Edge \`POST /api/audio/transcribe\` (Vertex Transcribe -> Mumbai \`mistral.voxtral-small-24b-2507\` fallback) -> structured SOAP/OPD brief\n\n`;

  return md;
}

function main() {
  console.log('Graphify: Scanning SPA, Edge Worker, Cloud Functions, and Cloud Run GPU services...');
  const srcFiles = scanDirectory(SRC_DIR, ['.ts', '.tsx']);
  const edgeFiles = scanDirectory(EDGE_DIR, ['.ts']);
  const fnFiles = scanDirectory(FUNCTIONS_DIR, ['.ts']);
  const pyFiles = scanDirectory(CLOUDRUN_DIR, ['.py']);

  const nodes: GraphNode[] = [
    ...srcFiles.map((f) => parseTsFile(f, getSrcCategory(f))),
    ...edgeFiles.map((f) => parseTsFile(f, 'edge')),
    ...fnFiles.map((f) => parseTsFile(f, 'functions')),
    ...pyFiles.map((f) => parsePythonFile(f)),
  ];

  const markdown = generateGraphifyMarkdown(nodes);
  fs.writeFileSync(OUTPUT_FILE, markdown, 'utf-8');
  console.log(
    `Graphify: Generated ${OUTPUT_FILE} (${nodes.length} nodes indexed: ${srcFiles.length} SPA, ${edgeFiles.length} Edge, ${fnFiles.length} Functions, ${pyFiles.length} Cloud Run GPU).`,
  );
}

main();
