export const config = {
  runtime: 'edge',
};

function escapeXml(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export default async function handler(req: Request): Promise<Response> {
  const origin = new URL(req.url).origin;
  const staticRoutes = [
    '/',
    '/archive',
    '/about',
    '/privacy',
    '/terms',
    '/guidelines',
    '/contact',
    '/support',
  ];

  const memoryIds: string[] = [];
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  const supabaseUrl = env?.VITE_SUPABASE_URL;
  const supabaseAnon = env?.VITE_SUPABASE_ANON_KEY;

  if (supabaseUrl && supabaseAnon) {
    try {
      const resp = await fetch(
        `${supabaseUrl}/rest/v1/public_memories?select=id&order=created_at.desc&limit=500`,
        {
          headers: {
            apikey: supabaseAnon,
            Authorization: `Bearer ${supabaseAnon}`,
          },
        }
      );
      if (resp.ok) {
        const rows = (await resp.json()) as { id: string }[];
        for (const r of rows) {
          if (r.id) memoryIds.push(r.id);
        }
      }
    } catch {
      // Static routes remain intact
    }
  }

  const urls = [
    ...staticRoutes.map(
      (r) =>
        `  <url>\n    <loc>${escapeXml(`${origin}${r}`)}</loc>\n    <changefreq>${r === '/' || r === '/archive' ? 'daily' : 'monthly'}</changefreq>\n  </url>`
    ),
    ...memoryIds.map(
      (id) =>
        `  <url>\n    <loc>${escapeXml(`${origin}/memory/${encodeURIComponent(id)}`)}</loc>\n    <changefreq>weekly</changefreq>\n  </url>`
    ),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>`;

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=86400',
    },
  });
}
