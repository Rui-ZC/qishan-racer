export type NetMode = 'lan' | 'online';

export interface RoomInfo {
  id: string;
  name: string;
  mapId: string;
  carId: string;
  laps: number;
  players: number;
  max: number;
  host: string;
  mode: NetMode;
}

export interface NetPlayer {
  id: string;
  name: string;
  carId: string;
  ready: boolean;
  progress: number;
  lap: number;
  time: number | null;
  finished: boolean;
}

export type RoomEvent =
  | { type: 'room'; room: RoomInfo; players: NetPlayer[]; you: string }
  | { type: 'start'; startAt: number; mapId: string; laps: number }
  | { type: 'state'; players: NetPlayer[] }
  | { type: 'error'; message: string }
  | { type: 'closed' };

export type ClientMessage =
  | { type: 'ready'; ready: boolean }
  | { type: 'start' }
  | { type: 'state'; progress: number; lap: number; speed: number }
  | { type: 'finish'; time: number };

export interface ScoreEntry {
  name: string;
  carId: string;
  time: number;
  bestLap: number;
  laps: number;
  date: number;
  source: 'local' | 'online';
}

const uid = () => Math.random().toString(36).slice(2, 8);

export function makeRoom(mode: NetMode, opts: Partial<RoomInfo> = {}): RoomInfo {
  return {
    id: uid(),
    name: opts.name || '旗山环线房间',
    mapId: opts.mapId || 'fjnu',
    carId: opts.carId || 'gt',
    laps: opts.laps ?? 3,
    players: 1,
    max: opts.max ?? 8,
    host: opts.host || '房主',
    mode,
  };
}

export const LAN_HTTP = '/api/lan';
export const ONLINE_BASE = (import.meta.env.VITE_ONLINE_URL as string | undefined) || 'https://ranking.racer.828696.xyz';
