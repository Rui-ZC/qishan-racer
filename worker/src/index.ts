export interface Env {
  ROOMS: DurableObjectNamespace;
  HUB: DurableObjectNamespace;
  BOARD: DurableObjectNamespace;
}

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'content-type',
  'access-control-allow-methods': 'GET,POST,OPTIONS',
};

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', ...CORS } });

const rid = () => Math.random().toString(36).slice(2, 10);

export interface Room {
  id: string;
  name: string;
  mapId: string;
  carId: string;
  laps: number;
  max: number;
  host: string;
  players: number;
  createdAt: number;
}

/** Directory of public rooms kept inside a single Durable Object. */
export class RoomDirectory {
  private rooms = new Map<string, Room>();

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname.endsWith('/prune')) {
      const now = Date.now();
      for (const [key, room] of this.rooms) if (now - room.createdAt > 6 * 3600_000) this.rooms.delete(key);
      return json({ ok: true });
    }
    if (url.pathname.endsWith('/touch')) {
      const body = (await req.json().catch(() => null)) as { id?: string; players?: number; host?: string } | null;
      const room = body?.id ? this.rooms.get(body.id) : undefined;
      if (!room) return json({ ok: false }, 404);
      if (!body?.players) {
        this.rooms.delete(room.id);
        return json({ ok: true, removed: true });
      }
      room.players = body.players;
      if (body.host) room.host = body.host;
      return json({ ok: true });
    }
    if (req.method === 'POST') {
      const body = (await req.json().catch(() => ({}))) as Partial<Room>;
      const room: Room = {
        id: rid(),
        name: (body.name || '旗山环线房间').slice(0, 24),
        mapId: body.mapId || 'fjnu',
        carId: body.carId || 'gt',
        laps: Number(body.laps) || 3,
        max: Math.min(8, Number(body.max) || 8),
        host: (body.host || '房主').slice(0, 16),
        players: 1,
        createdAt: Date.now(),
      };
      this.rooms.set(room.id, room);
      return json({ room });
    }
    const rooms = [...this.rooms.values()].sort((a, b) => b.createdAt - a.createdAt).slice(0, 40);
    return json({ rooms });
  }
}

interface Player {
  id: string;
  name: string;
  carId: string;
  ready: boolean;
  progress: number;
  lap: number;
  time: number | null;
  finished: boolean;
  ws: WebSocket;
}

/** One Durable Object per room, relaying positions and start signals. */
export class RoomHub {
  private players = new Map<string, Player>();
  private room: Room | null = null;
  private hostId = '';

  constructor(
    private ctx: DurableObjectState,
    private env: Env,
  ) {}

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname.endsWith('/init')) {
      this.room = (await req.json().catch(() => null)) as Room | null;
      return json({ ok: true });
    }
    if (url.pathname.endsWith('/ws')) {
      if (req.headers.get('upgrade') !== 'websocket') return json({ error: 'websocket required' }, 426);
      const name = (url.searchParams.get('name') || '车手').slice(0, 16);
      const carId = url.searchParams.get('car') || 'gt';
      if (this.players.size >= (this.room?.max ?? 8)) return json({ error: 'room full' }, 403);
      const pair = new WebSocketPair();
      const client = pair[0];
      const server = pair[1];
      const pid = rid().slice(0, 6);
      server.accept();
      const player: Player = {
        id: pid,
        name,
        carId,
        ready: false,
        progress: 0,
        lap: 1,
        time: null,
        finished: false,
        ws: server,
      };
      this.players.set(pid, player);
      if (!this.hostId || this.room?.host === player.name) this.hostId = pid;
      if (!this.room) {
        this.room = {
          id: 'online',
          name: '旗山环线房间',
          mapId: 'fjnu',
          carId,
          laps: 3,
          max: 8,
          host: name,
          players: 1,
          createdAt: Date.now(),
        };
      }
      this.send(server, { type: 'room', room: this.info(), players: this.list(), you: pid });
      this.broadcast({ type: 'room', room: this.info(), players: this.list() });
      this.syncDirectory();

      server.addEventListener('message', (ev: MessageEvent) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(ev.data));
        } catch {
          return;
        }
        if (msg.type === 'ready') {
          player.ready = !!msg.ready;
          this.broadcast({ type: 'room', room: this.info(), players: this.list() });
        } else if (msg.type === 'start') {
          if (this.room && this.hostId === pid) {
            this.broadcast({ type: 'start', startAt: Date.now() + 3600, mapId: this.room.mapId, laps: this.room.laps });
          }
        } else if (msg.type === 'state') {
          player.progress = Number(msg.progress) || 0;
          player.lap = Number(msg.lap) || 1;
          this.broadcast({ type: 'state', players: this.list() });
        } else if (msg.type === 'finish') {
          player.finished = true;
          player.time = Number(msg.time) || null;
          this.broadcast({ type: 'state', players: this.list() });
        }
      });
      server.addEventListener('close', () => {
        this.players.delete(pid);
        if (this.room && this.players.size > 0) {
          const first = this.players.values().next().value as Player;
          if (this.hostId === pid) this.hostId = first.id;
          this.room.host = first.name;
        }
        this.broadcast({ type: 'room', room: this.info(), players: this.list() });
        this.syncDirectory();
      });
      return new Response(null, { status: 101, webSocket: client });
    }
    return json({ error: 'not found' }, 404);
  }

  private info(): Room {
    return { ...(this.room as Room), players: this.players.size };
  }

  private syncDirectory() {
    if (!this.room) return;
    const body = JSON.stringify({ id: this.room.id, players: this.players.size, host: this.room.host });
    void this.env.ROOMS.get(this.env.ROOMS.idFromName('directory'))
      .fetch(new Request('https://do/touch', { method: 'POST', body, headers: { 'content-type': 'application/json' } }))
      .catch(() => undefined);
  }

  private list() {
    return [...this.players.values()].map((p) => ({
      id: p.id,
      name: p.name,
      carId: p.carId,
      ready: p.ready,
      progress: p.progress,
      lap: p.lap,
      time: p.time,
      finished: p.finished,
    }));
  }

  private send(ws: WebSocket, msg: unknown) {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      /* socket closed */
    }
  }

  private broadcast(msg: unknown) {
    const data = JSON.stringify(msg);
    for (const p of this.players.values()) {
      try {
        p.ws.send(data);
      } catch {
        /* ignore */
      }
    }
  }
}

