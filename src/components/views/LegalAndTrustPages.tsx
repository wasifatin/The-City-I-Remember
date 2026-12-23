import React, { useState } from 'react';
import { ArrowLeft, HeartHandshake, Mail, Scale, ShieldCheck } from 'lucide-react';
import { CARE_HELPLINES } from '@/config/collectionsConfig';
import { useCity } from '@/context/CityContext';
import { submitContactRequest } from '@/lib/api/cityApi';
import { SiteFooter } from '@/components/layout/SiteFooter';
import creditsMarkdown from '../../../CREDITS.md?raw';

function parseCreditRows(markdown: string): string[][] {
  return markdown
    .split(/\r?\n/)
    .filter(
      (line) =>
        line.startsWith('|') &&
        !line.includes('---') &&
        !line.startsWith('| Asset Name') &&
        !line.startsWith('| Asset |')
    )
    .map((line) =>
      line
        .split('|')
        .slice(1, -1)
        .map((cell) => cell.trim())
    )
    .filter((cells) => cells.length >= 4)
    .map((cells) => {
      if (cells.length === 4) {
        // Normalize auto-generated 4-column rows: | Asset | Author | [Label](url) | Licence |
        return [cells[0], 'public/assets/', cells[1], cells[2], cells[3], 'Auto-fetched CC0'];
      }
      return cells;
    });
}

function renderSourceCell(raw: string) {
  const mdLink = raw.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
  if (mdLink) {
    return (
      <a
        href={mdLink[2]}
        target="_blank"
        rel="noopener noreferrer"
        className="text-gold underline underline-offset-2"
      >
        {mdLink[1]}
      </a>
    );
  }
  if (raw.startsWith('http')) {
    return (
      <a
        href={raw}
        target="_blank"
        rel="noopener noreferrer"
        className="text-gold underline underline-offset-2"
      >
        {raw}
      </a>
    );
  }
  return raw;
}

const DraftReviewNotice: React.FC<{ fieldsToCustomize: string }> = ({
  fieldsToCustomize,
}) => (
  <div
    role="note"
    className="rounded-xl border border-gold/45 bg-gold/10 p-4 text-xs leading-relaxed text-cream/90"
  >
    <p className="font-ui-label font-semibold uppercase tracking-[0.14em] text-gold">
      Draft Notice — Qualified Legal Review Recommended Before Public Launch
    </p>
    <p className="mt-1.5 text-muted-blue">
      This page provides plain-language launch copy for review with qualified legal counsel. Before going live, replace:{' '}
      <span className="text-cream">{fieldsToCustomize}</span>.
    </p>
  </div>
);

