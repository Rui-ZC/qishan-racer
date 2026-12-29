import { useEffect, useRef, useState } from 'react';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { getMap } from '../data/maps';
import { RaceScene, type Quality } from '../game/scene';
import { Track } from '../game/track';
import { timeLabel } from '../ui/format';

const views: { label: string; campus: string; camera: [number, number, number]; target: [number, number, number]; photo?: string }[] = [
  { label: '又玄图书馆', campus: '旗山校区', camera: [214, 36, 166], target: [156, 12, 49],
    photo: 'https://office.fjnu.edu.cn/29/c3/c812a207299/page.htm' },
  { label: '协和行政楼', campus: '河西校区', camera: [-333, 33, 632], target: [-460, 9, 547],
    photo: 'https://cuc.fjnu.edu.cn/2026/1013/c304a45404/page.htm' },
  { label: '协和图书馆', campus: '河西校区', camera: [-414, 30, 836], target: [-479, 9, 764],
    photo: 'https://cuc.fjnu.edu.cn/2019/0328/c304a1248/page.htm' },
  { label: '协和教学区', campus: '河西校区', camera: [-621, 46, 703], target: [-650, 11, 704],
    photo: 'https://cuc.fjnu.edu.cn/290/list.htm' },
  { label: '星雨湖', campus: '旗山校区', camera: [308, 62, 486], target: [215, 8, 326],
    photo: 'https://office.fjnu.edu.cn/29/c7/c812a207303/page.htm' },
  { label: '星波湖', campus: '河西校区', camera: [-783, 51, 932], target: [-604, 8, 782],
    photo: 'https://cuc.fjnu.edu.cn/290/list.htm' },
  { label: '星槎桥', campus: '溪源江', camera: [-316, 12, 453], target: [-204, 4, 398] },
  { label: '学府桥', campus: '溪源江', camera: [-135, 32, 1026], target: [-29, 4, 955] },
];

interface Props {
  quality: Quality;
  timeOfDay: number;
  onBack: () => void;
}

export default function CampusView({ quality, timeOfDay, onBack }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const runtime = useRef<{ scene: RaceScene; controls: OrbitControls } | null>(null);
  const [selected, setSelected] = useState(0);
  const [time, setTime] = useState(timeOfDay);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    if (!canvas.current) return;
    const map = getMap('fjnu');
    let scene: RaceScene;
    try {
      scene = new RaceScene({
        canvas: canvas.current, map, track: new Track(map.track, map.width, undefined, map.roadWidths), timeOfDay, quality,
      });
    } catch {
      setProblem('当前浏览器无法启动 3D 校园。请确认已启用硬件加速。');
      return;
    }
    const controls = new OrbitControls(scene.camera, canvas.current);
    controls.enableDamping = true;
    controls.minDistance = 11;
    controls.maxDistance = 1600;
    controls.maxPolarAngle = Math.PI / 2 - 0.065;
    scene.camera.fov = 48;
    scene.camera.updateProjectionMatrix();
    runtime.current = { scene, controls };
    const resize = () => scene.resize();
    window.addEventListener('resize', resize);
    let frame = 0;
    let previous = performance.now();
    const render = (now: number) => {
      controls.update();
      scene.update(Math.min(0.06, (now - previous) / 1000), controls.target.x, controls.target.z);
      scene.render();
      previous = now;
      frame = requestAnimationFrame(render);
    };
    frame = requestAnimationFrame(render);
    return () => {
      runtime.current = null;
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      controls.dispose();
      scene.dispose();
    };
  }, [quality, timeOfDay]);

  useEffect(() => {
    const view = runtime.current;
    if (!view) return;
    view.scene.camera.position.set(...views[selected].camera);
    view.controls.target.set(...views[selected].target);
    view.controls.update();
  }, [selected]);

  useEffect(() => {
    runtime.current?.scene.setTime(time);
  }, [time]);

  return (
    <div className="campus-view">
      <canvas ref={canvas} aria-label="福建师范大学旗山与河西校区三维地图" />
      <header className="campus-view-header">
        <button className="btn small" onClick={onBack}>← 返回</button>
        <div>
          <small>{views[selected].campus}</small>
          <h1>{views[selected].label}</h1>
        </div>
      </header>
      {problem && <p className="campus-view-error" role="alert">{problem}</p>}
      <section className="campus-view-controls" aria-label="校园导览设置">
        <nav aria-label="校园地标">
          {views.map((view, index) => (
            <button type="button" className={index === selected ? 'on' : ''} key={view.label}
              onClick={() => setSelected(index)} aria-pressed={index === selected}>
              {view.label}
            </button>
          ))}
        </nav>
        <label>
          <b>{timeLabel(time)}</b>
          <input type="range" min={0} max={23.95} step={0.05} value={time}
            aria-label="校园时间" onChange={(event) => setTime(Number(event.currentTarget.value))} />
        </label>
        <p className="campus-view-hint">
          <span>拖动旋转 · 滚轮缩放 · 右键平移</span>
          {views[selected].photo && <a href={views[selected].photo} target="_blank" rel="noreferrer">查看官方实景 ↗</a>}
        </p>
      </section>
    </div>
  );
}