interface Score {
  name: string;
  carId: string;
  time: number;
  bestLap: number;
  laps: number;
  date: number;
}

/** Global per-map leaderboard. */
export class Leaderboard {
  constructor(private ctx: DurableObjectState) {}

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const map = (url.searchParams.get('map') || 'fjnu').slice(0, 24);
    const key = `scores:${map}`;
    if (req.method === 'POST') {
      const body = (await req.json().catch(() => null)) as Partial<Score> | null;
      if (!body || typeof body.time !== 'number' || typeof body.bestLap !== 'number') return json({ error: 'bad score' }, 400);
      const time = Math.round(body.time);
      const bestLap = Math.round(body.bestLap);
      if (time < 20000 || time > 7200000) return json({ error: 'time out of range' }, 400);
      if (bestLap < 8000 || bestLap > time) return json({ error: 'lap out of range' }, 400);
      const rows = (await this.ctx.storage.get<Score[]>(key)) || [];
      rows.push({
        name: String(body.name || '匿名车手').slice(0, 16),
        carId: String(body.carId || 'gt').slice(0, 12),
        time,
        bestLap,
        laps: Math.max(1, Math.min(20, Number(body.laps) || 3)),
        date: Date.now(),
      });
      rows.sort((a, b) => a.time - b.time);
      await this.ctx.storage.put(key, rows.slice(0, 100));
      return json({ ok: true, rank: rows.findIndex((r) => r.time === time) + 1 });
    }
    const rows = (await this.ctx.storage.get<Score[]>(key)) || [];
    return json({ scores: rows.slice(0, 50) });
  }
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

    if (url.pathname === '/' || url.pathname === '/health') {
      return json({ ok: true, service: 'qishan-racer', rooms: true, leaderboard: true });
    }

    if (url.pathname === '/api/scores') {
      const stub = env.BOARD.get(env.BOARD.idFromName('global'));
      return stub.fetch(req);
    }

    if (url.pathname === '/api/rooms') {
      const dir = env.ROOMS.get(env.ROOMS.idFromName('directory'));
      if (req.method === 'POST') {
        const body = (await req.clone().json().catch(() => ({}))) as Partial<Room>;
        const created = await dir.fetch(
          new Request('https://do/create', {
            method: 'POST',
            body: JSON.stringify(body),
            headers: { 'content-type': 'application/json' },
          }),
        );
        const data = (await created.json()) as { room: Room };
        const hub = env.HUB.get(env.HUB.idFromName(data.room.id));
        await hub.fetch(
          new Request('https://do/init', {
            method: 'POST',
            body: JSON.stringify(data.room),
            headers: { 'content-type': 'application/json' },
          }),
        );
        return json(data);
      }
      return dir.fetch(req);
    }

    const wsMatch = url.pathname.match(/^\/api\/rooms\/([^/]+)\/ws$/);
    if (wsMatch) {
      const hub = env.HUB.get(env.HUB.idFromName(wsMatch[1]));
      return hub.fetch(req);
    }

    return json({ error: 'not found' }, 404);
  },
};
