// Build only the distant mesh variants. The source GLBs and their maps are untouched.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { compactPrimitive } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const root = 'public/assets/models';
const variants = [];
for (const name of (await readdir(root, {recursive:true})).sort()) {
  const path = name.replaceAll('\\', '/');
  if (!path.endsWith('.glb')) continue;
  const source = join(root, name);
  const json = await io.readAsJSON(source);
  if (json.json.extensionsUsed?.some(x => /compression/i.test(x))) continue;
  const doc = await io.readJSON(json);
  const scene = doc.getRoot();
  if (scene.listSkins().length || scene.listAnimations().length) continue;
  const images = scene.listTextures().map(t => Buffer.from(t.getImage()));
  let before = 0, after = 0;
  for (const mesh of scene.listMeshes()) for (const prim of mesh.listPrimitives()) {
    const index = prim.getIndices();
    const pos = prim.getAttribute('POSITION');
    if (!index || prim.getMode() !== 4 || prim.listTargets().length || !(pos.getArray() instanceof Float32Array)) continue;
    const indices = Uint32Array.from(index.getArray());
    before += indices.length;
    if (indices.length < 240) { after += indices.length; continue; }
    const uv = prim.getAttribute('TEXCOORD_0');
    const weights = uv ? [0.08,0.08] : [];
    const ratio = /^(people|animals)\//.test(path) ? 0.42 : 0.16;
    const [lod] = MeshoptSimplifier.simplifyWithAttributes(
      indices, pos.getArray(), 3, uv ? Float32Array.from(uv.getArray()) : new Float32Array(),
      weights.length, weights, null, Math.floor(indices.length * ratio / 3)*3,
      0.035, ['Permissive','Prune']
    );
    if (lod.length < 12) { after += indices.length; continue; }
    after += lod.length;
    prim.setIndices(index.clone().setArray(pos.getCount() < 65535 ? Uint16Array.from(lod) : lod));
    compactPrimitive(prim);
  }
  if (before - after < 300) continue;
  for (const accessor of scene.listAccessors()) {
    if (accessor.listParents().length === 1 && accessor.listParents()[0] === scene) accessor.dispose();
  }
  const dest = join('public/overview', path);
  await mkdir(dirname(dest), {recursive:true});
  await io.write(dest, doc);
  const check = (await io.read(dest)).getRoot().listTextures();
  if (check.length !== images.length || images.some((img,i) => !img.equals(check[i].getImage()))) {
    throw new Error('Texture mismatch ' + name);
  }
  variants.push('/assets/models/' + path);
  console.log(path, before/3, after/3);
}
await writeFile('src/config/overviewModels.json', JSON.stringify(variants, null, 2)+'\n');
