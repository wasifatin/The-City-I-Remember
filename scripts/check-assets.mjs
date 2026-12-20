#!/usr/bin/env node
/** Verifies that every asset in the generated manifest exists, flags oversized files, and checks CREDITS.md. */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.env.ASSET_ROOT ?? process.cwd();
const mp = path.join(ROOT, 'src/config/assetManifest.generated.json');
if (!fs.existsSync(mp)) {
  console.error('No manifest yet. Run: npm run assets:fetch');
  process.exit(1);
}
const m = JSON.parse(fs.readFileSync(mp, 'utf8'));
const files = [];
Object.values(m.hdri ?? {}).forEach((r) => Object.values(r).forEach((f) => files.push(f)));
Object.values(m.textures ?? {}).forEach((r) => Object.values(r).forEach((f) => files.push(f)));
Object.values(m.models ?? {}).forEach((f) => files.push(f));
let bad = 0;
let total = 0;
for (const f of files) {
  const p = path.join(ROOT, 'public', f);
  if (!fs.existsSync(p)) {
    console.error(`MISSING  ${f}`);
    bad++;
    continue;
  }
  const size = fs.statSync(p).size;
  total += size;
  const limit = f.endsWith('.glb') ? 2 : f.endsWith('.hdr') ? 12 : 1.5;
  if (size > limit * 1024 * 1024) console.warn(`LARGE    ${f} (${(size / 1048576).toFixed(1)} MB)`);
}
const credits = fs.existsSync(path.join(ROOT, 'CREDITS.md')) ? fs.readFileSync(path.join(ROOT, 'CREDITS.md'), 'utf8') : '';
if (!credits.includes('| Asset |')) {
  console.error('CREDITS.md missing or empty');
  bad++;
}
console.log(`${files.length} assets, ${(total / 1048576).toFixed(1)} MB total, ${bad} problem(s).`);
process.exit(bad ? 1 : 0);
