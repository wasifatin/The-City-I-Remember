export const config = {
  runtime: 'edge',
};

function escapeMeta(input: string): string {
  return input
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export default async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const memoryId = decodeURIComponent(url.searchParams.get('id') ?? '').trim();

  let title = 'A Memory in The City I Remember';
  let excerpt = 'Every memory deserves a place to live.';
  let year = '';
  let district = 'city';

  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  const supabaseUrl = env?.VITE_SUPABASE_URL;
  const supabaseAnon = env?.VITE_SUPABASE_ANON_KEY;
  if (supabaseUrl && supabaseAnon && memoryId) {
    try {
      // Strictly queries public_memories view so private/pending/hidden and anonymous authors never appear
      const endpoint = `${supabaseUrl}/rest/v1/public_memories?id=eq.${encodeURIComponent(memoryId)}&select=id,title,story,event_year,privacy&limit=1`;
      const headers = {
        apikey: supabaseAnon,
        Authorization: `Bearer ${supabaseAnon}`,
      };
      const resp = await fetch(endpoint, { headers });
      if (resp.ok) {
        const rows = (await resp.json()) as {
          title?: string;
          story?: string;
          event_year?: number;
        }[];
        const row = rows[0];
        if (row?.title) {
          title = row.title;
          excerpt = (row.story ?? '').slice(0, 155);
          year = row.event_year ? String(row.event_year) : '';

          const bResp = await fetch(
            `${supabaseUrl}/rest/v1/buildings?memory_id=eq.${encodeURIComponent(memoryId)}&select=district_id&limit=1`,
            { headers }
          );
          if (bResp.ok) {
            const bRows = (await bResp.json()) as { district_id?: string }[];
            district = bRows[0]?.district_id ?? 'city';
          }
        }
      }
    } catch {
      // Fall back calmly without failing crawler request
    }
  }

  const safeTitle = escapeMeta(
    year ? `${title} (${year}) — The City I Remember` : `${title} — The City I Remember`
  );
  const safeExcerpt = escapeMeta(excerpt);
  const ogImg = `${url.origin}/api/og?title=${encodeURIComponent(title)}&year=${encodeURIComponent(year)}&district=${encodeURIComponent(district)}`;
  const canonicalUrl = `${url.origin}/memory/${encodeURIComponent(memoryId)}`;

  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'CreativeWork',
    name: title,
    description: excerpt,
    url: canonicalUrl,
    dateCreated: year || undefined,
    isPartOf: {
      '@type': 'WebSite',
      name: 'The City I Remember',
      url: url.origin,
    },
  });

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>${safeTitle}</title>
    <meta name="description" content="${safeExcerpt}" />
    <link rel="canonical" href="${escapeMeta(canonicalUrl)}" />
    <meta property="og:type" content="article" />
    <meta property="og:title" content="${safeTitle}" />
    <meta property="og:description" content="${safeExcerpt}" />
    <meta property="og:url" content="${escapeMeta(canonicalUrl)}" />
    <meta property="og:image" content="${escapeMeta(ogImg)}" />
    <meta property="og:image:type" content="image/svg+xml" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${safeTitle}" />
    <meta name="twitter:description" content="${safeExcerpt}" />
    <meta name="twitter:image" content="${escapeMeta(ogImg)}" />
    <script type="application/ld+json">${jsonLd}</script>
  </head>
  <body style="background:#101820;color:#F1E7D0;font-family:Georgia,serif;padding:2rem;">
    <h1>${safeTitle}</h1>
    <p>${safeExcerpt}</p>
    <p><a href="${escapeMeta(canonicalUrl)}" style="color:#D6B574;">Open in The City I Remember</a></p>
  </body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=300, s-maxage=1800',
    },
  });
}
