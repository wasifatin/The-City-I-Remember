// Pure helpers that understand the Poly Haven and ambientCG API responses (CC0 sources). Kept free of I/O so they can be unit-tested.

export function pickHdri(files, res) {
  const entry = files?.hdri?.[res]?.hdr;
  return entry?.url ? { url: entry.url } : null;
}

/** Returns { gltf: {url}, include: { relativePath: url } } for a Poly Haven model, preferring the requested resolution. */
export function pickModel(files, res = '1k') {
  const set = files?.gltf?.[res] ?? files?.gltf?.['2k'] ?? files?.gltf?.['4k'];
  const g = set?.gltf;
  if (!g?.url) return null;
  const include = {};
  Object.entries(g.include ?? {}).forEach(([rel, v]) => {
    if (v?.url) include[rel] = v.url;
  });
  return { gltf: { url: g.url }, include };
}

/** ambientCG full_json -> { assetId, url } for the requested resolution (for example "1K-JPG"). */
export function pickAmbientDownload(json, resolution = '1K') {
  const asset = json?.foundAssets?.[0];
  if (!asset) return null;
  const downloads = asset?.downloadFolders?.default?.downloadFiletypeCategories?.zip?.downloads ?? [];
  const wanted = `${resolution}-JPG`;
  const hit = downloads.find((d) => d.attribute === wanted) ?? downloads.find((d) => /JPG$/.test(d.attribute ?? ''));
  return hit?.fullDownloadPath ? { assetId: asset.assetId, url: hit.fullDownloadPath } : null;
}

/** Maps zip entry names such as Bricks059_1K-JPG_NormalGL.jpg to our standard map names. */
export function classifyTextureFile(name) {
  const n = name.toLowerCase();
  if (!/\.(jpg|jpeg|png)$/.test(n)) return null;
  if (n.includes('_color')) return 'color';
  if (n.includes('_normalgl')) return 'normal';
  if (n.includes('_roughness')) return 'roughness';
  if (n.includes('_ambientocclusion')) return 'ao';
  if (n.includes('_displacement')) return 'displacement';
  return null;
}

/** Picks the most-downloaded Poly Haven model whose name, id or tags match any keyword. */
export function pickByKeywords(assets, keywords) {
  const kws = keywords.map((k) => k.toLowerCase());
  const scored = Object.entries(assets ?? {})
    .filter(([id, a]) => {
      const hay = [id, a?.name ?? '', ...(a?.tags ?? []), ...(a?.categories ?? [])].join(' ').toLowerCase().replace(/_/g, ' ');
      return kws.some((k) => hay.includes(k.replace(/_/g, ' ')));
    })
    .sort((a, b) => (b[1]?.download_count ?? 0) - (a[1]?.download_count ?? 0));
  return scored.length ? scored[0][0] : null;
}
