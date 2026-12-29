import type { CSSProperties } from 'react';
import type { CarSpec } from '../data/cars';
import { CARS } from '../data/cars';
import { roadWidthLabel, type MapDef } from '../data/maps';
import { asset } from '../ui/assets';
import type { Screen, Settings } from '../App';

interface Props {
  settings: Settings;
  car: CarSpec;
  map: MapDef;
  onNav: (s: Screen) => void;
  onQuickRace: () => void;
  onPickCar: (id: string) => void;
}

const qualityLabel: Record<Settings['quality'], string> = {
  high: '极致',
  balanced: '均衡',
  perf: '流畅',
};

function bestTime(mapId: string) {
  try {
    const v = Number(localStorage.getItem(`qishan.best.${mapId}`) || 0);
    if (!v) return '--:--';
    const m = Math.floor(v / 60);
    const s = (v % 60).toFixed(1);
    return `${m}:${s.padStart(4, '0')}`;
  } catch {
    return '--:--';
  }
}

export default function Home({ settings, car, map, onNav, onQuickRace, onPickCar }: Props) {
  return (
    <div className="screen home">
      <div className="home-bg" style={{ backgroundImage: `url(${asset('art/fjnu-qishan-reference.jpg')})` }} />

      <header className="home-top">
        <div className="brand">
          <span className="brand-mark">旗</span>
          <div>
            <b>旗山逐风</b>
            <small>QISHAN DRIFT</small>
          </div>
        </div>
        <div className="right" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <span className="pill">
            <span className="dot" />
            {map.name}
          </span>
          <button className="icon-btn" title="设置" onClick={() => onNav('settings')}>
            设置
          </button>
        </div>
      </header>

      <main className="home-main">
        <section className="home-copy">
          <span className="eyebrow">福建师范大学 · 旗山与河西</span>
          <h1>
            <em>旗山</em>逐风
          </h1>
          <p>{map.desc}</p>

          <div className="home-actions">
            <button className="btn primary" onClick={onQuickRace}>
              开始比赛
            </button>
            <button className="btn" onClick={() => onNav('room')}>
              联机房间
            </button>
            <button className="btn ghost" onClick={() => onNav('maps')}>
              选择地图
            </button>
          </div>

          <div className="home-stats">
            <div>
              <span>赛道长度</span>
              <b>{(map.length / 1000).toFixed(2)} km</b>
            </div>
            <div>
              <span>比赛圈数</span>
              <b>{map.laps} 圈</b>
            </div>
            <div>
              <span>路宽</span>
              <b>{roadWidthLabel(map)}</b>
            </div>
            <div>
              <span>个人最佳</span>
              <b>{bestTime(map.id)}</b>
            </div>
            <div>
              <span>画质</span>
              <b>{qualityLabel[settings.quality]}</b>
            </div>
          </div>

          <div className="campus-references">
            <b>校园实景</b>
            <div className="campus-reference-images">
              <figure>
              <img src={asset('art/fjnu-qishan-reference.jpg')} alt="福建师范大学旗山校区航拍" />
                <figcaption>旗山校区</figcaption>
              </figure>
              <figure>
              <img src={asset('art/fjnu-xiehe-reference.jpg')} alt="福建师范大学协和学院河西校区河岸建筑" />
                <figcaption>河西校区 · 协和学院</figcaption>
              </figure>
            </div>
          </div>
        </section>

        <aside className="home-car">
          <div className="home-car-head">
            <div>
              <small>{car.en}</small>
              <h3>{car.name}</h3>
            </div>
            <span className="pill amber">{car.klass}</span>
          </div>

          <button className="home-car-preview" aria-label={`在车库查看${car.name}`} onClick={() => onNav('garage')}>
            <img key={car.id} src={asset(`art/car-${car.id}.webp`)} alt={car.name} />
            <span>车库 <span aria-hidden="true">→</span></span>
          </button>

          <div className="car-specs">
            <div className="row">
              <span>最高时速</span>
              <div className="bar">
                <i style={{ width: `${(car.topSpeed / 350) * 100}%` }} />
              </div>
              <b>{car.topSpeed}</b>
            </div>
            <div className="row">
              <span>加速</span>
              <div className="bar">
                <i style={{ width: `${car.accel * 10}%` }} />
              </div>
              <b>{car.accel.toFixed(1)}</b>
            </div>
            <div className="row">
              <span>操控</span>
              <div className="bar">
                <i style={{ width: `${car.handling * 10}%` }} />
              </div>
              <b>{car.handling.toFixed(1)}</b>
            </div>
            <div className="row">
              <span>动力</span>
              <div className="bar">
                <i style={{ width: `${car.power * 10}%` }} />
              </div>
              <b>{car.power.toFixed(1)}</b>
            </div>
          </div>

          <p className="desc">{car.desc}</p>
        </aside>
      </main>

      <footer className="home-foot">
        <div className="car-strip">
          {CARS.map((c) => (
            <button
              key={c.id}
              className={`car-chip ${c.id === car.id ? 'active' : ''}`}
              onClick={() => onPickCar(c.id)}
              title={c.name}
            >
              <i style={{ '--chip': c.paint } as CSSProperties} />
              {c.name}
            </button>
          ))}
        </div>
        <nav className="quick-nav">
          <button onClick={() => onNav('garage')}>车库</button>
          <button onClick={() => onNav('campus')}>校园导览</button>
          <button onClick={() => onNav('maps')}>地图</button>
          <button onClick={() => onNav('room')}>联机</button>
          <button onClick={() => onNav('ranking')}>排行榜</button>
          <button onClick={() => onNav('settings')}>设置</button>
        </nav>
      </footer>
    </div>
  );
}
