import { useCallback, useEffect, useRef, useState } from 'react';
import { getMap, roadWidthLabel } from '../data/maps';
import type { Settings } from '../App';
import { NetClient } from '../net/client';
import type { NetMode, NetPlayer, RoomInfo } from '../net/types';
import { LAN_HTTP, ONLINE_BASE } from '../net/types';

interface Props {
  settings: Settings;
  onBack: () => void;
  onStart: (net: { client: NetClient; room: RoomInfo; players: NetPlayer[] }) => void;
}

export default function Room({ settings, onBack, onStart }: Props) {
  const [mode, setMode] = useState<NetMode>('lan');
  const [rooms, setRooms] = useState<RoomInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [joined, setJoined] = useState<RoomInfo | null>(null);
  const [players, setPlayers] = useState<NetPlayer[]>([]);
  const [you, setYou] = useState('');
  const [ready, setReady] = useState(false);
  const [creating, setCreating] = useState(false);
  const [roomName, setRoomName] = useState(`${settings.name} 的房间`);

  const clientRef = useRef<NetClient | null>(null);
  const startedRef = useRef(false);
  const roomRef = useRef<RoomInfo | null>(null);
  const playersRef = useRef<NetPlayer[]>([]);
  const onStartRef = useRef(onStart);
  const settingsRef = useRef(settings);
  onStartRef.current = onStart;
  settingsRef.current = settings;

  const load = useCallback(async (m: NetMode) => {
    setLoading(true);
    setError('');
    try {
      const list = await NetClient.list(m);
      setRooms(list);
    } catch {
      setRooms([]);
      setError(
        m === 'lan'
          ? '未检测到局域网房间服务。请先运行 npm run lan，再刷新列表。'
          : '无法连接在线服务，请检查网络或在线后端是否已部署。',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(mode);
  }, [mode, load]);

  useEffect(() => {
    return () => {
      if (!startedRef.current) clientRef.current?.close();
    };
  }, []);

  const leave = () => {
    clientRef.current?.close();
    clientRef.current = null;
    setJoined(null);
    setPlayers([]);
    setYou('');
    setReady(false);
    setError('');
    void load(mode);
  };

  const begin = (room: RoomInfo) => {
    if (clientRef.current) clientRef.current.close();
    const client = new NetClient(mode, room);
    clientRef.current = client;
    startedRef.current = false;
    roomRef.current = room;
    setJoined(room);
    setError('');
    setPlayers([]);
    setYou('');
    setReady(false);

    client.onEvent = (e) => {
      if (e.type === 'room') {
        roomRef.current = e.room;
        playersRef.current = e.players;
        setJoined(e.room);
        setPlayers(e.players);
        if (e.you) {
          setYou(e.you);
          setReady(e.players.find((p) => p.id === e.you)?.ready ?? false);
        }
      } else if (e.type === 'state') {
        playersRef.current = e.players;
        setPlayers(e.players);
      } else if (e.type === 'start') {
        if (startedRef.current) return;
        startedRef.current = true;
        onStartRef.current({
          client,
          room: roomRef.current ?? room,
          players: playersRef.current,
        });
      } else if (e.type === 'error') {
        setError(e.message);
      } else if (e.type === 'closed') {
        if (!startedRef.current) {
          setError('连接已断开');
          setJoined(null);
          setPlayers([]);
          clientRef.current = null;
        }
      }
    };
    client.connect(settingsRef.current.name || '车手', settingsRef.current.carId);
  };

  const create = async () => {
    setCreating(true);
    setError('');
    try {
      const room = await NetClient.create(mode, {
        name: roomName.trim() || '旗山环线房间',
        mapId: settings.mapId,
        carId: settings.carId,
        laps: settings.laps ?? getMap(settings.mapId).laps,
        max: 8,
        host: settings.name || '车手',
      });
      begin(room);
    } catch {
      setError(mode === 'lan' ? '创建失败：局域网服务未启动（npm run lan）' : '创建失败：在线后端不可达');
    } finally {
      setCreating(false);
    }
  };

  const toggleReady = () => {
    const next = !ready;
    setReady(next);
    clientRef.current?.send({ type: 'ready', ready: next });
  };

  const isHost = joined !== null && players.length > 0 && players[0].id === you;

  if (joined) {
    const map = getMap(joined.mapId);
    return (
      <div className="screen">
        <header className="topbar">
          <div className="left">
            <button className="icon-btn" onClick={leave} title="退出房间">
              ←
            </button>
            <div className="brand">
              <span className="brand-mark">旗</span>
              <div>
                <b>{joined.name}</b>
                <small>{mode === 'lan' ? 'LAN ROOM' : 'ONLINE ROOM'}</small>
              </div>
            </div>
          </div>
          <div className="right">
            <span className="net-status online">
              <span className="dot" />
              {mode === 'lan' ? '局域网' : '在线'} · {players.length}/{joined.max}
            </span>
          </div>
        </header>

        <div className="page">
          <div className="room-layout">
            <div>
              <section className="card room-panel">
                <div className="head">
                  <h3>房间车手</h3>
                  <span className="pill">房间码 {joined.id}</span>
                </div>
                {players.map((p, i) => (
                  <div className="player-row" key={p.id}>
                    <span className="avatar">{p.name.slice(0, 1)}</span>
                    <div className="who">
                      <b>
                        {p.name}
                        {p.id === you ? '（你）' : ''}
                      </b>
                      <small>
                        {p.carId === 'gt' ? '逐风 GT' : p.carId === 'rs' ? '溪源 RS' : '玑衡 EV'}
                        {i === 0 ? ' · 房主' : ''}
                      </small>
                    </div>
                    {i === 0 && <span className="tag host">房主</span>}
                    <span className={`tag ${p.ready ? 'ready' : ''}`}>{p.ready ? '已准备' : '等待中'}</span>
                  </div>
                ))}
                {players.length === 0 && <div className="empty">正在连接房间…</div>}
                <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
                  <button className="btn" onClick={toggleReady}>
                    {ready ? '取消准备' : '准备'}
                  </button>
                  {isHost ? (
                    <button className="btn primary" style={{ flex: 1 }} onClick={() => clientRef.current?.send({ type: 'start' })}>
                      发车
                    </button>
                  ) : (
                    <div className="hint-line" style={{ flex: 1, alignItems: 'center' }}>
                      等待房主发车，空位由 AI 车手补齐。
                    </div>
                  )}
                </div>
                {error && <p className="err" style={{ marginTop: 12 }}>{error}</p>}
              </section>

              <section className="card room-panel">
                <div className="head">
                  <h3>{map.name}</h3>
                  <span className="pill amber">{joined.laps} 圈</span>
                </div>
                <p className="page-sub" style={{ marginTop: 0 }}>
                  {map.desc}
                </p>
                <div className="meta-row" style={{ marginTop: 14 }}>
                  <span>长度 <b>{(map.length / 1000).toFixed(2)} km</b></span>
                  <span>路宽 <b>{roadWidthLabel(map)}</b></span>
                  <span>模式 <b>真人 + AI 混赛</b></span>
                </div>
              </section>
            </div>

            <aside className="card room-panel">
              <div className="head">
                <h3>联机说明</h3>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="hint-line">
                  <span className="dot" style={{ width: 6, height: 6, borderRadius: 3, background: 'var(--mint)', marginTop: 7 }} />
                  <span>
                    <strong>同屏混赛</strong>：房间内真人车手一起发车，剩余车位由 AI 车手自动补齐，名次实时计算。
                  </span>
                </div>
                <div className="hint-line">
                  <span className="dot" style={{ width: 6, height: 6, borderRadius: 3, background: 'var(--amber)', marginTop: 7 }} />
                  <span>
                    <strong>局域网</strong>：在房主电脑运行 <code>npm run lan</code>，同一 Wi-Fi 下的设备打开本机地址即可加入。
                  </span>
                </div>
                <div className="hint-line">
                  <span className="dot" style={{ width: 6, height: 6, borderRadius: 3, background: 'var(--blue)', marginTop: 7 }} />
                  <span>
                    <strong>在线</strong>：房间与排行榜由 Cloudflare Worker 承载（{ONLINE_BASE.replace('https://', '')}）。
                  </span>
                </div>
                <button className="btn ghost small" onClick={leave}>
                  离开房间
                </button>
              </div>
            </aside>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="screen">
      <header className="topbar">
        <div className="left">
          <button className="icon-btn" onClick={onBack} title="返回">
            ←
          </button>
          <div className="brand">
            <span className="brand-mark">旗</span>
            <div>
              <b>联机房间</b>
              <small>MULTIPLAYER</small>
            </div>
          </div>
        </div>
        <div className="room-tabs">
          <button className={mode === 'lan' ? 'on' : ''} onClick={() => setMode('lan')}>
            局域网
          </button>
          <button className={mode === 'online' ? 'on' : ''} onClick={() => setMode('online')}>
            在线
          </button>
        </div>
      </header>

      <div className="page">
        <span className="eyebrow">ROOM BROWSER</span>
        <h1 className="page-title">
          和朋友跑<em>同一圈</em>
        </h1>
        <p className="page-sub">
          {mode === 'lan'
            ? `局域网服务地址 ${LAN_HTTP}（开发代理到 127.0.0.1:8787）。房主先运行 npm run lan，其他设备用同一网络加入。`
            : `在线房间由 ${ONLINE_BASE.replace('https://', '')} 提供，支持跨网络加入与全球排行榜。`}
        </p>

        <div className="room-layout">
          <div>
            <section className="card room-panel">
              <div className="head">
                <h3>可用房间</h3>
                <button className="btn ghost small" onClick={() => void load(mode)} disabled={loading}>
                  {loading ? '刷新中…' : '刷新'}
                </button>
              </div>
              {error && <p className="err" style={{ marginBottom: 12 }}>{error}</p>}
              {rooms.length === 0 ? (
                <div className="empty">
                  {loading ? '正在读取房间列表…' : '暂时没有空房间，创建一间开始比赛。'}
                </div>
              ) : (
                <div className="room-list">
                  {rooms.map((r) => (
                    <div className="room-row" key={r.id}>
                      <div className="info">
                        <b>{r.name}</b>
                        <small>
                          {getMap(r.mapId).name} · {r.laps} 圈 · 房主 {r.host}
                        </small>
                      </div>
                      <span className="count">
                        {r.players}/{r.max}
                      </span>
                      <button className="btn small primary" onClick={() => begin(r)}>
                        加入
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="card room-panel">
              <div className="head">
                <h3>创建房间</h3>
                <span className="pill">{mode === 'lan' ? '局域网' : '在线'}</span>
              </div>
              <div className="field">
                <label>房间名称</label>
                <input
                  className="text-input"
                  value={roomName}
                  maxLength={24}
                  onChange={(e) => setRoomName(e.target.value)}
                />
              </div>
              <div className="meta-row" style={{ marginTop: 16 }}>
                <span>地图 <b>{getMap(settings.mapId).name}</b></span>
                <span>圈数 <b>{settings.laps ?? getMap(settings.mapId).laps}</b></span>
                <span>上限 <b>8 人</b></span>
              </div>
              <button
                className="btn primary"
                style={{ width: '100%', marginTop: 18 }}
                onClick={() => void create()}
                disabled={creating}
              >
                {creating ? '创建中…' : '创建并进入'}
              </button>
            </section>
          </div>

          <aside className="card room-panel">
            <div className="head">
              <h3>联机须知</h3>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="hint-line">
                <span className="dot" style={{ width: 6, height: 6, borderRadius: 3, background: 'var(--mint)', marginTop: 7 }} />
                <span>
                  <strong>局域网</strong>：先在本机项目目录运行 <code>npm run lan</code>，服务监听 8787 端口。
                </span>
              </div>
              <div className="hint-line">
                <span className="dot" style={{ width: 6, height: 6, borderRadius: 3, background: 'var(--amber)', marginTop: 7 }} />
                <span>
                  <strong>在线</strong>：Worker 部署后即可跨网络建房；排行榜数据保存在 Durable Object。
                </span>
              </div>
              <div className="hint-line">
                <span className="dot" style={{ width: 6, height: 6, borderRadius: 3, background: 'var(--blue)', marginTop: 7 }} />
                <span>
                  <strong>混赛规则</strong>：真人玩家与 AI 车手同场，圈数和名次由本地物理统一计算。
                </span>
              </div>
              <div className="settings-note">
                目前版本按进度与圈数同步对手位置，不做逐帧车辆状态回放；起跑后各自以本地计时为准。
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
