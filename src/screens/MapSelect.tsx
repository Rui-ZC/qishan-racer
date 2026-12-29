import { useState } from 'react';
import { MAPS, getMap, roadWidthLabel } from '../data/maps';
import type { MapDef } from '../data/maps';
import type { Settings } from '../App';
import { TIME_PRESETS, difficultyDots, timeLabel } from '../ui/format';

interface Props {
  settings: Settings;
  onBack: () => void;
  onStart: () => void;
  onChange: (patch: Partial<Settings>) => void;
}

function facts(map: MapDef) {
  return `${(map.length / 1000).toFixed(2)} km · ${map.laps} 圈 · 难度 ${difficultyDots(map.difficulty)}`;
}

export default function MapSelect({ settings, onBack, onStart, onChange }: Props) {
  const [selected, setSelected] = useState(settings.mapId);
  const map = getMap(selected);

  const pick = (id: string) => {
    setSelected(id);
    const next = getMap(id);
    onChange({ mapId: id, timeOfDay: next.timeOfDay, laps: next.laps });
  };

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
              <b>选择地图</b>
              <small>RACE CIRCUITS</small>
            </div>
          </div>
        </div>
        <span className="pill">{MAPS.length} 条赛道</span>
      </header>

      <div className="page">
        <span className="eyebrow">CIRCUIT SELECT</span>
        <h1 className="page-title">
          从哪里<em>发车</em>
        </h1>
        <p className="page-sub">
          旗山环线基于真实道路中心线重建：从协和体育场北侧出发，经星槎桥跨过溪源江，穿过旗山校区西区、北区与南区，再由学府桥回到协和。
        </p>

        <div className="map-layout">
          <div className="map-list">
            {MAPS.map((m) => (
              <button
                key={m.id}
                className={`map-card ${m.id === selected ? 'active' : ''}`}
                onClick={() => pick(m.id)}
              >
                <img className="thumb" src={m.thumb} alt={m.name} />
                <div>
                  <small>{m.en}</small>
                  <h3>{m.name}</h3>
                  <div className="facts">
                    <span>{(m.length / 1000).toFixed(2)} km</span>
                    <span>{m.laps} 圈</span>
                    <span style={{ color: m.accent }}>{difficultyDots(m.difficulty)}</span>
                  </div>
                </div>
              </button>
            ))}
          </div>

          <section className="map-detail">
            <div className="map-hero" style={{ backgroundImage: `url(${map.thumb})` }}>
              <div className="cap">
                <span className="eyebrow">{map.en}</span>
                <h2>{map.name}</h2>
                <p>{map.subtitle}</p>
              </div>
            </div>

            <div className="map-body">
              <p className="desc">{map.desc}</p>

              <div className="meta-row">
                <span>
                  长度 <b>{(map.length / 1000).toFixed(2)} km</b>
                </span>
                <span>
                  路宽 <b>{roadWidthLabel(map)}</b>
                </span>
                <span>
                  圈数 <b>{map.laps}</b>
                </span>
                <span>
                  难度 <b>{difficultyDots(map.difficulty)}</b>
                </span>
              </div>

              <div className="map-controls">
                <div className="field">
                  <span className="field-label">比赛圈数</span>
                  <div className="segmented">
                    {[2, 3, 5].map((n) => (
                      <button
                        key={n}
                        className={(settings.laps ?? map.laps) === n ? 'on' : ''}
                        onClick={() => onChange({ laps: n })}
                      >
                        {n} 圈
                      </button>
                    ))}
                  </div>
                  <span style={{ fontSize: 10, color: 'var(--faint)' }}>
                    当前配置：{settings.laps ?? map.laps} 圈 · {timeLabel(settings.timeOfDay)}
                  </span>
                </div>

                <div className="field">
                  <span className="field-label">发车时间</span>
                  <div className="preset-row">
                    {TIME_PRESETS.map((p) => (
                      <button
                        key={p.label}
                        className={Math.abs(settings.timeOfDay - p.hour) < 0.35 ? 'on' : ''}
                        onClick={() => onChange({ timeOfDay: p.hour })}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={23}
                    step={0.1}
                    value={settings.timeOfDay}
                    onChange={(e) => onChange({ timeOfDay: Number(e.target.value) })}
                  />
                </div>
              </div>

              <div className="map-foot">
                <div className="meta-row">
                  <span>
                    当前座驾 <b>{settings.carId === 'gt' ? '逐风 GT' : settings.carId === 'rs' ? '溪源 RS' : '玑衡 EV'}</b>
                  </span>
                  <span>
                    对手 <b>{settings.opponents} 台</b>
                  </span>
                  <span>
                    难度 <b>{['轻松', '标准', '硬核'][settings.difficulty]}</b>
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 10 }}>
                  <button className="btn ghost" onClick={onBack}>
                    返回
                  </button>
                  <button className="btn primary" onClick={onStart}>
                    发车
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