export const LegalAndTrustPages: React.FC = () => {
  const { route, navigate } = useCity();

  const [contactKind, setContactKind] = useState<
    'removal' | 'privacy' | 'accessibility' | 'general'
  >('removal');
  const [contactMemoryId, setContactMemoryId] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactStatus, setContactStatus] = useState<string | null>(null);
  const [contactError, setContactError] = useState<string | null>(null);
  const [contactBusy, setContactBusy] = useState(false);

  const isLegalRoute =
    route === '/about' ||
    route === '/privacy' ||
    route === '/terms' ||
    route === '/guidelines' ||
    route === '/contact' ||
    route === '/support' ||
    route === '/credits';

  if (!isLegalRoute) return null;

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactError(null);
    setContactStatus(null);
    setContactBusy(true);
    try {
      const res = await submitContactRequest({
        kind: contactKind,
        memoryId: contactMemoryId || undefined,
        replyEmail: contactEmail,
        message: contactMessage,
      });
      setContactStatus(res.message);
      setContactMemoryId('');
      setContactMessage('');
    } catch (err) {
      setContactError(err instanceof Error ? err.message : 'Unable to send your message right now.');
    } finally {
      setContactBusy(false);
    }
  };

  return (
    <section
      aria-labelledby="legal-page-heading"
      className="diary-scroll fixed inset-0 z-30 overflow-y-auto bg-midnight px-4 pt-28 pb-16 sm:px-8 md:pt-24"
    >
      <div className="mx-auto max-w-3xl space-y-6">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="diary-card inline-flex min-h-11 items-center gap-2 rounded-full px-4 py-2 font-ui-label text-xs text-cream/90 transition hover:border-gold/50"
        >
          <ArrowLeft className="h-3.5 w-3.5 text-gold" />
          Return to the city
        </button>

        <article className="diary-panel paper-grain space-y-6 rounded-2xl p-6 sm:p-10">
          {route === '/about' && (
            <>
              <header className="space-y-2 border-b border-gold/20 pb-5">
                <p className="font-ui-label text-xs uppercase tracking-[0.18em] text-gold">
                  About This Place
                </p>
                <h1 id="legal-page-heading" className="font-serif-editorial text-4xl text-cream">
                  Every memory deserves a place to live.
                </h1>
                <p className="text-sm italic text-muted-blue">
                  A quiet city where memories never disappear.
                </p>
              </header>

              <div className="space-y-4 text-sm leading-relaxed text-cream/90">
                <p>
                  The City I Remember is an interactive living archive rather than a social network. There are no likes, follower counts, popularity feeds, streaks, or direct messaging—only windows glowing across calm harbor water, each holding one person&apos;s story.
                </p>

                <h2 className="font-serif-editorial text-2xl text-gold">
                  Eight Places Across the Water
                </h2>
                <ul className="list-disc space-y-1.5 pl-5 text-muted-blue">
                  <li><strong className="text-cream">Memory Plaza:</strong> The central harbor landmark welcoming every arrival.</li>
                  <li><strong className="text-cream">Six Core Districts:</strong> Childhood Lane, The Garden of Bonds, The Learning Quarter, The Forgotten Station, The Dream District ridge, and The Quiet Gardens.</li>
                  <li><strong className="text-cream">The Grove:</strong> Personal Memory Trees private by default, growing branches and milestone fruit with every story you keep.</li>
                  <li><strong className="text-cream">The Construction Quarter:</strong> Along the Dream District edge, where Unfinished Buildings rise chapter by chapter for hopes still becoming.</li>
                </ul>

                <h2 className="font-serif-editorial text-2xl text-gold">
                  Dignity, Privacy &amp; Accessibility
                </h2>
                <p>
                  Contributors decide cleanly whether each building is Public, Anonymous (author identity stripped from public views and share cards), or Private (only visible to them). Every public task is also fully usable in the accessible List View without WebGL.
                </p>

                <div className="flex flex-wrap gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => navigate('/')}
                    className="min-h-11 rounded-full border border-gold/60 bg-gold/20 px-5 py-2 font-ui-label text-xs text-cream hover:bg-gold/30"
                  >
                    Walk the city
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/guidelines')}
                    className="diary-card min-h-11 rounded-full px-5 py-2 font-ui-label text-xs text-cream/90 hover:border-gold/50"
                  >
                    Community Guidelines
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/support')}
                    className="diary-card min-h-11 rounded-full px-5 py-2 font-ui-label text-xs text-cream/90 hover:border-lavender/50"
                  >
                    Care &amp; Support
                  </button>
                </div>
              </div>
            </>
          )}

          {route === '/privacy' && (
            <>
              <header className="space-y-2 border-b border-gold/20 pb-5">
                <p className="inline-flex items-center gap-1.5 font-ui-label text-xs uppercase tracking-[0.18em] text-gold">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Privacy &amp; Stewardship
                </p>
                <h1 id="legal-page-heading" className="font-serif-editorial text-4xl text-cream">
                  Privacy Policy
                </h1>
                <p className="text-xs text-muted-blue">
                  Operated by [OPERATOR_NAME / ORGANIZATION] · Contact: [PRIVACY_CONTACT_EMAIL]
                </p>
              </header>

              <DraftReviewNotice fieldsToCustomize="[OPERATOR_NAME], [PRIVACY_CONTACT_EMAIL], [GOVERNING_JURISDICTION], and regional data retention periods." />

              <div className="space-y-4 text-sm leading-relaxed text-cream/90">
                <h2 className="font-serif-editorial text-2xl text-gold">1. What We Collect</h2>
                <p>
                  Browsing public memories requires no account or email. When you sign in to
                  create or save a story, we store your email address for authentication, an optional
                  display name you choose, the memory text/year/tags you enter, and any uploaded
                  photographs (automatically stripped of GPS and camera EXIF metadata before upload).
                </p>

                <h2 className="font-serif-editorial text-2xl text-gold">
                  2. Public, Anonymous, and Private Settings
                </h2>
                <ul className="list-disc space-y-1.5 pl-5 text-muted-blue">
                  <li>
                    <strong className="text-cream">Public:</strong> Story, year, tags, and chosen display name are visible to visitors once approved.
                  </li>
                  <li>
                    <strong className="text-cream">Anonymous:</strong> Visitors see only &ldquo;A visitor&rdquo;; database views strip your user ID and name from public responses. However, moderators/caretakers may still view ownership internally in <code className="text-gold">/admin</code> solely to enforce community safety, respond to takedowns, or offer crisis care resources.
                  </li>
                  <li>
                    <strong className="text-cream">Private:</strong> Readable exclusively by you under PostgreSQL Row Level Security.
                  </li>
                </ul>

                <h2 className="font-serif-editorial text-2xl text-gold">3. Cookies &amp; Trackers</h2>
                <p>
                  We use <strong>no advertising cookies or cross-site trackers</strong>. Only strictly necessary local session storage is set when you authenticate or save a browser draft.
                </p>

                <h2 className="font-serif-editorial text-2xl text-gold">
                  4. Retention, Export &amp; Complete Deletion
                </h2>
                <p>
                  From <em>My Memories</em>, you can download a complete JSON copy of your stories at any time, switch any public story back to Private immediately, or permanently delete individual memories or your entire account (cascading immediately across buildings, media files, saved lists, and notifications).
                </p>

                <h2 className="font-serif-editorial text-2xl text-gold">5. Infrastructure Processors</h2>
                <p>
                  This archive relies on Supabase (PostgreSQL, Auth, Storage), Vercel (edge hosting &amp; metadata cards), Cloudflare Turnstile (bot protection on sign-in and submissions), and optional PII-scrubbed error telemetry / cookieless page counts.
                </p>
              </div>
            </>
          )}

          {route === '/terms' && (
            <>
              <header className="space-y-2 border-b border-gold/20 pb-5">
                <p className="inline-flex items-center gap-1.5 font-ui-label text-xs uppercase tracking-[0.18em] text-gold">
                  <Scale className="h-3.5 w-3.5" />
                  Plain-Language Terms
                </p>
                <h1 id="legal-page-heading" className="font-serif-editorial text-4xl text-cream">
                  Terms of Use
                </h1>
                <p className="text-xs text-muted-blue">
                  Governing law: [JURISDICTION_STATE_OR_COUNTRY] · Steward: [OPERATOR_NAME]
                </p>
              </header>

              <DraftReviewNotice fieldsToCustomize="[OPERATOR_NAME], [JURISDICTION_STATE_OR_COUNTRY], [MINIMUM_AGE_POLICY], and [LEGAL_CONTACT_EMAIL]." />

              <div className="space-y-4 text-sm leading-relaxed text-cream/90">
                <h2 className="font-serif-editorial text-2xl text-gold">1. Ownership of Your Memories</h2>
                <p>
                  You retain full ownership and copyright of every story and photograph you place in the city. By setting a memory to Public or Anonymous, you grant [OPERATOR_NAME] a non-exclusive, revocable license to host, format, and display it inside the city and memory cards until you make it private or delete it.
                </p>
                <h2 className="font-serif-editorial text-2xl text-gold">2. Your Responsibilities</h2>
                <p>
                  You affirm that stories and images you submit are yours to share and do not violate another person&apos;s privacy, dignity, or copyright. Never publish full private names, phone numbers, addresses, or intimate photographs of others without clear permission.
                </p>
                <h2 className="font-serif-editorial text-2xl text-gold">3. Moderation &amp; Removal</h2>
                <p>
                  To protect visitors, stewards review flagged or pending stories and may hide, redact identifying information from, reject, or suspend abusive accounts in accordance with our Community Guidelines.
                </p>
                <h2 className="font-serif-editorial text-2xl text-gold">4. Disclaimers</h2>
                <p>
                  The City I Remember is an artistic, reflective living archive provided &ldquo;as is&rdquo;. It is not a medical, clinical, or emergency service. Always keep your own archival backups of irreplaceable family photographs.
                </p>
              </div>
            </>
          )}

          {route === '/guidelines' && (
            <>
              <header className="space-y-2 border-b border-gold/20 pb-5">
                <p className="font-ui-label text-xs uppercase tracking-[0.18em] text-gold">
                  Stewardship Charter
                </p>
                <h1 id="legal-page-heading" className="font-serif-editorial text-4xl text-cream">
                  Community Guidelines — How to Share Kindly
                </h1>
              </header>

              <DraftReviewNotice fieldsToCustomize="[OPERATOR_NAME] and any local moderation response time SLA (`[RESPONSE_WINDOW_HOURS]`)." />

              <div className="space-y-4 text-sm leading-relaxed text-cream/90">
                <p>
                  This city exists so human memories can rest without likes, algorithms, or status games. Every home shares the same quiet shoreline.
                </p>
                <h2 className="font-serif-editorial text-2xl text-gold">Please protect others inside your stories</h2>
                <ul className="list-disc space-y-1.5 pl-5 text-muted-blue">
                  <li>Change names or use initials (&ldquo;a neighbor on Cedar Street&rdquo;, &ldquo;D.&rdquo;) rather than real full names, addresses, workplaces, phone numbers, or license plates.</li>
                  <li>Only upload photographs or letters you created or hold clear permission to share.</li>
                </ul>
                <h2 className="font-serif-editorial text-2xl text-gold">What does not belong here</h2>
                <ul className="list-disc space-y-1.5 pl-5 text-muted-blue">
                  <li>Hate speech, harassment, bullying, or attacks targeting real people.</li>
                  <li>Explicit sexual content, graphic violence, or spam links.</li>
                  <li>Doxxing or attempts to identify anonymous contributors.</li>
                </ul>
                <h2 className="font-serif-editorial text-2xl text-gold">When a story is reported</h2>
                <p>
                  Any visitor with an account can gently flag a story. Reported buildings are reviewed calmly by caretakers—if needed, identifying lines may be redacted, or a building may be softly hidden or returned to draft with a note to the author.
                </p>
              </div>
            </>
          )}

          {route === '/contact' && (
            <>
              <header className="space-y-2 border-b border-gold/20 pb-5">
                <p className="inline-flex items-center gap-1.5 font-ui-label text-xs uppercase tracking-[0.18em] text-gold">
                  <Mail className="h-3.5 w-3.5" />
                  Steward Contact &amp; Takedowns
                </p>
                <h1 id="legal-page-heading" className="font-serif-editorial text-4xl text-cream">
                  Content Removal &amp; Contact
                </h1>
                <p className="text-xs text-muted-blue">
                  Direct steward email: <span className="text-cream">[STEWARD_CONTACT_EMAIL]</span>
                </p>
              </header>

              <DraftReviewNotice fieldsToCustomize="Replace [STEWARD_CONTACT_EMAIL] with your monitored moderation & DMCA inbox." />

              <form onSubmit={handleContactSubmit} className="space-y-4">
                <div>
                  <label htmlFor="contact-kind" className="mb-1.5 block font-ui-label text-xs text-muted-blue">
                    Reason for reaching out
                  </label>
                  <select
                    id="contact-kind"
                    value={contactKind}
                    onChange={(e) => setContactKind(e.target.value as typeof contactKind)}
                    className="min-h-11 w-full rounded-xl border border-muted-blue/30 bg-midnight/85 px-3 text-sm text-cream"
                  >
                    <option value="removal">Content removal or privacy redaction request</option>
                    <option value="privacy">Personal data or account inquiry</option>
                    <option value="accessibility">Accessibility assistance or barrier report</option>
                    <option value="general">General note for project stewards</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="contact-memory-id" className="mb-1.5 block font-ui-label text-xs text-muted-blue">
                    Memory link or ID (optional)
                  </label>
                  <input
                    id="contact-memory-id"
                    type="text"
                    value={contactMemoryId}
                    onChange={(e) => setContactMemoryId(e.target.value)}
                    placeholder="Optional UUID or URL from the Story Panel"
                    className="min-h-11 w-full rounded-xl border border-muted-blue/30 bg-midnight/85 px-3 text-sm text-cream placeholder:text-muted-blue/65"
                  />
                </div>

                <div>
                  <label htmlFor="contact-email" className="mb-1.5 block font-ui-label text-xs text-muted-blue">
                    Your reply email
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    required
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="min-h-11 w-full rounded-xl border border-muted-blue/30 bg-midnight/85 px-3 text-sm text-cream placeholder:text-muted-blue/65"
                  />
                </div>

                <div>
                  <label htmlFor="contact-message" className="mb-1.5 block font-ui-label text-xs text-muted-blue">
                    Message
                  </label>
                  <textarea
                    id="contact-message"
                    required
                    rows={4}
                    maxLength={2000}
                    value={contactMessage}
                    onChange={(e) => setContactMessage(e.target.value)}
                    placeholder="Tell us which memory or detail needs care or removal…"
                    className="w-full rounded-xl border border-muted-blue/30 bg-midnight/85 p-3 text-sm text-cream placeholder:text-muted-blue/65"
                  />
                </div>

                {contactError && (
                  <p role="alert" aria-live="polite" className="text-xs text-gold">
                    {contactError}
                  </p>
                )}
                {contactStatus && (
                  <p role="status" aria-live="polite" className="rounded-xl border border-gold/40 bg-gold/10 p-3 text-xs text-cream">
                    {contactStatus}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={contactBusy}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full border border-gold/60 bg-gold/20 px-6 py-2.5 font-ui-label text-xs font-medium text-cream transition hover:bg-gold/30 disabled:opacity-50"
                >
                  {contactBusy ? 'Sending…' : 'Send message to stewards'}
                </button>
              </form>
            </>
          )}

          {route === '/support' && (
            <>
              <header className="space-y-2 border-b border-gold/20 pb-5">
                <p className="inline-flex items-center gap-1.5 font-ui-label text-xs uppercase tracking-[0.18em] text-lavender">
                  <HeartHandshake className="h-3.5 w-3.5" />
                  Care &amp; Grounding
                </p>
                <h1 id="legal-page-heading" className="font-serif-editorial text-4xl text-cream">
                  If a memory feels heavy, you don&apos;t have to carry it alone.
                </h1>
              </header>

              <DraftReviewNotice fieldsToCustomize="Verify and expand src/config/collectionsConfig.ts (CARE_HELPLINES) with accurate phone numbers for the regions your community lives in." />

              <p className="text-sm leading-relaxed text-cream/90">
                Reading or writing about grief, goodbyes, or long-carried regrets can bring strong waves back to the surface. Take your time, step away from the screen, and reach out to real, confidential people whenever you need someone beside you tonight.
              </p>

              <ul className="space-y-3">
                {CARE_HELPLINES.map((line) => (
                  <li key={line.region} className="diary-card rounded-xl p-4">
                    <p className="font-ui-label text-[11px] uppercase tracking-wider text-gold">
                      {line.region}
                    </p>
                    <p className="mt-1 font-serif-editorial text-xl text-cream">{line.name}</p>
                    <p className="mt-0.5 text-xs text-muted-blue">{line.contact}</p>
                  </li>
                ))}
              </ul>
            </>
          )}

          {route === '/credits' && (
            <>
              <header className="space-y-2 border-b border-gold/20 pb-5">
                <p className="inline-flex items-center gap-1.5 font-ui-label text-xs uppercase tracking-[0.18em] text-gold">
                  <Scale className="h-3.5 w-3.5" />
                  Asset Attributions
                </p>
                <h1 id="legal-page-heading" className="font-serif-editorial text-4xl text-cream">
                  Credits &amp; Open Licences
                </h1>
              </header>

              <p className="text-sm leading-relaxed text-cream/90">
                Optional Realistic mode assets are sourced strictly under CC0, CC-BY (attributed below), MIT / Apache-2.0 runtime decoders, or Mixamo in-app usage terms. NonCommercial (NC) and No-Derivatives (ND) assets are never permitted.
              </p>

              <div className="overflow-x-auto rounded-xl border border-gold/20">
                <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                  <thead className="bg-gold/10 font-ui-label uppercase tracking-wider text-gold">
                    <tr>
                      <th className="px-3 py-2.5">Asset</th>
                      <th className="px-3 py-2.5">Path</th>
                      <th className="px-3 py-2.5">Author</th>
                      <th className="px-3 py-2.5">Source</th>
                      <th className="px-3 py-2.5">Licence</th>
                      <th className="px-3 py-2.5">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gold/10 text-cream/85">
                    {parseCreditRows(creditsMarkdown).map((cells, idx) => (
                      <tr key={`${cells[0]}-${idx}`} className="align-top">
                        <td className="px-3 py-2.5 font-medium text-cream">{cells[0]}</td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-muted-blue">
                          {cells[1].replace(/`/g, '')}
                        </td>
                        <td className="px-3 py-2.5">{cells[2]}</td>
                        <td className="px-3 py-2.5 break-all">
                          {renderSourceCell(cells[3])}
                        </td>
                        <td className="px-3 py-2.5">{cells[4]}</td>
                        <td className="px-3 py-2.5 text-muted-blue">{cells[5] ?? ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </article>

        <SiteFooter />
      </div>
    </section>
  );
};
