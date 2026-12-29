import { ONLINE_BASE, type ScoreEntry } from './types';

const localKey = (mapId: string, carId: string) => `qishan.scores.${mapId}.${carId}`;

export function localScores(mapId: string, carId: string): ScoreEntry[] {
  try {
    const raw = localStorage.getItem(localKey(mapId, carId));
    if (!raw) return [];
    const arr = JSON.parse(raw) as ScoreEntry[];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function saveLocalScore(mapId: string, entry: Omit<ScoreEntry, 'source' | 'date'> & { date?: number }): ScoreEntry {
  const row: ScoreEntry = {
    ...entry,
    date: entry.date ?? Date.now(),
    source: 'local',
  };
  try {
    const rows = localScores(mapId, entry.carId);
    rows.push(row);
    rows.sort((a, b) => a.time - b.time);
    localStorage.setItem(localKey(mapId, entry.carId), JSON.stringify(rows.slice(0, 30)));
  } catch {
    /* storage disabled */
  }
  return row;
}

export async function fetchScores(mapId: string, carId: string): Promise<ScoreEntry[]> {
  const local = localScores(mapId, carId);
  try {
    const res = await fetch(`${ONLINE_BASE}/api/scores?map=${encodeURIComponent(mapId)}&car=${encodeURIComponent(carId)}`, {
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) throw new Error(String(res.status));
    const data = (await res.json()) as { scores: Omit<ScoreEntry, 'source'>[] };
    const online = data.scores.map((s) => ({ ...s, source: 'online' as const }));
    return [...online, ...local].sort((a, b) => a.time - b.time).slice(0, 50);
  } catch {
    return local;
  }
}

export async function submitScore(mapId: string, entry: Omit<ScoreEntry, 'source' | 'date'>): Promise<{ online: boolean; entry: ScoreEntry }> {
  const local = saveLocalScore(mapId, entry);
  try {
    const res = await fetch(`${ONLINE_BASE}/api/scores?map=${encodeURIComponent(mapId)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(entry),
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) throw new Error(String(res.status));
    return { online: true, entry: local };
  } catch {
    return { online: false, entry: local };
  }
}

export function formatTime(ms: number) {
  if (!Number.isFinite(ms) || ms <= 0) return '--:--.---';
  const total = Math.floor(ms);
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const milli = total % 1000;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(milli).padStart(3, '0')}`;
}
