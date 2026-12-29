import { useEffect, useRef } from 'react';
import { CARS, getCar } from '../data/cars';
import type { Settings } from '../App';
import { Showroom } from '../game/showroom';

interface Props {
  settings: Settings;
  onBack: () => void;
  onSelect: (id: string) => void;
}

const bodyLabel: Record<string, string> = {
  coupe: '前中置后驱 · 双门跑车',
  rally: '四驱拉力 · 短轴距',
  hyper: '双电机四驱 · 纯电超跑',
};

export default function Garage({ settings, onBack, onSelect }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const roomRef = useRef<Showroom | null>(null);
  const car = getCar(settings.carId);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const room = new Showroom(canvas, getCar(settings.carId));
    roomRef.current = room;
    const onResize = () => room.resize();
    window.addEventListener('resize', onResize);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    ro?.observe(canvas);
    return () => {
      window.removeEventListener('resize', onResize);
      ro?.disconnect();
      room.dispose();
      roomRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    roomRef.current?.setCar(car);
  }, [car]);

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
              <b>车库</b>
              <small>GARAGE</small>
            </div>
          </div>
        </div>
        <span className="pill">{CARS.length} 台座驾 · 拖动查看</span>
      </header>

      <div className="page">
        <div className="garage-layout">
          <section className="stage">
            <canvas ref={canvasRef} />
            <div className="stage-head">
              <small>{car.en}</small>
              <h2>{car.name}</h2>
            </div>
            <span className="drag-hint">按住拖动旋转 · 自动展示</span>
            <span className="price-tag">{car.klass} · {car.weight} kg</span>
          </section>

          <aside className="garage-side">
            {CARS.map((c) => (
              <button
                key={c.id}
                className={`car-option ${c.id === car.id ? 'active' : ''}`}
                onClick={() => onSelect(c.id)}
              >
                <div className="top">
                  <b>{c.name}</b>
                  <span>{c.topSpeed} km/h</span>
                </div>
                <small>{c.en}</small>
                <div className="spec">
                  <span>{c.klass}</span>
                  <span>加速 {c.accel.toFixed(1)}</span>
                  <span>操控 {c.handling.toFixed(1)}</span>
                </div>
              </button>
            ))}

            <div className="garage-stats">
              <div className="stat-row">
                <span>极速</span>
                <div className="bar">
                  <i style={{ width: `${(car.topSpeed / 350) * 100}%` }} />
                </div>
                <b>{car.topSpeed}</b>
              </div>
              <div className="stat-row">
                <span>加速</span>
                <div className="bar">
                  <i style={{ width: `${car.accel * 10}%` }} />
                </div>
                <b>{car.accel.toFixed(1)}</b>
              </div>
              <div className="stat-row">
                <span>操控</span>
                <div className="bar">
                  <i style={{ width: `${car.handling * 10}%` }} />
                </div>
                <b>{car.handling.toFixed(1)}</b>
              </div>
              <div className="stat-row">
                <span>动力</span>
                <div className="bar">
                  <i style={{ width: `${car.power * 10}%` }} />
                </div>
                <b>{car.power.toFixed(1)}</b>
              </div>
              <p className="desc">{car.desc}</p>
              <p className="desc" style={{ marginTop: 8, color: 'var(--faint)' }}>
                {bodyLabel[car.body]} · 整备质量 {car.weight} kg
              </p>
            </div>

            <div className="garage-actions">
              <button className="btn ghost" onClick={onBack}>
                返回
              </button>
              <button className="btn primary" onClick={onBack}>
                就选它
              </button>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
