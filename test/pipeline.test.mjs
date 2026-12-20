import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const execFileAsync = promisify(execFile);
import AdmZip from 'adm-zip';
import sharp from 'sharp';
import { Document, NodeIO } from '@gltf-transform/core';
import { classifyTextureFile, pickAmbientDownload, pickByKeywords, pickHdri, pickModel } from '../scripts/lib/sources.mjs';

test('parsers understand the documented API shapes', () => {
  assert.equal(pickHdri({ hdri: { '2k': { hdr: { url: 'u2' } } } }, '2k').url, 'u2');
  assert.equal(pickHdri({ hdri: {} }, '2k'), null);
  const m = pickModel({ gltf: { '1k': { gltf: { url: 'g', include: { 'a.bin': { url: 'b' } } } } } }, '1k');
  assert.deepEqual(m, { gltf: { url: 'g' }, include: { 'a.bin': 'b' } });
  const dl = pickAmbientDownload({ foundAssets: [{ assetId: 'X1', downloadFolders: { default: { downloadFiletypeCategories: { zip: { downloads: [{ attribute: '1K-JPG', fullDownloadPath: 'zip1' }, { attribute: '2K-JPG', fullDownloadPath: 'zip2' }] } } } } }] }, '1K');
  assert.deepEqual(dl, { assetId: 'X1', url: 'zip1' });
  assert.equal(classifyTextureFile('Bricks059_1K-JPG_NormalGL.jpg'), 'normal');
  assert.equal(classifyTextureFile('Bricks059_1K-JPG_NormalDX.jpg'), null);
  assert.equal(pickByKeywords({ a: { name: 'Old Bench', tags: [], download_count: 5 }, b: { name: 'Park bench', tags: [], download_count: 50 } }, ['bench']), 'b');
});

