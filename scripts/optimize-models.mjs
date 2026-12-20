#!/usr/bin/env node
/**
 * Packs and compresses every model under public/assets/models into a small .glb (no external tools needed):
 * dedupe, prune, textures resized to WebP, Meshopt geometry compression. Re-runnable (already optimized files are skipped).
 *   npm run assets:optimize
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, textureCompress } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const ROOT = process.env.ASSET_ROOT ?? process.cwd();
const MODELS = path.join(ROOT, 'public/assets/models');
const BACKUP = path.join(ROOT, 'assets-src');
const MAX_TEX = Number(process.env.MAX_TEXTURE ?? 1024);

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
}

let packed = 0;
let skipped = 0;
for (const file of walk(MODELS).filter((f) => /\.(gltf|glb)$/i.test(f))) {
  const isGltf = file.toLowerCase().endsWith('.gltf');
  const out = isGltf ? path.join(path.dirname(path.dirname(file)), `${path.basename(file, '.gltf')}.glb`) : file;
  try {
    const doc = await io.read(file);
    if (!isGltf && doc.getRoot().getExtras()?.cityOptimized) {
      skipped++;
      continue;
    }
    await doc.transform(
      dedup(),
      prune(),
      textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [MAX_TEX, MAX_TEX], quality: 82 }),
      meshopt({ encoder: MeshoptEncoder, level: 'medium' })
    );
    doc.getRoot().setExtras({ ...doc.getRoot().getExtras(), cityOptimized: true });
    const before = fs.statSync(file).size;
    fs.mkdirSync(path.join(BACKUP, path.relative(ROOT, path.dirname(file))), { recursive: true });
    fs.copyFileSync(file, path.join(BACKUP, path.relative(ROOT, file)));
    await io.write(out, doc);
    if (isGltf) fs.rmSync(path.dirname(file), { recursive: true, force: true });
    console.log(`✓ ${path.relative(ROOT, out)}  ${(before / 1024).toFixed(0)} KB -> ${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
    packed++;
  } catch (e) {
    console.error(`✗ ${path.relative(ROOT, file)}: ${e.message}`);
    process.exitCode = 2;
  }
}
console.log(`Optimized ${packed}, already optimized ${skipped}.`);
