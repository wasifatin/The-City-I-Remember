export const config = {
  runtime: 'edge',
};

function sanitizeAndEscape(input: string, maxLen: number): string {
  // eslint-disable-next-line no-control-regex
  const cleaned = input.replace(/[\u0000-\u001F\u007F\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '').trim();
  const sliced = cleaned.length > maxLen ? `${cleaned.slice(0, maxLen).trimEnd()}…` : cleaned;
  return sliced
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export default function handler(req: Request): Response {
  const url = new URL(req.url);
  const title = sanitizeAndEscape(url.searchParams.get('title') ?? 'The City I Remember', 80);
  const year = sanitizeAndEscape((url.searchParams.get('year') ?? '').replace(/[^0-9]/g, ''), 4);
  const district = sanitizeAndEscape(
    (url.searchParams.get('district') ?? 'a living archive').replace(/-/g, ' '),
    40
  );
  const subtitle = sanitizeAndEscape(
    url.searchParams.get('subtitle') ?? 'Every memory deserves a place to live.',
    120
  );

  // Never render any author parameter so anonymous identity cannot leak into social cards
  const badge = year ? `${district.toUpperCase()} · ${year}` : district.toUpperCase();

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <radialGradient id="glow" cx="50%" cy="42%" r="60%">
      <stop offset="0%" stop-color="#273944" stop-opacity="0.95"/>
      <stop offset="70%" stop-color="#131D26" stop-opacity="1"/>
      <stop offset="100%" stop-color="#101820" stop-opacity="1"/>
    </radialGradient>
    <linearGradient id="goldLine" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#D6B574" stop-opacity="0"/>
      <stop offset="50%" stop-color="#D6B574" stop-opacity="0.7"/>
      <stop offset="100%" stop-color="#D6B574" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#glow)"/>
  <rect x="44" y="44" width="1112" height="542" rx="22" fill="none" stroke="#D6B574" stroke-opacity="0.34" stroke-width="1.5"/>
  <circle cx="980" cy="140" r="3" fill="#D6B574" opacity="0.8"/>
  <circle cx="1040" cy="180" r="2" fill="#F1E7D0" opacity="0.6"/>
  <circle cx="220" cy="130" r="2.5" fill="#A99CC7" opacity="0.7"/>
  <g fill="#18242E" stroke="#D6B574" stroke-opacity="0.22" stroke-width="1">
    <rect x="110" y="470" width="76" height="116" rx="3"/>
    <rect x="200" y="430" width="64" height="156" rx="3"/>
    <rect x="280" y="485" width="90" height="101" rx="3"/>
    <rect x="820" y="460" width="72" height="126" rx="3"/>
    <rect x="910" y="410" width="58" height="176" rx="3"/>
    <rect x="985" y="468" width="96" height="118" rx="3"/>
  </g>
  <g fill="#D6B574" opacity="0.82">
    <rect x="132" y="495" width="12" height="16" rx="1"/>
    <rect x="154" y="495" width="12" height="16" rx="1"/>
    <rect x="224" y="458" width="16" height="20" rx="1"/>
    <rect x="931" y="438" width="16" height="22" rx="1"/>
    <rect x="1014" y="495" width="14" height="16" rx="1"/>
  </g>
  <text x="600" y="155" text-anchor="middle" fill="#D6B574" font-family="sans-serif" font-size="18" letter-spacing="5">${badge}</text>
  <rect x="340" y="180" width="520" height="1.5" fill="url(#goldLine)"/>
  <text x="600" y="290" text-anchor="middle" fill="#F1E7D0" font-family="Georgia, serif" font-size="56">${title}</text>
  <text x="600" y="362" text-anchor="middle" fill="#9FB4C2" font-family="sans-serif" font-size="24">${subtitle}</text>
  <text x="600" y="540" text-anchor="middle" fill="#D6B574" font-family="Georgia, serif" font-style="italic" font-size="24">The City I Remember</text>
</svg>`;

  return new Response(svg, {
    status: 200,
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=86400',
    },
  });
}
