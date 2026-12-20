import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'assets-src', 'textures');
const OUT_DIR = path.join(ROOT, 'public', 'assets', 'textures');
const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.tif', '.tiff', '.webp']);

function hasCommand(cmd, args = ['--version']) {
  const res = spawnSync(cmd, args, { stdio: 'ignore', shell: process.platform === 'win32' });
  return res.status === 0;
}

if (!fs.existsSync(SRC_DIR)) {
  console.log('[assets:textures] No source textures folder found at assets-src/textures/.');
  console.log('Place source maps under assets-src/textures/<material>/{color,normal,roughness,ao}.png and re-run.');
  console.log('See docs/ASSETS.md for install instructions for toktx (KTX2) and cwebp/Squoosh (WebP fallback).');
  process.exit(0);
}

const materials = fs
  .readdirSync(SRC_DIR, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name);

if (materials.length === 0) {
  console.log('[assets:textures] assets-src/textures/ is empty — nothing to convert.');
  process.exit(0);
}

const hasToktx = hasCommand('toktx', ['--version']);
const hasCwebp = hasCommand('cwebp', ['-version']);

if (!hasToktx && !hasCwebp) {
  console.error('[assets:textures] Neither toktx nor cwebp found on PATH.');
  console.error('Install KTX-Software (https://github.com/KhronosGroup/KTX-Software) for .ktx2');
  console.error('or WebP tools / use Squoosh (https://squoosh.app) as fallback.');
  process.exit(1);
}

console.log(
  `[assets:textures] Converting ${materials.length} material folder(s). toktx: ${hasToktx ? 'yes' : 'no'}, cwebp: ${hasCwebp ? 'yes' : 'no'}`
);

for (const mat of materials) {
  const matSrc = path.join(SRC_DIR, mat);
  const matOut = path.join(OUT_DIR, mat);
  fs.mkdirSync(matOut, { recursive: true });

  for (const file of fs.readdirSync(matSrc)) {
    const ext = path.extname(file).toLowerCase();
    if (!IMAGE_EXT.has(ext)) continue;
    const channel = path.basename(file, ext).toLowerCase();
    const input = path.join(matSrc, file);
    const isColor = /color|albedo|diff|base/.test(channel);
    const isNormal = /normal|norm|nrm/.test(channel);
    const outStem =
      isColor ? 'color' : isNormal ? 'normal' : /rough/.test(channel) ? 'roughness' : /ao|ambient|occ/.test(channel) ? 'ao' : channel;

    if (hasToktx) {
      for (const [label, size] of [['1k', 1024], ['2k', 2048]]) {
        const outName = label === '2k' ? `${outStem}.ktx2` : `${outStem}-1k.ktx2`;
        const outPath = path.join(matOut, outName);
        const args = [
          '--t2',
          '--encode',
          isNormal ? 'uastc' : 'etc1s',
          '--assign_oetf',
          isColor ? 'srgb' : 'linear',
          '--resize',
          `${size}x${size}`,
          '--genmipmap',
          outPath,
          input,
        ];
        if (isNormal) args.splice(1, 0, '--normal_mode');
        const res = spawnSync('toktx', args, { stdio: 'inherit', shell: process.platform === 'win32' });
        if (res.status !== 0) {
          console.error(`  FAILED toktx for ${mat}/${file} (${label})`);
          process.exitCode = 1;
        }
      }
    } else if (hasCwebp) {
      for (const [label, size] of [['1k', 1024], ['2k', 2048]]) {
        const outName = label === '2k' ? `${outStem}.webp` : `${outStem}-1k.webp`;
        const outPath = path.join(matOut, outName);
        const args = ['-q', '82', '-resize', String(size), String(size), input, '-o', outPath];
        const res = spawnSync('cwebp', args, { stdio: 'inherit', shell: process.platform === 'win32' });
        if (res.status !== 0) {
          console.error(`  FAILED cwebp for ${mat}/${file} (${label})`);
          process.exitCode = 1;
        }
      }
    }
  }
}
