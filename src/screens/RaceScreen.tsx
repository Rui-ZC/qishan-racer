import { useEffect, useRef, useState } from 'react';
import type { MapDef } from '../data/maps';
import type { Settings } from '../App';
import { Race, type HudSnapshot, type RaceResult } from '../game/engine';
import type { NetClient } from '../net/client';
import type { NetPlayer, RoomEvent, RoomInfo } from '../net/types';
import { clock, shortClock } from '../ui/format';

interface NetInfo {
  client: NetClient;
  room: RoomInfo;
  players: NetPlayer[];
}

const GHOST_COLORS = ['#ffcf5c', '#5ad7ff', '#ff7a90', '#a8e063', '#c9a0ff', '#ffb46b', '#8ecbff'];

type Ghost = { mesh: ReturnType<Race['addGhost']>; s: number; shown: number };

interface Props {
  settings: Settings;
  map: MapDef;
  net: NetInfo | null;
  onExit: () => void;
  onFinish: (r: RaceResult) => void;
  onRestart: () => void;
}

export default function RaceScreen({ settings, map, net, onExit, onFinish }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const miniRef = useRef<HTMLCanvasElement>(null);
  const raceRef = useRef<Race | null>(null);
  const finishRef = useRef(onFinish);
  const netRef = useRef(net);
  const finishedRef = useRef(false);
  const [runKey, setRunKey] = useState(0);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [count, setCount] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [fatal, setFatal] = useState('');
  const [toast, setToast] = useState('');
  const [netPlayers, setNetPlayers] = useState<NetPlayer[]>(net?.players ?? []);
  const ghostsRef = useRef<Map<string, Ghost>>(new Map());

  finishRef.current = onFinish;
  netRef.current = net;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    finishedRef.current = false;
    setHud(null);
    setCount(null);
    setPaused(false);
    setFatal('');

    let race: Race;
    try {
      race = new Race({
        canvas,
        map,
        carId: settings.carId,
        opponents: net ? Math.max(0, Math.min(7, net.room.max - Math.max(1, net.players.length))) : settings.opponents,
        difficulty: settings.difficulty,
        quality: settings.quality,
        lapLimit: settings.laps,
        timeOfDay: settings.timeOfDay,
        events: {
          onHud: setHud,
          onCountdown: (n) => {
            if (n === null) return;
            setCount(n);
            if (n === 0) window.setTimeout(() => setCount((c) => (c === 0 ? null : c)), 750);
          },
          onPause: (p) => {
            setPaused(p);
            if (p) raceRef.current?.audio.suspend();
            else raceRef.current?.audio.resume();
          },
          onFinish: (r) => {
            if (finishedRef.current) return;
            finishedRef.current = true;
            net?.client.send({ type: 'finish', time: Math.round(r.time * 1000) });
            finishRef.current(r);
          },
        },
        onRemoteUpdate: net
          ? (() => {
              let last = 0;
              return (s: { s: number; lap: number; speed: number }) => {
                const now = performance.now();
                if (now - last < 220) return;
                last = now;
                net.client.send({ type: 'state', progress: s.s, lap: s.lap, speed: s.speed });
              };
            })()
          : undefined,
      });
    } catch (err) {
      setFatal(err instanceof Error ? err.message : '无法初始化 3D 场景，请确认浏览器支持 WebGL2。');
      return;
    }
    raceRef.current = race;
    if (import.meta.env.DEV) (window as unknown as { __race?: unknown }).__race = race;
    race.setVolume(settings.volume);
    race.setMuted(settings.muted);
    race.start();

    return () => {
      race.dispose();
      if (raceRef.current === race) raceRef.current = null;
    };
    // Race is created once per run; internal restarts bump runKey.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runKey]);

  useEffect(() => {
    if (!net) return;
    const client = net.client;
    const syncGhosts = (list: NetPlayer[]) => {
      const race = raceRef.current;
      if (!race) return;
      const seen = new Set<string>();
      list.forEach((p, i) => {
        if (p.id === client.playerId) return;
        seen.add(p.id);
        let g = ghostsRef.current.get(p.id);
        if (!g) {
          const mesh = race.addGhost(p.id, GHOST_COLORS[i % GHOST_COLORS.length]);
          g = { mesh, s: p.progress, shown: p.progress };
          ghostsRef.current.set(p.id, g);
        }
        g.s = p.progress;
      });
      for (const [id, g] of ghostsRef.current) {
        if (seen.has(id)) continue;
        g.mesh.group.parent?.remove(g.mesh.group);
        g.mesh.dispose();
        ghostsRef.current.delete(id);
      }
    };
    const handler = (e: RoomEvent) => {
      if (e.type === 'state' || e.type === 'room') {
        setNetPlayers(e.players);
        syncGhosts(e.players);
      } else if (e.type === 'error') setToast(e.message);
      else if (e.type === 'closed') setToast('联机连接已断开，本局以单机继续');
    };
    client.onEvent = handler;
    return () => {
      client.onEvent = () => {};
      for (const g of ghostsRef.current.values()) {
        g.mesh.group.parent?.remove(g.mesh.group);
        g.mesh.dispose();
      }
      ghostsRef.current.clear();
    };
  }, [net]);

  useEffect(() => {
    if (!net) return;
    let raf = 0;
    let last = performance.now();
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const race = raceRef.current;
      const now = performance.now();
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!race) return;
      const len = race.track.length;
      for (const g of ghostsRef.current.values()) {
        let diff = g.s - g.shown;
        if (diff > len / 2) diff -= len;
        if (diff < -len / 2) diff += len;
        g.shown = (((g.shown + diff * (1 - Math.exp(-dt * 7))) % len) + len) % len;
        const smp = race.track.sampleAt(g.shown);
        g.mesh.group.position.set(smp.x, 0, smp.z);
        g.mesh.group.rotation.y = smp.heading;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [net]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(''), 3200);
    return () => window.clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    const canvas = miniRef.current;
    const data = hud?.minimap;
    if (!canvas || !data) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth || 216;
    const h = canvas.clientHeight || 170;
    if (canvas.width !== Math.round(w * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const sx = w / 240;
    const sy = h / 240;
    const ms = Math.min(sx, sy);
    const ox = (w - 240 * ms) / 2;
    const oy = (h - 240 * ms) / 2;
    const step = Math.max(1, Math.floor(data.path.length / 480));

    ctx.beginPath();
    for (let i = 0; i < data.path.length; i += step) {
      const p = data.path[i];
      const px = ox + p[0] * ms;
      const py = oy + p[1] * ms;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,207,92,0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();

    for (const c of data.cars) {
      const px = ox + c.x * ms;
      const py = oy + c.z * ms;
      ctx.beginPath();
      ctx.arc(px, py, c.player ? 4.2 : 2.8, 0, Math.PI * 2);
      ctx.fillStyle = c.color;
      ctx.fill();
      if (c.player) {
        ctx.beginPath();
        ctx.arc(px, py, 7, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }
  }, [hud]);

  const restart = () => {
    setRunKey((k) => k + 1);
  };

  const pause = () => {
    const race = raceRef.current;
    if (!race) return;
    race.setPaused(true);
    setPaused(true);
    race.audio.suspend();
  };

  const resume = () => {
    const race = raceRef.current;
    if (!race) return;
    race.setPaused(false);
    setPaused(false);
    race.audio.resume();
  };

  const standings = hud?.standings ?? [];
  const leader = standings.length ? standings[0].progress : 0;

  if (fatal) {
    return (
      <div className="race">
        <div className="race-error">
          <div className="box">
            <h2>场景启动失败</h2>
            <p>{fatal}</p>
            <button className="btn primary" style={{ marginTop: 20 }} onClick={onExit}>
              返回主菜单
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="race">
      <canvas ref={canvasRef} className="scene" />

      <div className="hud">
        <div className="hud-top">
          <div className="hud-left">
            <div className="hud-block">
              <div className="k">位置</div>
              <div className="hud-pos">
                {hud?.position ?? 1}
                <small>/{hud?.total ?? 1}</small>
              </div>
            </div>
            <div className="hud-block">
              <div className="k">圈数</div>
              <div className="v">
                {hud?.lap ?? 1}
                <small>/{hud?.laps ?? map.laps}</small>
              </div>
            </div>
            <div className="hud-block">
              <div className="k">最佳圈</div>
              <div className="v" style={{ fontSize: 16 }}>
                {hud?.bestLap ? shortClock(hud.bestLap) : '--:--'}
              </div>
            </div>
          </div>

          <div className="hud-timer">
            <div className="t">{clock(hud?.time ?? 0)}</div>
            <div className="s">
              {map.name}
              {net ? ' · 联机' : ''}
            </div>
          </div>

          <div className="hud-actions">
            <button onClick={pause}>暂停</button>
            <button onClick={() => raceRef.current?.cycleCamera()}>视角</button>
            <button onClick={() => raceRef.current?.toggleMute()}>
              {hud?.muted ? '声音关' : '声音开'}
            </button>
          </div>
        </div>

        <div className="hud-right">
          <div className="standings">
            <h4>实时排名</h4>
            {standings.map((s, i) => {
              const gap = i === 0 ? '' : s.finished ? '完赛' : `+${Math.max(0, Math.round(leader - s.progress))}m`;
              return (
                <div key={s.id} className={`standing-row ${s.isPlayer ? 'me' : ''}`}>
                  <span>{i + 1}</span>
                  <span className="swatch" style={{ background: s.color }} />
                  <b>{s.isPlayer ? '你' : s.name}</b>
                  <span className="gap">{gap}</span>
                </div>
              );
            })}
          </div>

          {net && (
            <div className="net-panel">
              <h4>联机车手</h4>
              {netPlayers.length === 0 && <div className="np-row">等待同步…</div>}
              {netPlayers.map((p) => (
                <div className="np-row" key={p.id}>
                  <b>{p.name}</b>
                  <span>{p.finished ? '完赛' : `第 ${p.lap} 圈`}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {hud?.drifting && !paused && <div className="drift-tag">DRIFT</div>}
        {hud?.offRoad && !paused && <div className="offroad-tag">离开赛道 · 抓地力下降</div>}

        <div className="hud-minimap">
          <canvas ref={miniRef} />
        </div>

        <div className="speedo">
          <div>
            <span className="num">{Math.round(hud?.speed ?? 0)}</span>
            <span className="unit">KM/H</span>
          </div>
          <div className="side">
            <div className="gear">{hud?.gear === 0 ? 'R' : hud?.gear ?? 1}</div>
            <div className={`nitro ${hud && hud.nitro > 0.02 ? 'active' : ''}`}>
              <div className="lbl">
                <span>NITRO</span>
                <span>{Math.round((hud?.nitro ?? 1) * 100)}%</span>
              </div>
              <div className="track">
                <i style={{ width: `${(hud?.nitro ?? 1) * 100}%` }} />
              </div>
            </div>
          </div>
        </div>

        <div className="race-note">WASD / 方向键驾驶 · 空格手刹 · Shift 氮气 · C 视角 · R 复位 · M 静音 · Esc 暂停</div>
      </div>

      {count !== null && (
        <div className="countdown">
          <div className="ring">
            <b>{count > 0 ? count : 'GO'}</b>
          </div>
        </div>
      )}

      {paused && (
        <div className="overlay">
          <div className="overlay-panel">
            <span className="eyebrow">RACE PAUSED</span>
            <h2>比赛暂停</h2>
            <p className="hint">
              {map.name} · 第 {hud?.lap ?? 1} / {hud?.laps ?? map.laps} 圈 · {clock(hud?.time ?? 0)}
            </p>
            <div className="overlay-actions">
              <button className="btn primary" onClick={resume}>
                继续比赛
              </button>
              <button className="btn" onClick={restart}>
                重新开始
              </button>
              <button className="btn ghost" onClick={onExit}>
                退出到主菜单
              </button>
            </div>
            <div className="keymap">
              <div>
                <span>油门 / 刹车</span>
                <span>
                  <kbd>W</kbd> <kbd>S</kbd>
                </span>
              </div>
              <div>
                <span>转向</span>
                <span>
                  <kbd>A</kbd> <kbd>D</kbd>
                </span>
              </div>
              <div>
                <span>手刹漂移</span>
                <kbd>Space</kbd>
              </div>
              <div>
                <span>氮气</span>
                <kbd>Shift</kbd>
              </div>
              <div>
                <span>切换视角</span>
                <kbd>C</kbd>
              </div>
              <div>
                <span>复位到赛道</span>
                <kbd>R</kbd>
              </div>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
