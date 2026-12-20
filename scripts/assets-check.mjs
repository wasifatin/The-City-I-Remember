import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const PUBLIC_ASSETS = path.join(ROOT, 'public', 'assets');
const MANIFEST_PATH = path.join(ROOT, 'src', 'config', 'assetManifest.ts');
const CREDITS_PATH = path.join(ROOT, 'CREDITS.md');
const REQUIRE_ALL = process.argv.includes('--require-all');

const MB = 1024 * 1024;
const MAX_MODEL = 2 * MB;
const MAX_TEX_SET = 4 * MB;
const MAX_HDRI = 6 * MB;
const MAX_INITIAL = 25 * MB;

const DISALLOWED_LICENSE_RE = /\b(cc[- ]by[- ]nc|cc[- ]by[- ]nd|noncommercial|no[- ]?derivatives|\bnc\b|\bnd\b)\b/i;

function walkFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

function fmtSize(bytes) {
  return bytes >= MB ? `${(bytes / MB).toFixed(2)} MB` : `${(bytes / 1024).toFixed(1)} KB`;
}

const errors = [];
const warnings = [];

// 1. Validate runtime decoders exist
const requiredDecoders = [
  'public/assets/basis/basis_transcoder.js',
  'public/assets/basis/basis_transcoder.wasm',
  'public/assets/draco/draco_decoder.js',
  'public/assets/draco/draco_decoder.wasm',
  'public/assets/draco/draco_wasm_wrapper.js',
  'public/assets/draco/gltf/draco_decoder.js',
  'public/assets/draco/gltf/draco_decoder.wasm',
  'public/assets/draco/gltf/draco_wasm_wrapper.js',
];
for (const rel of requiredDecoders) {
  if (!fs.existsSync(path.join(ROOT, rel))) {
    errors.push(`Missing runtime decoder: ${rel}`);
  }
}

// 2. Validate CREDITS.md exists & check licence policy
if (!fs.existsSync(CREDITS_PATH)) {
  errors.push('Missing CREDITS.md at repository root.');
}
const creditsRaw = fs.existsSync(CREDITS_PATH) ? fs.readFileSync(CREDITS_PATH, 'utf8') : '';
const creditsRows = creditsRaw
  .split(/\r?\n/)
  .filter((line) => line.startsWith('|') && !line.includes('---') && !line.startsWith('| Asset Name'));

for (const row of creditsRows) {
  const cells = row.split('|').slice(1, -1).map((c) => c.trim());
  const licenseCol = cells[4] ?? '';
  if (DISALLOWED_LICENSE_RE.test(licenseCol)) {
    errors.push(`Disallowed licence (NC/ND) in CREDITS.md row: "${cells[0]}" (${licenseCol})`);
  }
}

// 3. Parse manifest paths from src/config/assetManifest.ts
const manifestRaw = fs.readFileSync(MANIFEST_PATH, 'utf8');
const licenseAssignments = [...manifestRaw.matchAll(/license:\s*'([^']+)'/g)].map((m) => m[1]);
for (const lic of licenseAssignments) {
  if (DISALLOWED_LICENSE_RE.test(lic)) {
    errors.push(`Disallowed licence in assetManifest.ts: "${lic}"`);
  }
}

const modelEntries = [...manifestRaw.matchAll(/modelEntry\('([^']+)',\s*'([^']+)',\s*'([^']+)'/g)].map((m) => ({
  id: m[1],
  category: m[2],
  rel: `public/assets/models/${m[2]}/${m[3]}`,
}));
const textureFolders = [...manifestRaw.matchAll(/textureEntry\('([^']+)',\s*'([^']+)'/g)].map((m) => ({
  id: `tex-${m[1]}`,
  folder: m[2],
  relDir: `public/assets/textures/${m[2]}`,
}));
const hdriEntries = [...manifestRaw.matchAll(/hdriEntry\('([^']+)'\)/g)].flatMap((m) => [
  { id: `hdri-${m[1]}-2k`, rel: `public/assets/hdri/${m[1]}-2k.hdr` },
  { id: `hdri-${m[1]}-1k`, rel: `public/assets/hdri/${m[1]}-1k.hdr` },
]);

let presentCount = 0;
let missingCount = 0;
let totalAssetBytes = 0;

