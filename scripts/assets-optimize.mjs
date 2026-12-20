import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = process.cwd();
const MODELS_DIR = path.join(ROOT, 'public', 'assets', 'models');
const BACKUP_DIR = path.join(ROOT, 'assets-src', 'models');

function walkGlbs(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkGlbs(full));
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.glb')) {
      results.push(full);
    }
  }
  return results;
}

function hasCommand(cmd, args = ['--version']) {
  const res = spawnSync(cmd, args, { stdio: 'ignore', shell: process.platform === 'win32' });
  return res.status === 0;
}

const files = walkGlbs(MODELS_DIR);
if (files.length === 0) {
  console.log('[assets:optimize] No .glb files found in public/assets/models/.');
  console.log('Drop models into public/assets/models/{buildings,nature,props,animals,people}/ and re-run.');
  console.log('See docs/ASSETS.md for exact asset names, sources, and target polycounts.');
  process.exit(0);
}

const hasGltfTransform = hasCommand('gltf-transform');
const hasToktx = hasCommand('toktx', ['--version']);

if (!hasGltfTransform) {
  console.error('[assets:optimize] gltf-transform CLI not found on PATH.');
  console.error('Install it globally with: npm install -g @gltf-transform/cli');
  console.error('Docs: https://gltf-transform.dev');
  process.exit(1);
}

console.log(`[assets:optimize] Found ${files.length} model(s). toktx available: ${hasToktx ? 'yes' : 'no'}`);

for (const file of files) {
  const rel = path.relative(MODELS_DIR, file);
  const backupPath = path.join(BACKUP_DIR, rel);
  const isHeroBuilding = rel.split(path.sep)[0] === 'buildings';
  const maxTex = isHeroBuilding ? 2048 : 1024;

  if (!fs.existsSync(backupPath)) {
    fs.mkdirSync(path.dirname(backupPath), { recursive: true });
    fs.copyFileSync(file, backupPath);
    console.log(`  backed up -> assets-src/models/${rel.replace(/\\/g, '/')}`);
  }

  const beforeBytes = fs.statSync(file).size;
  const tmpOut = `${file}.opt.glb`;
  const steps = [
    ['dedupe', file, tmpOut],
    ['prune', tmpOut, tmpOut],
    ['resize', '--width', String(maxTex), '--height', String(maxTex), tmpOut, tmpOut],
    ['meshopt', tmpOut, tmpOut],
  ];
  if (hasToktx) {
    steps.push(['ktx2', tmpOut, tmpOut]);
  }

  let ok = true;
  for (const args of steps) {
    const res = spawnSync('gltf-transform', args, {
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });
    if (res.status !== 0) {
      console.error(`  FAILED step "${args[0]}" on ${rel}`);
      ok = false;
      break;
    }
  }

  if (ok && fs.existsSync(tmpOut)) {
    fs.renameSync(tmpOut, file);
    const afterBytes = fs.statSync(file).size;
    console.log(
      `  optimized ${rel.replace(/\\/g, '/')}: ${(beforeBytes / 1024).toFixed(1)} KB -> ${(afterBytes / 1024).toFixed(1)} KB (max tex ${maxTex}px)`
    );
  } else {
    if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut);
    process.exitCode = 1;
  }
}
