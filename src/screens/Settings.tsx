import type { CarSpec } from '../data/cars';
import type { MapDef } from '../data/maps';
import type { Settings as AppSettings } from '../App';
import { TIME_PRESETS, timeLabel } from '../ui/format';

interface Props {
  settings: AppSettings;
  cars: CarSpec[];
  maps: MapDef[];
  onBack: () => void;
  onChange: (patch: Partial<AppSettings>) => void;
  onResetBests: () => void;
}

const qualityOptions: { id: AppSettings['quality']; label: string; note: string }[] = [
  { id: 'high', label: '极致', note: '2K 渲染 · 阴影 · 泛光' },
  { id: 'balanced', label: '均衡', note: '1.5K · 阴影' },
  { id: 'perf', label: '流畅', note: '无阴影 · 高帧率' },
];

export default function Settings({ settings, cars, maps, onBack, onChange, onResetBests }: Props) {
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
              <b>设置</b>
              <small>SETTINGS</small>
            </div>
          </div>
        </div>
        <span className="pill">自动保存到本机</span>
      </header>

      <div className="page">
        <span className="eyebrow">PREFERENCES</span>
        <h1 className="page-title">
          调到<em>顺手</em>为止
        </h1>
        <p className="page-sub">驾驶、画面、音频与比赛规则都在这里。所有改动即时写入 localStorage，下次打开自动恢复。</p>

        <div className="settings-grid">
          <section className="card settings-card">
            <h3>车手</h3>
            <div className="field">
              <label>昵称</label>
              <input
                className="text-input"
                maxLength={16}
                value={settings.name}
                onChange={(e) => onChange({ name: e.target.value })}
                placeholder="输入车手昵称"
              />
            </div>
            <div className="field">
              <label>座驾</label>
              <select className="text-input" value={settings.carId} onChange={(e) => onChange({ carId: e.target.value })}>
                {cars.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {c.klass}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>默认赛道</label>
              <select
                className="text-input"
                value={settings.mapId}
                onChange={(e) => {
                  const map = maps.find((m) => m.id === e.target.value);
                  onChange({ mapId: e.target.value, timeOfDay: map ? map.timeOfDay : settings.timeOfDay, laps: map?.laps });
                }}
              >
                {maps.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          </section>

          <section className="card settings-card">
            <h3>画面</h3>
            <div className="field">
              <label>画质预设</label>
              <div className="segmented">
                {qualityOptions.map((q) => (
                  <button key={q.id} className={settings.quality === q.id ? 'on' : ''} onClick={() => onChange({ quality: q.id })}>
                    {q.label}
                  </button>
                ))}
              </div>
              <span style={{ fontSize: 10, color: 'var(--faint)' }}>
                {qualityOptions.find((q) => q.id === settings.quality)?.note}
              </span>
            </div>
            <div className="field">
              <label>发车时间</label>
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
              <span style={{ fontSize: 11, color: 'var(--muted)' }}>{timeLabel(settings.timeOfDay)} · 光照、天空与路灯实时联动</span>
            </div>
          </section>

          <section className="card settings-card">
            <h3>音频</h3>
            <div className="setting-row">
              <div className="lbl">
                静音
                <small>引擎、胎噪与风噪全部关闭</small>
              </div>
              <button
                className={`switch ${settings.muted ? 'on' : ''}`}
                onClick={() => onChange({ muted: !settings.muted })}
                aria-label="静音"
              >
                <i />
              </button>
            </div>
            <div className="field">
              <label>主音量</label>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={settings.volume}
                onChange={(e) => onChange({ volume: Number(e.target.value) })}
                disabled={settings.muted}
              />
              <span style={{ fontSize: 11, color: 'var(--muted)' }}>{Math.round(settings.volume * 100)}%</span>
            </div>
            <div className="settings-note">
              引擎声由 WebAudio 实时合成，随转速、油门、速度、侧滑与氮气变化；不依赖外部音频文件。
            </div>
          </section>

          <section className="card settings-card">
            <h3>比赛</h3>
            <div className="field">
              <label>AI 对手数量</label>
              <input
                type="range"
                min={0}
                max={7}
                step={1}
                value={settings.opponents}
                onChange={(e) => onChange({ opponents: Number(e.target.value) })}
              />
              <span style={{ fontSize: 11, color: 'var(--muted)' }}>{settings.opponents} 台 AI 车手</span>
            </div>
            <div className="field">
              <label>难度</label>
              <div className="segmented mint">
                {(['轻松', '标准', '硬核'] as const).map((label, i) => (
                  <button
                    key={label}
                    className={settings.difficulty === i ? 'on' : ''}
                    onClick={() => onChange({ difficulty: i as 0 | 1 | 2 })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="field">
              <label>比赛圈数</label>
              <div className="segmented">
                {[1, 2, 3, 5].map((n) => (
                  <button key={n} className={(settings.laps ?? 3) === n ? 'on' : ''} onClick={() => onChange({ laps: n })}>
                    {n} 圈
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="card settings-card">
            <h3>操作</h3>
            <div className="keymap" style={{ marginTop: 4, paddingTop: 0, borderTop: 0 }}>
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
                <span>手刹</span>
                <kbd>Space</kbd>
              </div>
              <div>
                <span>氮气</span>
                <kbd>Shift</kbd>
              </div>
              <div>
                <span>视角</span>
                <kbd>C</kbd>
              </div>
              <div>
                <span>复位</span>
                <kbd>R</kbd>
              </div>
              <div>
                <span>静音</span>
                <kbd>M</kbd>
              </div>
              <div>
                <span>暂停</span>
                <kbd>Esc</kbd>
              </div>
            </div>
            <div className="settings-note">
              支持手柄：左摇杆转向，RT/LT 油门与刹车，A 手刹，B 氮气。方向键同样可以驾驶。
            </div>
          </section>

          <section className="card settings-card">
            <h3>数据</h3>
            <div className="setting-row">
              <div className="lbl">
                清除本地成绩
                <small>删除本机保存的最佳圈与排行榜记录</small>
              </div>
              <button
                className="btn small ghost"
                onClick={() => {
                  if (window.confirm('确定清除本机所有成绩记录？此操作不可撤销。')) onResetBests();
                }}
              >
                清除
              </button>
            </div>
            <div className="settings-note">
              版本 2.0 · 旗山环线数据来自 OpenStreetMap 与 Esri World Imagery，建筑轮廓来自校园测绘 SHP。比赛成绩仅用于游戏内排行。
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
