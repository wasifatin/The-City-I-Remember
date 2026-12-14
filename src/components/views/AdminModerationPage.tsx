import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  BarChart3,
  Check,
  EyeOff,
  FileText,
  Flag,
  Landmark,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { CARE_HELPLINES, REJECT_REASON_PRESETS } from '@/config/collectionsConfig';
import { DISTRICT_BY_ID } from '@/config/cityDistricts';
import { useCity } from '@/context/CityContext';
import {
  blockAuthorAccount,
  createAdminLandmark,
  dismissReportsForMemory,
  getAdminAuditLog,
  getAdminModerationQueue,
  getAdminReports,
  getAdminStats,
  performAdminModerationAction,
} from '@/lib/api/phase45Api';
import type {
  DistrictId,
  ModerationAuditEntry,
  ModerationQueueItem,
  ModerationStats,
  ReportGroup,
} from '@/lib/api/types';

type AdminTab = 'queue' | 'reports' | 'memories' | 'stats' | 'audit' | 'landmarks';

export const AdminModerationPage: React.FC = () => {
  const { route, navigate, user, buildings, districts, invalidateCityData } = useCity();

  const [tab, setTab] = useState<AdminTab>('queue');
  const [queue, setQueue] = useState<ModerationQueueItem[]>([]);
  const [allMemories, setAllMemories] = useState<ModerationQueueItem[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [reports, setReports] = useState<ReportGroup[]>([]);
  const [stats, setStats] = useState<ModerationStats | null>(null);
  const [auditLog, setAuditLog] = useState<ModerationAuditEntry[]>([]);
  const [searchTerm, setSearchTerm] = useState('');

  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState<string>(REJECT_REASON_PRESETS[0].id);
  const [reviewNote, setReviewNote] = useState('');
  const [redactMode, setRedactMode] = useState(false);
  const [redactText, setRedactText] = useState('');
  const [enlargedPhoto, setEnlargedPhoto] = useState<string | null>(null);

  // Admin Landmark Creator (Phase 5B)
  const [landmarkYear, setLandmarkYear] = useState(2026);
  const [landmarkTitle, setLandmarkTitle] = useState('');
  const [landmarkInscription, setLandmarkInscription] = useState('');
  const [landmarkDistrict, setLandmarkDistrict] = useState<DistrictId>('quiet-gardens');
  const [landmarkSavedMsg, setLandmarkSavedMsg] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    if (!user?.isAdmin) return;
    const [pendingQueue, fullList, reps, st, log] = await Promise.all([
      getAdminModerationQueue('pending', user),
      getAdminModerationQueue('all', user),
      getAdminReports(user),
      getAdminStats(user),
      getAdminAuditLog(user),
    ]);
    setQueue(pendingQueue);
    setAllMemories(fullList);
    setReports(reps);
    setStats(st);
    setAuditLog(log);
    setSelectedIndex((idx) => Math.min(idx, Math.max(0, pendingQueue.length - 1)));
  }, [user]);

  useEffect(() => {
    if (route === '/admin' && user?.isAdmin) {
      loadDashboard();
    }
  }, [route, user?.isAdmin, loadDashboard]);

  const activeItem = queue[selectedIndex] ?? null;

  useEffect(() => {
    if (activeItem) {
      setRedactText(activeItem.story);
      setRedactMode(false);
      setRejectOpen(false);
    }
  }, [activeItem?.id, activeItem]);

  // Keyboard shortcuts: J/K move, A approve, R reject, F feature
  useEffect(() => {
    if (route !== '/admin' || !user?.isAdmin || tab !== 'queue' || !activeItem) return undefined;
    const onKey = async (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA' ||
        document.activeElement?.tagName === 'SELECT'
      ) {
        return;
      }
      const k = e.key.toLowerCase();
      if (k === 'j') {
        e.preventDefault();
        setSelectedIndex((i) => Math.min(queue.length - 1, i + 1));
      } else if (k === 'k') {
        e.preventDefault();
        setSelectedIndex((i) => Math.max(0, i - 1));
      } else if (k === 'a') {
        e.preventDefault();
        await performAdminModerationAction({ memoryId: activeItem.id, action: 'approve' }, user);
        await invalidateCityData(activeItem.id);
        await loadDashboard();
      } else if (k === 'r') {
        e.preventDefault();
        setRejectOpen(true);
      } else if (k === 'f') {
        e.preventDefault();
        await performAdminModerationAction(
          {
            memoryId: activeItem.id,
            action: activeItem.featured ? 'unfeature' : 'feature',
          },
          user
        );
        await loadDashboard();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [route, user, tab, activeItem, queue.length, invalidateCityData, loadDashboard]);

  if (route !== '/admin') return null;

  // Non-admins see a calm 404-style page
  if (!user || !user.isAdmin) {
    return (
      <section
        aria-label="Page not found"
        className="fixed inset-0 z-30 flex items-center justify-center bg-midnight px-4"
      >
        <div className="diary-panel max-w-md rounded-2xl p-8 text-center space-y-4">
          <p className="font-ui-label text-xs tracking-[0.2em] uppercase text-muted-blue">404</p>
          <h1 className="font-serif-editorial text-3xl text-cream">
            Nothing rests at this address.
          </h1>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="rounded-full border border-gold/50 bg-gold/15 px-5 py-2 font-ui-label text-xs text-cream hover:bg-gold/25"
          >
            Return to the city
          </button>
        </div>
      </section>
    );
  }

  const filteredAllMemories = allMemories.filter((m) => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      m.title.toLowerCase().includes(q) ||
      m.story.toLowerCase().includes(q) ||
      m.authorUsername.toLowerCase().includes(q)
    );
  });

  return (
    <section
      aria-label="Caretaker Moderation Studio"
      className="fixed inset-0 z-30 flex bg-midnight text-cream"
    >
      {/* Left Rail */}
      <aside className="hidden w-56 shrink-0 flex-col border-r border-gold/20 bg-slate-deep/60 p-4 md:flex">
        <div className="pb-4 border-b border-gold/15">
          <p className="font-ui-label text-[10px] tracking-[0.18em] uppercase text-gold">
            Stewardship
          </p>
          <h1 className="font-serif-editorial text-2xl text-cream">Moderation</h1>
        </div>

        <nav className="mt-4 flex-1 space-y-1">
          {(
            [
              { id: 'queue', label: `Queue (${queue.length})`, icon: <FileText className="h-4 w-4" /> },
              { id: 'reports', label: `Reports (${reports.length})`, icon: <Flag className="h-4 w-4" /> },
              { id: 'memories', label: 'All Memories', icon: <ShieldAlert className="h-4 w-4" /> },
              { id: 'stats', label: 'Stats', icon: <BarChart3 className="h-4 w-4" /> },
              { id: 'audit', label: 'Audit Log', icon: <FileText className="h-4 w-4" /> },
              { id: 'landmarks', label: 'Yearly Landmark', icon: <Landmark className="h-4 w-4" /> },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-ui-label text-xs transition ${
                tab === item.id
                  ? 'bg-gold/18 text-gold border border-gold/35'
                  : 'text-muted-blue hover:bg-midnight/40 hover:text-cream'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <button
          type="button"
          onClick={() => navigate('/')}
          className="rounded-full border border-muted-blue/30 px-4 py-2 font-ui-label text-xs text-muted-blue hover:text-cream"
        >
          Return to city
        </button>
      </aside>

      {/* Main Content */}
      <div className="diary-scroll flex-1 overflow-y-auto p-5 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2 md:hidden">
          <div className="flex flex-wrap gap-1.5">
            {(['queue', 'reports', 'memories', 'stats', 'audit', 'landmarks'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`rounded-full px-3 py-1 font-ui-label text-xs capitalize ${
                  tab === t ? 'bg-gold text-midnight' : 'bg-slate-deep text-muted-blue'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="text-xs text-gold underline"
          >
            City
          </button>
        </div>

        {/* QUEUE TAB */}
        {tab === 'queue' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif-editorial text-3xl text-cream">Pending Review Queue</h2>
              <span className="font-ui-label text-[11px] text-muted-blue">
                Shortcuts: J/K move · A approve · R reject · F feature
              </span>
            </div>

            {queue.length === 0 ? (
              <div className="diary-card rounded-2xl p-8 text-center">
                <p className="font-serif-editorial text-2xl text-cream">
                  No pending memories waiting in line.
                </p>
              </div>
            ) : (
              <div className="grid gap-5 lg:grid-cols-3">
                <div className="space-y-2">
                  {queue.map((item, idx) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedIndex(idx)}
                      className={`w-full rounded-xl border p-3.5 text-left transition ${
                        idx === selectedIndex
                          ? 'border-gold bg-gold/12'
                          : 'border-muted-blue/20 bg-slate-deep/50 hover:border-gold/35'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] text-gold">
                        <span>{item.category}</span>
                        <span>{item.eventYear}</span>
                      </div>
                      <p className="mt-1 font-serif-editorial text-lg text-cream">{item.title}</p>
                      <p className="text-[11px] text-muted-blue">
                        Author (admin-only): {item.authorUsername}
                      </p>
                    </button>
                  ))}
                </div>

                {activeItem && (
                  <div className="diary-panel rounded-2xl p-6 space-y-4 lg:col-span-2">
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gold/15 pb-4">
                      <div>
                        <p className="font-ui-label text-[11px] text-gold">
                          {DISTRICT_BY_ID[activeItem.districtId]?.name} · {activeItem.buildingType} ·{' '}
                          {activeItem.privacy}
                        </p>
                        <h3 className="mt-1 font-serif-editorial text-3xl text-cream">
                          {activeItem.title}
                        </h3>
                        <p className="mt-1 text-xs text-muted-blue">
                          Author identity (admin-only):{' '}
                          <span className="text-cream">{activeItem.authorUsername}</span>
                        </p>
                      </div>
                    </div>

                    {activeItem.careFlagged && (
                      <div className="rounded-xl border border-lavender/45 bg-midnight/75 p-4 space-y-2">
                        <p className="inline-flex items-center gap-1.5 font-ui-label text-xs text-lavender">
                          <AlertTriangle className="h-4 w-4" />
                          Care resources detected — do not auto-reject
                        </p>
                        <p className="text-xs text-muted-blue">
                          Flag for care to share confidential helpline contacts gently with the
                          author in My Memories:
                        </p>
                        <ul className="text-[11px] text-cream/85 space-y-1">
                          {CARE_HELPLINES.map((h) => (
                            <li key={h.name}>
                              <strong>{h.name}:</strong> {h.contact}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {activeItem.mediaUrl && (
                      <button
                        type="button"
                        onClick={() => setEnlargedPhoto(activeItem.mediaUrl!)}
                        className="block overflow-hidden rounded-xl border border-gold/25"
                      >
                        <img
                          src={activeItem.mediaUrl}
                          alt="Submission attachment (click to enlarge)"
                          className="max-h-48 object-cover"
                        />
                      </button>
                    )}

                    {redactMode ? (
                      <div className="space-y-2">
                        <textarea
                          value={redactText}
                          onChange={(e) => setRedactText(e.target.value)}
                          rows={6}
                          className="w-full rounded-xl border border-gold/30 bg-midnight p-3 font-serif-editorial text-lg text-cream"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await performAdminModerationAction(
                                {
                                  memoryId: activeItem.id,
                                  action: 'redact',
                                  reason: 'Personal contact detail redacted',
                                  redactedStory: redactText,
                                },
                                user
                              );
                              setRedactMode(false);
                              await loadDashboard();
                            }}
                            className="rounded-full bg-gold/20 px-4 py-1.5 text-xs text-gold"
                          >
                            Save redaction to audit log
                          </button>
                          <button
                            type="button"
                            onClick={() => setRedactMode(false)}
                            className="px-3 py-1.5 text-xs text-muted-blue"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="font-serif-editorial text-xl leading-relaxed text-cream/90 whitespace-pre-line">
                        {activeItem.story}
                      </p>
                    )}

                    {rejectOpen && (
                      <div className="rounded-xl border border-muted-blue/30 bg-midnight/85 p-4 space-y-3">
                        <label className="block font-ui-label text-xs text-cream">
                          Rejection reason
                        </label>
                        <select
                          value={rejectReason}
                          onChange={(e) => setRejectReason(e.target.value)}
                          className="w-full rounded-lg border border-muted-blue/30 bg-slate-deep px-3 py-2 text-xs text-cream"
                        >
                          {REJECT_REASON_PRESETS.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                        <textarea
                          value={reviewNote}
                          onChange={(e) => setReviewNote(e.target.value)}
                          placeholder="Optional kind note shown to owner as 'Needs changes'..."
                          rows={2}
                          className="w-full rounded-lg border border-muted-blue/30 bg-slate-deep px-3 py-2 text-xs text-cream"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setRejectOpen(false)}
                            className="px-3 py-1 text-xs text-muted-blue"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await performAdminModerationAction(
                                {
                                  memoryId: activeItem.id,
                                  action: 'reject',
                                  reason: rejectReason,
                                  reviewNote: reviewNote || undefined,
                                },
                                user
                              );
                              setReviewNote('');
                              setRejectOpen(false);
                              await invalidateCityData(activeItem.id);
                              await loadDashboard();
                            }}
                            className="rounded-full border border-red-400/50 bg-red-950/50 px-4 py-1.5 text-xs text-red-100"
                          >
                            Confirm reject
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2 border-t border-gold/15 pt-4">
                      <button
                        type="button"
                        onClick={async () => {
                          await performAdminModerationAction(
                            { memoryId: activeItem.id, action: 'approve' },
                            user
                          );
                          await invalidateCityData(activeItem.id);
                          await loadDashboard();
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full border border-gold/60 bg-gold/20 px-4 py-1.5 text-xs text-cream hover:bg-gold/30"
                      >
                        <Check className="h-3.5 w-3.5 text-gold" />
                        Approve (A)
                      </button>

                      <button
                        type="button"
                        onClick={() => setRejectOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-muted-blue/35 px-4 py-1.5 text-xs text-muted-blue hover:text-cream"
                      >
                        <X className="h-3.5 w-3.5" />
                        Reject (R)
                      </button>

                      <button
                        type="button"
                        onClick={async () => {
                          await performAdminModerationAction(
                            {
                              memoryId: activeItem.id,
                              action: activeItem.featured ? 'unfeature' : 'feature',
                            },
                            user
                          );
                          await loadDashboard();
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full border border-gold/35 px-4 py-1.5 text-xs text-gold"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        {activeItem.featured ? 'Unfeature' : 'Feature (F)'}
                      </button>

                      <button
                        type="button"
                        onClick={() => setRedactMode((v) => !v)}
                        className="rounded-full border border-muted-blue/30 px-3.5 py-1.5 text-xs text-muted-blue hover:text-cream"
                      >
                        Edit-to-redact
                      </button>

                      <button
                        type="button"
                        onClick={async () => {
                          await performAdminModerationAction(
                            {
                              memoryId: activeItem.id,
                              action: 'care_flag',
                              reason: 'Care resources shared quietly with author',
                              reviewNote: 'We shared gentle care resources in your personal diary.',
                            },
                            user
                          );
                          await loadDashboard();
                        }}
                        className="rounded-full border border-lavender/45 px-3.5 py-1.5 text-xs text-lavender"
                      >
                        Flag for care
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* REPORTS TAB */}
        {tab === 'reports' && (
          <div className="space-y-4">
            <h2 className="font-serif-editorial text-3xl text-cream">Grouped Reports</h2>
            {reports.length === 0 ? (
              <p className="text-sm text-muted-blue">No open reports.</p>
            ) : (
              reports.map((rep) => (
                <div key={rep.memoryId} className="diary-card rounded-2xl p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-ui-label text-xs text-gold">
                        {rep.count} {rep.count === 1 ? 'report' : 'reports'} · Status:{' '}
                        {rep.memoryStatus}
                      </span>
                      <h3 className="font-serif-editorial text-2xl text-cream">
                        {rep.memoryTitle}
                      </h3>
                      <p className="text-xs text-muted-blue">
                        Reasons: {rep.reasons.join(', ')} · Author: {rep.authorUsername}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await dismissReportsForMemory(rep.memoryId, user);
                          await loadDashboard();
                        }}
                        className="rounded-full border border-muted-blue/30 px-3.5 py-1.5 text-xs text-cream"
                      >
                        Dismiss
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await performAdminModerationAction(
                            { memoryId: rep.memoryId, action: 'hide', reason: 'Hidden after report' },
                            user
                          );
                          await invalidateCityData(rep.memoryId);
                          await loadDashboard();
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-gold/45 px-3.5 py-1.5 text-xs text-gold"
                      >
                        <EyeOff className="h-3.5 w-3.5" />
                        Hide
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await performAdminModerationAction(
                            { memoryId: rep.memoryId, action: 'reject', reason: 'Rejected from report' },
                            user
                          );
                          await invalidateCityData(rep.memoryId);
                          await loadDashboard();
                        }}
                        className="rounded-full border border-red-400/45 px-3.5 py-1.5 text-xs text-red-200"
                      >
                        Reject
                      </button>
                      {rep.authorId && (
                        <button
                          type="button"
                          onClick={async () => {
                            await blockAuthorAccount(rep.authorId!, user);
                            await loadDashboard();
                          }}
                          className="inline-flex items-center gap-1 rounded-full border border-red-400/35 px-3.5 py-1.5 text-xs text-red-200"
                        >
                          <Ban className="h-3.5 w-3.5" />
                          Block author
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* ALL MEMORIES SEARCH */}
        {tab === 'memories' && (
          <div className="space-y-4">
            <h2 className="font-serif-editorial text-3xl text-cream">All Non-Private Memories</h2>
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search title, story, or author..."
              className="w-full max-w-md rounded-xl border border-gold/25 bg-slate-deep px-4 py-2 text-xs text-cream"
            />
            <div className="space-y-2">
              {filteredAllMemories.map((m) => (
                <div
                  key={m.id}
                  className="diary-card flex flex-wrap items-center justify-between gap-3 rounded-xl p-4"
                >
                  <div>
                    <p className="font-serif-editorial text-xl text-cream">{m.title}</p>
                    <p className="text-xs text-muted-blue">
                      {m.status} · {m.privacy} · {m.authorUsername} · {m.eventYear}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await performAdminModerationAction({ memoryId: m.id, action: 'approve' }, user);
                        await invalidateCityData(m.id);
                        await loadDashboard();
                      }}
                      className="rounded-full border border-gold/40 px-3 py-1 text-xs text-gold"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await performAdminModerationAction({ memoryId: m.id, action: 'hide' }, user);
                        await invalidateCityData(m.id);
                        await loadDashboard();
                      }}
                      className="rounded-full border border-muted-blue/30 px-3 py-1 text-xs text-muted-blue"
                    >
                      Hide
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* STATS */}
        {tab === 'stats' && stats && (
          <div className="space-y-6">
            <h2 className="font-serif-editorial text-3xl text-cream">Honest Archive Stats</h2>
            <div className="grid gap-3 sm:grid-cols-4">
              {[
                { label: 'Total', value: stats.total },
                { label: 'Pending', value: stats.pending },
                { label: 'Approved', value: stats.approved },
                { label: 'Open reports', value: stats.openReports },
                { label: 'Rejected', value: stats.rejected },
                { label: 'Hidden', value: stats.hidden },
                { label: 'New this week', value: stats.newThisWeek },
              ].map((s) => (
                <div key={s.label} className="diary-card rounded-xl p-4">
                  <p className="font-ui-label text-[11px] text-muted-blue">{s.label}</p>
                  <p className="mt-1 font-serif-editorial text-3xl text-gold">{s.value}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* AUDIT LOG */}
        {tab === 'audit' && (
          <div className="space-y-4">
            <h2 className="font-serif-editorial text-3xl text-cream">Moderation Audit Log</h2>
            {auditLog.length === 0 ? (
              <p className="text-xs text-muted-blue">No actions logged yet.</p>
            ) : (
              <div className="space-y-2">
                {auditLog.map((entry) => (
                  <div key={entry.id} className="diary-card rounded-xl p-3.5 text-xs">
                    <span className="font-medium text-gold uppercase">{entry.action}</span>{' '}
                    <span className="text-cream">{entry.memoryTitle ?? entry.memoryId ?? ''}</span>
                    {entry.reason && <span className="text-muted-blue"> — {entry.reason}</span>}
                    <span className="ml-2 text-[11px] text-muted-blue/75">
                      ({new Date(entry.createdAt).toLocaleString()})
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* PHASE 5B ADMIN YEARLY LANDMARK CREATOR */}
        {tab === 'landmarks' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await createAdminLandmark(
                {
                  year: landmarkYear,
                  title: landmarkTitle,
                  inscription: landmarkInscription,
                  districtId: landmarkDistrict,
                },
                user,
                buildings
              );
              setLandmarkTitle('');
              setLandmarkInscription('');
              setLandmarkSavedMsg('Landmark placed permanently in the skyline.');
              await invalidateCityData();
            }}
            className="diary-panel max-w-lg rounded-2xl p-6 space-y-4"
          >
            <h2 className="font-serif-editorial text-3xl text-cream">
              Place Yearly City Landmark
            </h2>
            <div>
              <label className="block font-ui-label text-xs text-muted-blue">Year</label>
              <input
                type="number"
                value={landmarkYear}
                onChange={(e) => setLandmarkYear(Number(e.target.value))}
                className="mt-1 w-28 rounded-xl border border-gold/25 bg-midnight px-3 py-2 text-sm text-cream"
              />
            </div>
            <div>
              <label className="block font-ui-label text-xs text-muted-blue">Title</label>
              <input
                type="text"
                required
                value={landmarkTitle}
                onChange={(e) => setLandmarkTitle(e.target.value)}
                placeholder="The 2026 Lantern Tower"
                className="mt-1 w-full rounded-xl border border-gold/25 bg-midnight px-3 py-2 text-sm text-cream"
              />
            </div>
            <div>
              <label className="block font-ui-label text-xs text-muted-blue">Inscription</label>
              <textarea
                rows={3}
                required
                value={landmarkInscription}
                onChange={(e) => setLandmarkInscription(e.target.value)}
                className="mt-1 w-full rounded-xl border border-gold/25 bg-midnight px-3 py-2 text-xs text-cream"
              />
            </div>
            <div>
              <label className="block font-ui-label text-xs text-muted-blue">District</label>
              <select
                value={landmarkDistrict}
                onChange={(e) => setLandmarkDistrict(e.target.value as DistrictId)}
                className="mt-1 w-full rounded-xl border border-gold/25 bg-midnight px-3 py-2 text-xs text-cream"
              >
                {districts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className="rounded-full border border-gold/60 bg-gold/20 px-5 py-2 font-ui-label text-xs text-cream hover:bg-gold/30"
            >
              Place permanent monument
            </button>
            {landmarkSavedMsg && <p className="text-xs text-gold">{landmarkSavedMsg}</p>}
          </form>
        )}
      </div>

      {/* Photo Enlargement Modal */}
      {enlargedPhoto && (
        <div
          onClick={() => setEnlargedPhoto(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-midnight/90 p-6"
        >
          <img
            src={enlargedPhoto}
            alt="Enlarged submission attachment"
            className="max-h-[85vh] max-w-[90vw] rounded-2xl border border-gold/30 object-contain"
          />
        </div>
      )}
    </section>
  );
};