for (const m of modelEntries) {
  const full = path.join(ROOT, m.rel);
  if (fs.existsSync(full)) {
    const size = fs.statSync(full).size;
    totalAssetBytes += size;
    presentCount += 1;
    if (size > MAX_MODEL) {
      errors.push(`Model exceeds 2 MB budget: ${m.rel} (${fmtSize(size)})`);
    }
    const baseName = path.basename(m.rel);
    if (!creditsRaw.includes(m.rel) && !creditsRaw.includes(baseName)) {
      errors.push(`Missing CREDITS.md entry for ${m.rel}`);
    }
  } else {
    missingCount += 1;
    const msg = `Pending model: ${m.rel}`;
    if (REQUIRE_ALL) errors.push(msg);
    else warnings.push(msg);
  }
}

for (const t of textureFolders) {
  const dir = path.join(ROOT, t.relDir);
  const files = walkFiles(dir).filter((f) => !f.toLowerCase().endsWith('.md'));
  if (files.length > 0) {
    const setBytes = files.reduce((sum, f) => sum + fs.statSync(f).size, 0);
    totalAssetBytes += setBytes;
    presentCount += 1;
    if (setBytes > MAX_TEX_SET) {
      errors.push(`Texture set exceeds 4 MB budget: ${t.relDir}/ (${fmtSize(setBytes)})`);
    }
    if (!creditsRaw.includes(t.relDir) && !creditsRaw.includes(`textures/${t.folder}`)) {
      errors.push(`Missing CREDITS.md entry for texture set ${t.relDir}/`);
    }
  } else {
    missingCount += 1;
    const msg = `Pending texture set: ${t.relDir}/`;
    if (REQUIRE_ALL) errors.push(msg);
    else warnings.push(msg);
  }
}

for (const h of hdriEntries) {
  const full = path.join(ROOT, h.rel);
  if (fs.existsSync(full)) {
    const size = fs.statSync(full).size;
    totalAssetBytes += size;
    presentCount += 1;
    if (size > MAX_HDRI) {
      errors.push(`HDRI exceeds 6 MB budget: ${h.rel} (${fmtSize(size)})`);
    }
    const baseName = path.basename(h.rel);
    if (!creditsRaw.includes(h.rel) && !creditsRaw.includes(baseName)) {
      errors.push(`Missing CREDITS.md entry for ${h.rel}`);
    }
  } else {
    missingCount += 1;
    const msg = `Pending HDRI: ${h.rel}`;
    if (REQUIRE_ALL) errors.push(msg);
    else warnings.push(msg);
  }
}

// 4. Verify every non-README file inside public/assets/ has a CREDITS.md entry
const allPublicAssets = walkFiles(PUBLIC_ASSETS).filter((f) => !f.toLowerCase().endsWith('.md'));
for (const abs of allPublicAssets) {
  const rel = path.relative(ROOT, abs).replace(/\\/g, '/');
  const dirRel = path.posix.dirname(rel) + '/';
  const base = path.basename(rel);
  const credited =
    creditsRaw.includes(rel) ||
    creditsRaw.includes(dirRel) ||
    creditsRaw.includes(base) ||
    (rel.includes('/draco/gltf/') && creditsRaw.includes('public/assets/draco/'));
  if (!credited) {
    errors.push(`Uncredited asset file in public/assets/: ${rel} (add a row to CREDITS.md)`);
  }
}

if (totalAssetBytes > MAX_INITIAL) {
  errors.push(`Total public/assets payload (${fmtSize(totalAssetBytes)}) exceeds 25 MB initial download budget.`);
}

console.log(`[assets:check] Present manifest entries: ${presentCount}`);
console.log(`[assets:check] Pending manifest entries: ${missingCount}${REQUIRE_ALL ? ' (strict mode)' : ' (fallback active)'}`);
console.log(`[assets:check] Total non-decoder asset size: ${fmtSize(totalAssetBytes)} / 25.00 MB budget`);
console.log(`[assets:check] Non-README files scanned: ${allPublicAssets.length}`);

if (warnings.length > 0 && !REQUIRE_ALL) {
  console.log(`[assets:check] ${warnings.length} optional assets not yet added (procedural fallbacks will render).`);
}

if (errors.length > 0) {
  console.error('\n[assets:check] FAILED:');
  for (const err of errors) console.error(`  - ${err}`);
  process.exit(1);
}

console.log('\n[assets:check] PASSED');
