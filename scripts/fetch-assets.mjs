#!/usr/bin/env node
/**
 * One-command, repeatable asset fetcher (CC0 sources only: Poly Haven and ambientCG).
 *   npm run assets:fetch              everything
 *   npm run assets:fetch -- --only=hdri|textures|models
 *   npm run assets:fetch -- --dry-run
 * Safe to re-run: existing files are skipped. Writes CREDITS.md and src/config/assetManifest.generated.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import AdmZip from 'adm-zip';
import sharp from 'sharp';
import { classifyTextureFile, pickAmbientDownload, pickByKeywords, pickHdri, pickModel } from './lib/sources.mjs';

const args = process.argv.slice(2);
const DRY = args.includes('--dry-run');
const ONLY = (args.find((a) => a.startsWith('--only=')) ?? '').split('=')[1] || null;
const ROOT = process.env.ASSET_ROOT ?? process.cwd();
const PH = process.env.POLYHAVEN_API ?? 'https://api.polyhaven.com';
const AMBIENT = process.env.AMBIENTCG_API ?? 'https://ambientcg.com/api/v2/full_json';
const cfg = JSON.parse(fs.readFileSync(new URL('./assets.config.json', import.meta.url), 'utf8'));
const OUT = path.join(ROOT, cfg.outDir);
const manifestPath = path.join(ROOT, 'src/config/assetManifest.generated.json');
const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : { hdri: {}, textures: {}, models: {} };
const credits = new Map();
const problems = [];

const log = (m) => console.log(m);
const rel = (p) => '/' + path.relative(path.join(ROOT, 'public'), p).split(path.sep).join('/');

async function http(url, asJson = true) {
  let last;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'the-city-i-remember-asset-fetcher' } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return asJson ? await r.json() : Buffer.from(await r.arrayBuffer());
    } catch (e) {
      last = e;
      await new Promise((res) => setTimeout(res, 800 * (i + 1)));
    }
  }
  throw new Error(`${url}: ${last?.message ?? last}`);
}
async function save(url, dest) {
  if (fs.existsSync(dest)) return;
  if (DRY) return log(`  [dry-run] ${url} -> ${dest}`);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, await http(url, false));
}
const addCredit = (name, author, source, url) => credits.set(name, { name, author, source, url, licence: 'CC0 1.0' });

async function phCredit(id, label) {
  try {
    const info = await http(`${PH}/info/${id}`);
    addCredit(label, Object.keys(info.authors ?? { 'Poly Haven contributors': 1 }).join(', '), 'Poly Haven', `https://polyhaven.com/a/${id}`);
  } catch {
    addCredit(label, 'Poly Haven contributors', 'Poly Haven', `https://polyhaven.com/a/${id}`);
  }
}

async function doHdri() {
  let all = null;
  for (const [name, spec] of Object.entries(cfg.hdri)) {
    try {
      let id = spec.id;
      let files = await http(`${PH}/files/${id}`).catch(() => null);
      if (!files?.hdri) {
        all ??= await http(`${PH}/assets?t=hdris`);
        id = pickByKeywords(all, spec.keywords);
        if (!id) throw new Error('no matching HDRI');
        files = await http(`${PH}/files/${id}`);
      }
      for (const res of cfg.hdriResolutions) {
        const hit = pickHdri(files, res);
        if (!hit) continue;
        const dest = path.join(OUT, 'hdri', `${name}-${res}.hdr`);
        await save(hit.url, dest);
        manifest.hdri[name] = { ...(manifest.hdri[name] ?? {}), [res]: rel(dest) };
      }
      await phCredit(id, `HDRI: ${name} (${id})`);
      log(`✓ hdri ${name} (${id})`);
    } catch (e) {
      problems.push(`hdri ${name}: ${e.message}`);
    }
  }
}

async function doTextures() {
  for (const [name, spec] of Object.entries(cfg.textures)) {
    try {
      let dl = null;
      if (spec.id) dl = pickAmbientDownload(await http(`${AMBIENT}?id=${spec.id}&include=downloadData`).catch(() => null), cfg.textureResolution);
      if (!dl && spec.query) {
        const q = encodeURIComponent(spec.query);
        dl = pickAmbientDownload(await http(`${AMBIENT}?q=${q}&type=Material&sort=Popular&limit=1&include=downloadData`), cfg.textureResolution);
      }
      if (!dl) throw new Error('not found on ambientCG');
      const dir = path.join(OUT, 'textures', name);
      const maps = {};
      if (fs.existsSync(path.join(dir, 'color.webp'))) {
        ['color', 'normal', 'roughness', 'ao'].forEach((m) => fs.existsSync(path.join(dir, `${m}.webp`)) && (maps[m] = rel(path.join(dir, `${m}.webp`))));
      } else if (DRY) {
        log(`  [dry-run] ${dl.url} -> ${dir}`);
      } else {
        const zip = new AdmZip(await http(dl.url, false));
        fs.mkdirSync(dir, { recursive: true });
        for (const entry of zip.getEntries()) {
          const kind = classifyTextureFile(entry.entryName);
          if (!kind || kind === 'displacement') continue;
          const dest = path.join(dir, `${kind}.webp`);
          await sharp(entry.getData()).webp({ quality: kind === 'color' ? 86 : 80 }).toFile(dest);
          maps[kind] = rel(dest);
        }
        if (!maps.color) throw new Error('zip had no colour map');
      }
      manifest.textures[name] = maps;
      addCredit(`Texture: ${name} (${dl.assetId})`, 'ambientCG / Lennart Demes', 'ambientCG', `https://ambientcg.com/view?id=${dl.assetId}`);
      log(`✓ texture ${name} (${dl.assetId})`);
    } catch (e) {
      problems.push(`texture ${name}: ${e.message}`);
    }
  }
}

async function doModels() {
  let all = null;
  for (const [name, spec] of Object.entries(cfg.models)) {
    try {
      all ??= await http(`${PH}/assets?t=models`);
      const id = spec.id ?? pickByKeywords(all, spec.keywords);
      if (!id) throw new Error(`no Poly Haven model matches ${spec.keywords.join('/')}`);
      const model = pickModel(await http(`${PH}/files/${id}`), '1k');
      if (!model) throw new Error(`${id}: no glTF files`);
      const dir = path.join(OUT, 'models', spec.dir, name);
      const final = path.join(OUT, 'models', spec.dir, `${name}.glb`);
      if (!fs.existsSync(final)) {
        await save(model.gltf.url, path.join(dir, `${name}.gltf`));
        for (const [relPath, url] of Object.entries(model.include)) await save(url, path.join(dir, relPath));
      }
      manifest.models[name] = rel(final);
      await phCredit(id, `Model: ${name} (${id})`);
      log(`✓ model ${name} (${id})  -> run npm run assets:optimize to pack it into ${name}.glb`);
    } catch (e) {
      problems.push(`model ${name}: ${e.message}`);
    }
  }
}

if (!ONLY || ONLY === 'hdri') await doHdri();
if (!ONLY || ONLY === 'textures') await doTextures();
if (!ONLY || ONLY === 'models') await doModels();

if (!DRY) {
  fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  const creditsPath = path.join(ROOT, 'CREDITS.md');
  const existing = fs.existsSync(creditsPath) ? fs.readFileSync(creditsPath, 'utf8') : '';
  const manual = existing.split('<!-- AUTO-GENERATED BELOW -->')[0].trimEnd();
  const rows = [...credits.values()].map((c) => `| ${c.name} | ${c.author} | [${c.source}](${c.url}) | ${c.licence} |`);
  fs.writeFileSync(
    creditsPath,
    `${manual || '# Credits\n\nAdd manually downloaded assets (Kenney, Quaternius, Mixamo, Sketchfab CC-BY) above the marker line.'}\n\n<!-- AUTO-GENERATED BELOW -->\n\n| Asset | Author | Source | Licence |\n|---|---|---|---|\n${rows.join('\n')}\n`
  );
}
log(problems.length ? `\nFinished with ${problems.length} problem(s):\n - ${problems.join('\n - ')}` : '\nAll assets fetched.');
process.exit(problems.length && !DRY ? 2 : 0);
