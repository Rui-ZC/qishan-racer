import { useCallback, useEffect, useState } from 'react';
import { CARS, getCar } from '../data/cars';
import { MAPS, getMap } from '../data/maps';
import type { Settings } from '../App';
import { fetchScores, formatTime } from '../net/scores';
import type { ScoreEntry } from '../net/types';

interface Props {
  settings: Settings;
  onBack: () => void;
  onChange: (patch: Partial<Settings>) => void;
}

export default function Ranking({ settings, onBack, onChange }: Props) {
  const [mapId, setMapId] = useState(settings.mapId);
  const [carId, setCarId] = useState(settings.carId);
  const [rows, setRows] = useState<ScoreEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [offline, setOffline] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const list = await fetchScores(mapId, carId);
    setRows(list);
    setOffline(!list.some((r) => r.source === 'online'));
    setLoading(false);
  }, [mapId, carId]);

  useEffect(() => {
    void load();
  }, [load]);

  const best = rows[0];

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
              <b>排行榜</b>
              <small>LEADERBOARD</small>
            </div>
          </div>
        </div>
        <span className="pill">
          <span className="dot" style={{ background: offline ? 'var(--faint)' : 'var(--mint)' }} />
          {offline ? '本地榜单（在线不可达）' : '在线榜单'}
        </span>
      </header>

      <div className="page">
        <span className="eyebrow">TIME ATTACK</span>
        <h1 className="page-title">
          旗山最速<em>圈速</em>
        </h1>
        <p className="page-sub">
          成绩按地图与车型分别统计。在线成绩由 Cloudflare Worker 持久化，本地成绩保存在浏览器中；无网络时自动回退到本地榜单。
        </p>

        <div className="ranking-layout">
          <aside className="ranking-side">
            <div className="card">
              <div className="field">
                <label>赛道</label>
                <select
                  className="text-input"
                  value={mapId}
                  onChange={(e) => {
                    setMapId(e.target.value);
                    onChange({ mapId: e.target.value });
                  }}
                >
                  {MAPS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>车型</label>
                <select
                  className="text-input"
                  value={carId}
                  onChange={(e) => {
                    setCarId(e.target.value);
                    onChange({ carId: e.target.value });
                  }}
                >
                  {CARS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <button className="btn" style={{ width: '100%', marginTop: 20 }} onClick={() => void load()} disabled={loading}>
                {loading ? '刷新中…' : '刷新榜单'}
              </button>
            </div>

            <div className="card">
              <div className="field-label">赛道信息</div>
              <h3 style={{ fontSize: 18, marginTop: 10 }}>{getMap(mapId).name}</h3>
              <p className="page-sub" style={{ fontSize: 12, marginTop: 10 }}>
                {getMap(mapId).subtitle}
              </p>
              <div className="meta-row" style={{ marginTop: 16 }}>
                <span>长度 <b>{(getMap(mapId).length / 1000).toFixed(2)} km</b></span>
                <span>圈数 <b>{getMap(mapId).laps}</b></span>
              </div>
              <div className="settings-note">
                当前车型：{getCar(carId).name}。换车后圈速会重新统计，排名只比较同车型成绩。
              </div>
            </div>
          </aside>

          <section className="board">
            <div className="head">
              <div>
                <h3>{getMap(mapId).name} · {getCar(carId).name}</h3>
                <small>
                  {rows.length} 条成绩 {best ? `· 最快 ${formatTime(best.time)}` : ''}
                </small>
              </div>
              <span className="pill">{loading ? '同步中' : offline ? '本地' : '在线'}</span>
            </div>

            <div className="board-row head-row">
              <span>名次</span>
              <span>车手</span>
              <span style={{ textAlign: 'right' }}>总时间</span>
              <span style={{ textAlign: 'right' }}>最佳圈</span>
              <span style={{ textAlign: 'right' }}>来源</span>
            </div>

            {rows.length === 0 && (
              <div className="empty" style={{ margin: 24 }}>
                {loading ? '正在读取成绩…' : '还没有成绩。跑一场比赛，第一条记录就是你的。'}
              </div>
            )}

            {rows.map((r, i) => (
              <div key={`${r.date}-${i}`} className={`board-row ${i < 3 ? 'top' : ''}`}>
                <span className="rank">{String(i + 1).padStart(2, '0')}</span>
                <span className="driver">
                  {r.name}
                  <small>{r.laps} 圈 · {new Date(r.date).toLocaleDateString('zh-CN')}</small>
                </span>
                <span className="num">{formatTime(r.time)}</span>
                <span className="num dim">{formatTime(r.bestLap)}</span>
                <span className="src">{r.source === 'online' ? '在线' : '本地'}</span>
              </div>
            ))}
          </section>
        </div>
      </div>
    </div>
  );
}
