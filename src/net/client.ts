import { LAN_HTTP, ONLINE_BASE, type ClientMessage, type NetMode, type RoomInfo, type RoomEvent } from './types';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { 'content-type': 'application/json', ...(init?.headers || {}) } });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return (await res.json()) as T;
}

export class NetClient {
  readonly mode: NetMode;
  readonly room: RoomInfo;
  private ws: WebSocket | null = null;
  private queue: ClientMessage[] = [];
  onEvent: (e: RoomEvent) => void = () => {};
  playerId = '';

  constructor(mode: NetMode, room: RoomInfo) {
    this.mode = mode;
    this.room = room;
  }

  static async list(mode: NetMode): Promise<RoomInfo[]> {
    if (mode === 'lan') {
      const data = await request<{ rooms: RoomInfo[] }>(`${LAN_HTTP}/rooms`);
      return data.rooms.map((r) => ({ ...r, mode: 'lan' }));
    }
    const data = await request<{ rooms: RoomInfo[] }>(`${ONLINE_BASE}/api/rooms`);
    return data.rooms.map((r) => ({ ...r, mode: 'online' }));
  }

  static async create(mode: NetMode, opts: Partial<RoomInfo>): Promise<RoomInfo> {
    if (mode === 'lan') {
      const data = await request<{ room: RoomInfo }>(`${LAN_HTTP}/rooms`, {
        method: 'POST',
        body: JSON.stringify(opts),
      });
      return { ...data.room, mode: 'lan' };
    }
    const data = await request<{ room: RoomInfo }>(`${ONLINE_BASE}/api/rooms`, {
      method: 'POST',
      body: JSON.stringify(opts),
    });
    return { ...data.room, mode: 'online' };
  }

  connect(name: string, carId: string) {
    const base =
      this.mode === 'lan'
        ? `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.hostname}:8787/ws`
        : ONLINE_BASE.replace(/^http/, 'ws') + `/api/rooms/${this.room.id}/ws`;
    const q = new URLSearchParams({ room: this.room.id, name, car: carId });
    const url = this.mode === 'lan' ? `${base}?${q}` : `${base}?${q}`;
    const ws = new WebSocket(url);
    this.ws = ws;
    ws.onopen = () => {
      for (const msg of this.queue) ws.send(JSON.stringify(msg));
      this.queue = [];
    };
    ws.onmessage = (ev) => {
      try {
        const data = JSON.parse(String(ev.data)) as RoomEvent;
        if (data.type === 'room') this.playerId = data.you;
        this.onEvent(data);
      } catch {
        /* ignore malformed frame */
      }
    };
    ws.onerror = () => this.onEvent({ type: 'error', message: '联机连接失败，请检查服务器' });
    ws.onclose = () => this.onEvent({ type: 'closed' });
  }

  send(msg: ClientMessage) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
    else this.queue.push(msg);
  }

  close() {
    this.ws?.close();
    this.ws = null;
  }
}
