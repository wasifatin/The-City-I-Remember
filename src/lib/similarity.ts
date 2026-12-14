import type { CityBuilding, MemoryConnectionItem, EchoResult } from '@/lib/api/types';

/**
 * Similarity scoring interface.
 * Swap `scoreBuildingSimilarity` with an embedding cosine similarity call
 * (e.g., pgvector RPC) later without changing any UI or constellation code.
 */
export function scoreBuildingSimilarity(
  a: CityBuilding,
  b: CityBuilding
): { score: number; reason: string } {
  if (a.memoryId === b.memoryId) return { score: 0, reason: '' };

  const tagsA = new Set((a.emotionTags ?? []).map((t) => t.toLowerCase()));
  const sharedTags = (b.emotionTags ?? []).filter((t) => tagsA.has(t.toLowerCase()));

  let score = 0;
  const reasons: string[] = [];

  if (sharedTags.length > 0) {
    score += Math.min(0.5, sharedTags.length * 0.25);
    reasons.push(`shared ${sharedTags[0].toLowerCase()}`);
  }
  if (a.category && b.category && a.category === b.category) {
    score += 0.35;
    reasons.push(`shared ${a.category}`);
  }
  if (Math.abs(a.eventYear - b.eventYear) <= 5) {
    score += 0.18;
    if (reasons.length === 0) reasons.push('same decade');
  }
  if (a.districtId === b.districtId) {
    score += 0.12;
  }

  return {
    score: Number(Math.min(1, score).toFixed(3)),
    reason: reasons[0] ?? 'quiet resonance',
  };
}

function isPublicApproved(b: CityBuilding): boolean {
  if (b.privacy === 'private') return false;
  if (b.status && b.status !== 'approved') return false;
  return true;
}

/**
 * Returns up to 5 strongest connected public/anonymous memories for a selected memory.
 */
export function getLocalConnectionsForMemory(
  sourceId: string,
  pool: CityBuilding[],
  limit = 5
): MemoryConnectionItem[] {
  const source = pool.find((b) => b.memoryId === sourceId);
  if (!source || !isPublicApproved(source)) return [];

  const scored: MemoryConnectionItem[] = [];
  for (const cand of pool) {
    if (!isPublicApproved(cand) || cand.memoryId === sourceId) continue;
    const { score, reason } = scoreBuildingSimilarity(source, cand);
    if (score < 0.28) continue;
    scored.push({
      memoryId: sourceId,
      relatedMemoryId: cand.memoryId,
      title: cand.title,
      eventYear: cand.eventYear,
      districtId: cand.districtId,
      score,
      reason,
    });
  }

  return scored.sort((x, y) => y.score - x.score).slice(0, limit);
}

/**
 * Builds global faint constellation network capped at `maxLines` (default 150)
 * using only approved public/anonymous memories.
 */
export function buildGlobalConstellationEdges(
  pool: CityBuilding[],
  maxLines = 150
): { a: CityBuilding; b: CityBuilding; score: number; reason: string }[] {
  const publicPool = pool.filter(isPublicApproved);
  const edges: { a: CityBuilding; b: CityBuilding; score: number; reason: string }[] = [];

  for (let i = 0; i < publicPool.length; i += 1) {
    for (let j = i + 1; j < publicPool.length; j += 1) {
      const res = scoreBuildingSimilarity(publicPool[i], publicPool[j]);
      if (res.score >= 0.42) {
        edges.push({ a: publicPool[i], b: publicPool[j], ...res });
      }
    }
  }

  return edges.sort((x, y) => y.score - x.score).slice(0, maxLines);
}

/**
 * Picks ONE unseen public/anonymous memory from a different author for Echoes of the Same Feeling.
 */
export function pickLocalEcho(
  sourceId: string,
  seenIds: string[],
  pool: CityBuilding[]
): EchoResult | null {
  const source = pool.find((b) => b.memoryId === sourceId);
  if (!source) return null;

  const seenSet = new Set([...seenIds, sourceId]);
  const candidates = pool
    .filter((b) => isPublicApproved(b) && !seenSet.has(b.memoryId) && !b.isOwner)
    .map((b) => {
      const sim = scoreBuildingSimilarity(source, b);
      return {
        b,
        weight: sim.score + Math.random() * 0.18,
        reason: sim.reason || 'held the same feeling',
      };
    })
    .filter((item) => item.weight >= 0.25)
    .sort((x, y) => y.weight - x.weight);

  if (candidates.length === 0) return null;
  const pick = candidates[0];
  return {
    memoryId: pick.b.memoryId,
    title: pick.b.title,
    eventYear: pick.b.eventYear,
    districtId: pick.b.districtId,
    reason: pick.reason,
  };
}
