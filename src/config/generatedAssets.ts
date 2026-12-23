import generatedManifest from './assetManifest.generated.json';

function collectGeneratedPaths(): Set<string> {
  const paths = new Set<string>();
  const data = generatedManifest as {
    hdri?: Record<string, Record<string, string>>;
    textures?: Record<string, Record<string, string>>;
    models?: Record<string, string>;
  };

  if (data.hdri) {
    Object.values(data.hdri).forEach((group) => {
      Object.values(group).forEach((url) => paths.add(url));
    });
  }
  if (data.textures) {
    Object.values(data.textures).forEach((group) => {
      Object.values(group).forEach((url) => paths.add(url));
    });
  }
  if (data.models) {
    Object.values(data.models).forEach((url) => paths.add(url));
  }
  return paths;
}

export const GENERATED_ASSET_PATHS: ReadonlySet<string> = collectGeneratedPaths();

/**
 * Returns true if `url` corresponds to an asset present in `public/` according
 * to `assetManifest.generated.json`. Used in browser production builds to avoid
 * wasteful HTTP probes against SPA fallback rewrites for optional files.
 */
export function hasGeneratedAsset(url: string | undefined | null): boolean {
  if (!url) return false;
  return GENERATED_ASSET_PATHS.has(url);
}