test('fetch -> optimize -> check works end to end against a mock server', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'assets-'));
  // synthetic model (triangle + texture) written as separate .gltf files to serve
  const doc = new Document();
  const buf = doc.createBuffer();
  const pos = doc.createAccessor().setType('VEC3').setArray(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0])).setBuffer(buf);
  const png = await sharp({ create: { width: 2048, height: 2048, channels: 3, background: '#996633' } }).jpeg().toBuffer();
  const tex = doc.createTexture('diff').setImage(new Uint8Array(png)).setMimeType('image/jpeg');
  const mat = doc.createMaterial().setBaseColorTexture(tex);
  const prim = doc.createPrimitive().setAttribute('POSITION', pos).setMaterial(mat);
  const mesh = doc.createMesh().addPrimitive(prim);
  doc.createScene().addChild(doc.createNode().setMesh(mesh));
  const served = path.join(tmp, 'served');
  fs.mkdirSync(served, { recursive: true });
  await new NodeIO().write(path.join(served, 'bench.gltf'), doc);
  const servedFiles = fs.readdirSync(served);
  const bin = servedFiles.find((f) => f.endsWith('.bin'));
  const img = servedFiles.find((f) => /\.(jpg|jpeg)$/.test(f));

  // synthetic ambientCG zip
  const zip = new AdmZip();
  const small = await sharp({ create: { width: 64, height: 64, channels: 3, background: '#888' } }).jpeg().toBuffer();
  ['Color', 'NormalGL', 'NormalDX', 'Roughness', 'AmbientOcclusion', 'Displacement'].forEach((k) => zip.addFile(`Bricks059_1K-JPG_${k}.jpg`, small));
  const hdr = Buffer.from('#?RADIANCE\nFAKE');

  const server = http.createServer((req, res) => {
    const base = `http://127.0.0.1:${server.address().port}`;
    const u = new URL(req.url, base);
    const json = (o) => (res.setHeader('content-type', 'application/json'), res.end(JSON.stringify(o)));
    if (u.pathname === '/ph/assets') return json({ park_bench_01: { name: 'Park Bench', tags: ['bench'], download_count: 9 } });
    if (u.pathname === '/ph/files/park_bench_01') return json({ gltf: { '1k': { gltf: { url: `${base}/f/bench.gltf`, include: { [bin]: { url: `${base}/f/${bin}` }, [img]: { url: `${base}/f/${img}` } } } } } });
    if (u.pathname.startsWith('/ph/files/')) return json(u.pathname.includes('missing') ? {} : { hdri: { '1k': { hdr: { url: `${base}/f/sky.hdr` } }, '2k': { hdr: { url: `${base}/f/sky.hdr` } } } });
    if (u.pathname.startsWith('/ph/info/')) return json({ name: 'x', authors: { 'Test Author': 'All' } });
    if (u.pathname === '/ph/hdris') return json({});
    if (u.pathname === '/ambient') return json({ foundAssets: [{ assetId: 'Bricks059', downloadFolders: { default: { downloadFiletypeCategories: { zip: { downloads: [{ attribute: '1K-JPG', fullDownloadPath: `${base}/f/tex.zip` }] } } } } }] });
    if (u.pathname === '/f/tex.zip') return res.end(zip.toBuffer());
    if (u.pathname === '/f/sky.hdr') return res.end(hdr);
    if (u.pathname.startsWith('/f/')) {
      const name = path.basename(u.pathname);
      const p = path.join(served, name);
      return fs.existsSync(p) ? res.end(fs.readFileSync(p)) : ((res.statusCode = 404), res.end());
    }
    res.statusCode = 404;
    res.end();
  });
  await new Promise((r) => server.listen(0, r));
  const port = server.address().port;
  const root = path.join(tmp, 'proj');
  fs.mkdirSync(root);
  // trimmed config via a temp copy of the scripts
  const scripts = path.join(root, 'scripts');
  fs.cpSync(path.resolve('scripts'), scripts, { recursive: true });
  try {
    fs.symlinkSync(path.resolve('node_modules'), path.join(root, 'node_modules'), 'junction');
    fs.writeFileSync(path.join(root, 'package.json'), '{"type":"module"}');
    fs.writeFileSync(
      path.join(scripts, 'assets.config.json'),
      JSON.stringify({ outDir: 'public/assets', textureResolution: '1K', hdriResolutions: ['1k', '2k'], hdri: { day: { id: 'sky_ok' } }, textures: { brick: { id: 'Bricks059' } }, models: { bench: { dir: 'props', keywords: ['bench'] } } })
    );
    const env = { ...process.env, ASSET_ROOT: root, POLYHAVEN_API: `http://127.0.0.1:${port}/ph`, AMBIENTCG_API: `http://127.0.0.1:${port}/ambient` };
    const run = async (f) => (await execFileAsync('node', [path.join(scripts, f)], { cwd: root, env, encoding: 'utf8' })).stdout;
    await run('fetch-assets.mjs');
    assert.ok(fs.existsSync(path.join(root, 'public/assets/hdri/day-2k.hdr')));
    for (const m of ['color', 'normal', 'roughness', 'ao']) assert.ok(fs.existsSync(path.join(root, `public/assets/textures/brick/${m}.webp`)), m);
    assert.ok(!fs.existsSync(path.join(root, 'public/assets/textures/brick/displacement.webp')));
    assert.ok(fs.existsSync(path.join(root, 'public/assets/models/props/bench/bench.gltf')));
    const out = await run('optimize-models.mjs');
    const glb = path.join(root, 'public/assets/models/props/bench.glb');
    assert.ok(fs.existsSync(glb), out);
    assert.ok(fs.statSync(glb).size < png.length, 'texture should have been shrunk');
    assert.ok(!fs.existsSync(path.join(root, 'public/assets/models/props/bench')), 'source folder removed after packing');
    const again = await run('optimize-models.mjs');
    assert.match(again, /already optimized 1/);
    await run('fetch-assets.mjs'); // idempotent re-run
    const check = await run('check-assets.mjs');
    assert.match(check, /0 problem/);
    assert.match(fs.readFileSync(path.join(root, 'CREDITS.md'), 'utf8'), /Test Author/);
  } finally {
    server.closeAllConnections?.();
    server.close();
  }
});
