import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Bookmark,
  Compass,
  Download,
  Edit3,
  Lock,
  Plus,
  Trash2,
  Trees,
} from 'lucide-react';
import { CARE_HELPLINES } from '@/config/collectionsConfig';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { QuickPlacePhotoButton } from '@/components/common/QuickPlacePhotoButton';
import { DISTRICT_BY_ID } from '@/config/cityDistricts';
import { useCity } from '@/context/CityContext';
import { AUTO_APPROVE, deleteOwnMemory, toggleSavedMemory, updateOwnMemory } from '@/lib/api/cityApi';
import { useMyMemoriesQuery, useNotificationsQuery, useTreeSettingsQuery } from '@/lib/api/hooks';
import {
  deleteAccountAndAllData,
  exportUserMemoriesJson,
  getSavedStoriesWithTombstones,
  markNotificationsRead,
  saveTreeSettings,
  type SavedStoryEntry,
} from '@/lib/api/phase45Api';
import type { MemoryDraft, MemoryPrivacy } from '@/lib/api/types';

function readDraftForUser(userId: string): MemoryDraft | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`city_memory_draft_v3:${userId}`);
    return raw ? (JSON.parse(raw) as MemoryDraft) : null;
  } catch {
    return null;
  }
}

export const MyMemoriesPage: React.FC = () => {
  const {
    route,
    navigate,
    user,
    openAuthModal,
    updateDisplayName,
    signOut,
    savedIds,
    openCreateWizard,
    selectBuildingByMemoryId,
    flyToDistrict,
    invalidateCityData,
  } = useCity();

  const [tab, setTab] = useState<'mine' | 'saved'>('mine');
  const [draft, setDraft] = useState<MemoryDraft | null>(null);
  const [savedEntries, setSavedEntries] = useState<SavedStoryEntry[]>([]);
  const [loadingSaved, setLoadingSaved] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [confirmAccountDelete, setConfirmAccountDelete] = useState(false);
  const [treePublicBusy, setTreePublicBusy] = useState(false);
  const [editingNickname, setEditingNickname] = useState(false);
  const [nicknameDraft, setNicknameDraft] = useState('');
  const [nicknameBusy, setNicknameBusy] = useState(false);
  const [nicknameError, setNicknameError] = useState<string | null>(null);

  const myMemoriesQuery = useMyMemoriesQuery(user?.id ?? null);
  const notificationsQuery = useNotificationsQuery(user?.id ?? null);
  const treeSettingsQuery = useTreeSettingsQuery(user?.id ?? null);

  useEffect(() => {
    if (route === '/my-memories' && user) {
      setDraft(readDraftForUser(user.id));
    }
  }, [route, user]);

  useEffect(() => {
    if (route !== '/my-memories' || !user || tab !== 'saved') return;
    let mounted = true;
    setLoadingSaved(true);
    getSavedStoriesWithTombstones(savedIds, user.id)
      .then((entries) => {
        if (mounted) setSavedEntries(entries);
      })
      .finally(() => {
        if (mounted) setLoadingSaved(false);
      });
    return () => {
      mounted = false;
    };
  }, [route, user, tab, savedIds]);

  const myMemories = useMemo(() => myMemoriesQuery.data ?? [], [myMemoriesQuery.data]);
  const notifications = notificationsQuery.data ?? [];
  const unreadCount = notifications.filter((n) => !n.readAt).length;
  const hasCareFlagged = myMemories.some((m) => m.careFlagged);

  const summary = useMemo(() => {
    const categories = new Set(myMemories.map((m) => m.category)).size;
    const years = myMemories.map((m) => m.eventYear);
    const minY = years.length ? Math.min(...years) : null;
    const maxY = years.length ? Math.max(...years) : null;
    return {
      total: myMemories.length,
      categories,
      yearsSpan: minY && maxY ? (minY === maxY ? `${minY}` : `${minY}–${maxY}`) : '—',
    };
  }, [myMemories]);

  if (route !== '/my-memories') return null;

  if (!user) {
    return (
      <section
        aria-label="My Memories sign in required"
        className="fixed inset-0 z-25 flex items-center justify-center bg-midnight/92 px-4 backdrop-blur-md"
      >
        <div className="diary-panel paper-grain max-w-md rounded-2xl p-8 text-center space-y-4">
          <h1 className="font-serif-editorial text-3xl text-cream">
            Your corner of the city
          </h1>
          <p className="text-xs leading-relaxed text-muted-blue">
            Sign in to tend your memories, keep drafts safe, and revisit stories saved along your
            walks.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => openAuthModal()}
              className="rounded-full border border-gold/60 bg-gold/20 px-6 py-2.5 font-ui-label text-xs font-medium text-cream hover:bg-gold/30"
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="rounded-full border border-muted-blue/30 px-5 py-2.5 font-ui-label text-xs text-muted-blue hover:text-cream"
            >
              Return to city
            </button>
          </div>
        </div>
      </section>
    );
  }

  const handleDiscardDraft = () => {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(`city_memory_draft_v3:${user.id}`);
    }
    setDraft(null);
  };

  const handlePrivacyChange = async (memoryId: string, nextPrivacy: MemoryPrivacy) => {
    const target = myMemories.find((m) => m.id === memoryId);
    if (!target) return;
    await updateOwnMemory(
      {
        memoryId,
        title: target.title,
        story: target.story,
        eventYear: target.eventYear,
        privacy: nextPrivacy,
        buildingType: target.buildingType,
      },
      user
    );
    await myMemoriesQuery.refetch();
    await invalidateCityData(memoryId);
  };

  const handleExportJson = async () => {
    const json = await exportUserMemoriesJson(user.id);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `the-city-i-remember-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteAccount = async () => {
    await deleteAccountAndAllData(user.id);
    handleDiscardDraft();
    await signOut();
    navigate('/');
  };

  const handleToggleTreeVisibility = async () => {
    setTreePublicBusy(true);
    try {
      const nextPublic = !(treeSettingsQuery.data?.isPublic ?? false);
      await saveTreeSettings(user.id, { isPublic: nextPublic });
      await treeSettingsQuery.refetch();
    } finally {
      setTreePublicBusy(false);
    }
  };

  return (
    <section
      aria-label="Your corner of the city"
      className="diary-scroll fixed inset-0 z-25 overflow-y-auto bg-midnight/95 px-4 pt-28 pb-24 backdrop-blur-md sm:px-8 md:pt-20"
    >
      <div className="mx-auto max-w-4xl space-y-8">
        {/* Header */}
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-gold/20 pb-6">
          <div>
            {editingNickname ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const clean = nicknameDraft.trim();
                  if (!clean) {
                    setNicknameError('Enter a nickname first.');
                    return;
                  }
                  setNicknameBusy(true);
                  setNicknameError(null);
                  try {
                    await updateDisplayName(clean);
                    setEditingNickname(false);
                  } catch (err) {
                    setNicknameError(err instanceof Error ? err.message : 'Unable to save nickname.');
                  } finally {
                    setNicknameBusy(false);
                  }
                }}
                className="flex flex-wrap items-center gap-2"
              >
                <label htmlFor="profile-nickname-input" className="sr-only">
                  Nickname
                </label>
                <input
                  id="profile-nickname-input"
                  type="text"
                  autoFocus
                  maxLength={48}
                  value={nicknameDraft}
                  onChange={(e) => {
                    setNicknameDraft(e.target.value);
                    setNicknameError(null);
                  }}
                  placeholder="Your nickname"
                  className="rounded-lg border border-gold/35 bg-midnight/85 px-3 py-1 text-xs text-cream"
                />
                <button
                  type="submit"
                  disabled={nicknameBusy}
                  className="rounded-full border border-gold/55 bg-gold/20 px-3 py-1 font-ui-label text-[11px] text-cream hover:bg-gold/30 disabled:opacity-50"
                >
                  {nicknameBusy ? 'Saving…' : 'Save'}
                </button>
                <button
                  type="button"
                  disabled={nicknameBusy}
                  onClick={() => {
                    setEditingNickname(false);
                    setNicknameError(null);
                  }}
                  className="px-2 py-1 font-ui-label text-[11px] text-muted-blue hover:text-cream"
                >
                  Cancel
                </button>
                {nicknameError && (
                  <p role="alert" className="w-full text-[11px] text-gold">
                    {nicknameError}
                  </p>
                )}
              </form>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-ui-label text-[11px] tracking-[0.2em] uppercase text-gold">
                  {user.username}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setNicknameDraft(user.username);
                    setNicknameError(null);
                    setEditingNickname(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-gold/25 px-2.5 py-0.5 font-ui-label text-[10px] text-muted-blue transition hover:border-gold/50 hover:text-cream"
                >
                  <Edit3 className="h-2.5 w-2.5 text-gold" />
                  <span>Edit nickname</span>
                </button>
              </div>
            )}
            <h1 className="mt-1 font-serif-editorial text-4xl font-normal text-cream sm:text-5xl">
              Your corner of the city
            </h1>
            <p className="mt-2 font-ui-label text-xs text-muted-blue">
              {summary.total} {summary.total === 1 ? 'memory' : 'memories'} · {summary.categories}{' '}
              categories · Years {summary.yearsSpan}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openCreateWizard}
              className="inline-flex items-center gap-1.5 rounded-full border border-gold/60 bg-gold/20 px-4 py-2 font-ui-label text-xs font-medium text-cream hover:bg-gold/30"
            >
              <Plus className="h-3.5 w-3.5 text-gold" />
              Create Memory
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-1.5 rounded-full border border-muted-blue/30 px-4 py-2 font-ui-label text-xs text-muted-blue hover:border-gold/45 hover:text-cream"
            >
              <Compass className="h-3.5 w-3.5 text-gold" />
              Explore city
            </button>
          </div>
        </header>

        {/* Gentle Care Helpline Resources if any submission was flagged for care */}
        {hasCareFlagged && (
          <div className="diary-panel rounded-2xl border border-lavender/40 p-5 space-y-3">
            <div className="flex items-center gap-2 font-ui-label text-xs text-lavender">
              <AlertTriangle className="h-4 w-4" />
              <span>A quiet note of care</span>
            </div>
            <p className="text-xs leading-relaxed text-cream/90">
              Some of what you shared carries heavy weight. You don&apos;t have to carry it alone—free,
              confidential listeners are always reachable:
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {CARE_HELPLINES.map((h) => (
                <div key={h.name} className="rounded-xl border border-muted-blue/20 bg-midnight/60 p-3">
                  <p className="font-ui-label text-[11px] text-gold">{h.region}</p>
                  <p className="text-xs font-medium text-cream">{h.name}</p>
                  <p className="text-[11px] text-muted-blue">{h.contact}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* In-App Moderation Notifications */}
        {notifications.length > 0 && (
          <div className="diary-card rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 font-ui-label text-xs text-gold">
                <Bell className="h-3.5 w-3.5" />
                Caretaker notes ({unreadCount} unread)
              </span>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    await markNotificationsRead(user.id);
                    await notificationsQuery.refetch();
                  }}
                  className="font-ui-label text-[11px] text-muted-blue hover:text-cream"
                >
                  Mark read
                </button>
              )}
            </div>
            <div className="space-y-1.5">
              {notifications.slice(0, 4).map((n) => (
                <div
                  key={n.id}
                  className={`rounded-xl border px-3 py-2 text-xs ${
                    n.readAt
                      ? 'border-muted-blue/15 bg-midnight/35 text-muted-blue'
                      : 'border-gold/30 bg-gold/10 text-cream'
                  }`}
                >
                  <p className="font-medium">{n.title}</p>
                  <p className="mt-0.5 text-[11px] opacity-85">{n.body}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Drafts Strip */}
        {draft && (draft.title || draft.story) && (
          <div className="diary-panel flex flex-wrap items-center justify-between gap-4 rounded-2xl p-4">
            <div>
              <span className="font-ui-label text-[10px] tracking-[0.16em] uppercase text-gold">
                Saved Draft
              </span>
              <p className="font-serif-editorial text-xl text-cream">
                {draft.title || 'Untitled memory in progress'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={openCreateWizard}
                className="rounded-full border border-gold/55 bg-gold/20 px-4 py-1.5 font-ui-label text-xs text-cream hover:bg-gold/30"
              >
                Continue
              </button>
              <button
                type="button"
                onClick={handleDiscardDraft}
                className="rounded-full border border-muted-blue/25 px-3.5 py-1.5 font-ui-label text-xs text-muted-blue hover:text-cream"
              >
                Discard
              </button>
            </div>
          </div>
        )}

        {/* Phase 5B My Memory Tree Sanctuary Card */}
        <div className="diary-card flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
          <div className="flex items-start gap-4">
            <div className="rounded-xl border border-gold/25 bg-midnight/70 p-3">
              <Trees className="h-6 w-6 text-gold" />
            </div>
            <div>
              <h2 className="font-serif-editorial text-2xl text-cream">My Memory Tree</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-blue">
                A living tree in The Grove whose branches gather your chapters and milestones.
                Private by default.
              </p>
              <label className="mt-2.5 inline-flex cursor-pointer items-center gap-2 text-xs text-cream/85">
                <input
                  type="checkbox"
                  disabled={treePublicBusy}
                  checked={treeSettingsQuery.data?.isPublic ?? false}
                  onChange={handleToggleTreeVisibility}
                  className="accent-gold"
                />
                <span>Make my tree visible in The Grove (public memories only)</span>
              </label>
            </div>
          </div>
          <button
            type="button"
            onClick={() => flyToDistrict('grove')}
            className="inline-flex items-center gap-1.5 rounded-full border border-gold/50 bg-gold/15 px-4 py-2 font-ui-label text-xs text-cream hover:bg-gold/25"
          >
            <Compass className="h-3.5 w-3.5 text-gold" />
            Visit The Grove in 3D
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('mine')}
            className={`rounded-full border px-4 py-2 font-ui-label text-xs transition ${
              tab === 'mine'
                ? 'border-gold bg-gold/20 text-cream'
                : 'border-muted-blue/25 text-muted-blue hover:text-cream'
            }`}
          >
            My memories ({myMemories.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('saved')}
            className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 font-ui-label text-xs transition ${
              tab === 'saved'
                ? 'border-gold bg-gold/20 text-cream'
                : 'border-muted-blue/25 text-muted-blue hover:text-cream'
            }`}
          >
            <Bookmark className="h-3.5 w-3.5" />
            Saved stories ({savedIds.length})
          </button>
        </div>

        {/* MY MEMORIES LIST */}
        {tab === 'mine' && (
          <div className="space-y-3">
            {myMemoriesQuery.isPending ? (
              <div className="space-y-3">
                {[0, 1].map((i) => (
                  <div key={i} className="h-28 animate-pulse rounded-2xl bg-slate-deep/70" />
                ))}
              </div>
            ) : myMemories.length === 0 ? (
              <div className="diary-card rounded-2xl p-8 text-center">
                <p className="font-serif-editorial text-2xl text-cream">
                  Your skyline is waiting for its first light.
                </p>
                <button
                  type="button"
                  onClick={openCreateWizard}
                  className="mt-4 inline-flex items-center gap-2 rounded-full border border-gold/55 bg-gold/20 px-5 py-2 font-ui-label text-xs text-cream"
                >
                  <Plus className="h-3.5 w-3.5 text-gold" />
                  Build your first memory
                </button>
              </div>
            ) : (
              myMemories.map((m) => (
                <article key={m.id} className="diary-panel rounded-2xl p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 font-ui-label text-[11px]">
                        <span className="capitalize text-gold">{m.privacy}</span>
                        <span className="text-muted-blue">· {m.eventYear}</span>
                        <span className="text-muted-blue">
                          · {DISTRICT_BY_ID[m.districtId]?.name}
                        </span>
                        {m.status === 'pending' && (
                          <span className="rounded-full border border-lavender/40 px-2 py-0.5 text-lavender">
                            Awaiting review
                          </span>
                        )}
                        {m.status === 'rejected' && (
                          <span className="rounded-full border border-gold/45 px-2 py-0.5 text-gold">
                            Needs changes
                          </span>
                        )}
                        {m.status === 'hidden' && (
                          <span className="rounded-full border border-muted-blue/40 px-2 py-0.5 text-muted-blue">
                            Hidden
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1 font-serif-editorial text-2xl text-cream">{m.title}</h3>
                    </div>

                    <select
                      value={m.privacy}
                      onChange={(e) => handlePrivacyChange(m.id, e.target.value as MemoryPrivacy)}
                      aria-label={`Change privacy for ${m.title}`}
                      title={
                        AUTO_APPROVE
                          ? 'Change visibility'
                          : 'Switching private to public sends for gentle review'
                      }
                      className="rounded-full border border-muted-blue/30 bg-midnight/75 px-3 py-1.5 font-ui-label text-xs text-cream"
                    >
                      <option value="public">Public</option>
                      <option value="anonymous">Anonymous</option>
                      <option value="private">Private</option>
                    </select>
                  </div>

                  {m.reviewNote && (
                    <p className="rounded-xl border border-gold/25 bg-midnight/60 px-3 py-2 text-xs text-gold">
                      Caretaker note: {m.reviewNote}
                    </p>
                  )}

                  <p className="line-clamp-2 text-xs leading-relaxed text-muted-blue">{m.story}</p>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-gold/15">
                    <QuickPlacePhotoButton
                      memoryId={m.id}
                      onUploaded={async () => {
                        await myMemoriesQuery.refetch();
                      }}
                    />

                    <button
                      type="button"
                      onClick={() => {
                        navigate('/');
                        selectBuildingByMemoryId(m.id);
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-gold/35 px-3 py-1 text-xs text-gold hover:bg-gold/15"
                    >
                      <Compass className="h-3.5 w-3.5" />
                      View in city
                    </button>

                    <button
                      type="button"
                      onClick={() => selectBuildingByMemoryId(m.id)}
                      className="inline-flex items-center gap-1 rounded-full border border-muted-blue/30 px-3 py-1 text-xs text-cream/85 hover:border-gold/40"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit / Chapters
                    </button>

                    {deleteTargetId === m.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteOwnMemory(m.id, user.id);
                            setDeleteTargetId(null);
                            await myMemoriesQuery.refetch();
                            await invalidateCityData();
                          }}
                          className="rounded-full border border-gold/55 bg-gold/20 px-3 py-1 text-xs text-cream"
                        >
                          Remove building
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTargetId(null)}
                          className="px-2 py-1 text-xs text-muted-blue"
                        >
                          Keep
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setDeleteTargetId(m.id)}
                        className="inline-flex items-center gap-1 rounded-full border border-muted-blue/25 px-3 py-1 text-xs text-muted-blue hover:text-cream"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    )}
                  </div>
                </article>
              ))
            )}
          </div>
        )}

        {/* SAVED STORIES (WITH GRACEFUL TOMBSTONES) */}
        {tab === 'saved' && (
          <div className="grid gap-4 sm:grid-cols-2">
            {loadingSaved ? (
              <div className="h-36 animate-pulse rounded-2xl bg-slate-deep/70" />
            ) : savedEntries.length === 0 ? (
              <p className="text-sm italic text-muted-blue">
                Stories you bookmark along your walks will stay here quietly.
              </p>
            ) : (
              savedEntries.map((entry) =>
                entry.isTombstone || !entry.memory ? (
                  <div
                    key={entry.memoryId}
                    className="diary-card flex flex-col justify-between rounded-2xl border-muted-blue/25 p-5"
                  >
                    <p className="font-serif-editorial text-lg italic text-muted-blue">
                      This memory has been returned to its owner.
                    </p>
                    <button
                      type="button"
                      onClick={async () => {
                        await toggleSavedMemory(entry.memoryId, user.id, true);
                        await invalidateCityData();
                      }}
                      className="mt-4 self-start font-ui-label text-xs text-gold hover:underline"
                    >
                      Remove from list
                    </button>
                  </div>
                ) : (
                  <article key={entry.memoryId} className="diary-card rounded-2xl p-5 space-y-2.5">
                    <div className="flex items-center justify-between text-[11px] font-ui-label text-gold">
                      <span>{DISTRICT_BY_ID[entry.memory.districtId]?.name}</span>
                      <span>{entry.memory.eventYear}</span>
                    </div>
                    <h3 className="font-serif-editorial text-2xl text-cream flex items-center gap-2">
                      {entry.memory.title}
                      {entry.memory.privacy === 'anonymous' && (
                        <Lock className="h-3.5 w-3.5 text-lavender" />
                      )}
                    </h3>
                    <p className="line-clamp-3 font-serif-editorial text-base text-cream/80">
                      {entry.memory.story}
                    </p>
                    <div className="flex items-center justify-between pt-2 border-t border-gold/15">
                      <button
                        type="button"
                        onClick={async () => {
                          await toggleSavedMemory(entry.memoryId, user.id, true);
                          await invalidateCityData();
                        }}
                        className="text-xs text-muted-blue hover:text-cream"
                      >
                        Remove
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          navigate('/');
                          selectBuildingByMemoryId(entry.memoryId);
                        }}
                        className="inline-flex items-center gap-1 text-xs text-gold hover:underline"
                      >
                        <Compass className="h-3.5 w-3.5" />
                        Open in city
                      </button>
                    </div>
                  </article>
                )
              )
            )}
          </div>
        )}

        {/* Account Export & Deletion */}
        <footer className="diary-card rounded-2xl p-5 space-y-4">
          <h2 className="font-ui-label text-xs tracking-[0.16em] uppercase text-muted-blue">
            Data &amp; Ownership
          </h2>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-2 rounded-full border border-gold/40 bg-gold/12 px-4 py-2 font-ui-label text-xs text-cream hover:bg-gold/20"
            >
              <Download className="h-3.5 w-3.5 text-gold" />
              Download my data (JSON)
            </button>

            {!confirmAccountDelete ? (
              <button
                type="button"
                onClick={() => setConfirmAccountDelete(true)}
                className="font-ui-label text-xs text-muted-blue hover:text-red-200"
              >
                Delete my account and all memories
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-cream">
                  Remove account, buildings, and photos permanently?
                </span>
                <button
                  type="button"
                  onClick={handleDeleteAccount}
                  className="rounded-full border border-red-400/50 bg-red-950/50 px-3.5 py-1.5 text-xs text-red-100"
                >
                  Confirm delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAccountDelete(false)}
                  className="px-2 py-1 text-xs text-muted-blue hover:text-cream"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </footer>

        <SiteFooter />
      </div>
    </section>
  );
};
