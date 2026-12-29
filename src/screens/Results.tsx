import { getCar } from '../data/cars';
import type { MapDef } from '../data/maps';
import type { ResultView, Settings } from '../App';
import { clock, difficultyDots } from '../ui/format';
import { formatTime } from '../net/scores';

interface Props {
  result: ResultView;
  settings: Settings;
  map: MapDef;
  onRestart: () => void;
  onMaps: () => void;
  onRanking: () => void;
  onHome: () => void;
}

const placeLabel = ['冠军', '亚军', '季军'];

export default function Results({ result, settings, map, onRestart, onMaps, onRanking, onHome }: Props) {
  const podium = result.position <= 3;
  const title = podium ? placeLabel[result.position - 1] : `第 ${result.position} 名`;

  return (
    <div className="screen">
      <header className="topbar">
        <div className="left">
          <div className="brand">
            <span className="brand-mark">旗</span>
            <div>
              <b>比赛结果</b>
              <small>RACE RESULT</small>
            </div>
          </div>
        </div>
        <div className="right">
          <span className="pill">
            {result.online ? <span className="dot" /> : null}
            {result.online ? '成绩已上传' : '成绩已保存到本地'}
          </span>
        </div>
      </header>

      <div className="page results">
        <div className="results-main">
          <section className="result-hero">
            <span className="eyebrow">{map.en}</span>
            <div className="place" style={{ marginTop: 14 }}>
              P{result.position}
              <small>/ {result.total}</small>
            </div>
            <h2>{title}</h2>
            <p className="sub">
              {map.name} · {result.laps} 圈 · {settings.name || '车手'} · {getCar(result.carId).name}
            </p>

            <div className="result-times">
              <div className="box">
                <span>总成绩</span>
                <b>{clock(result.time)}</b>
              </div>
              <div className="box">
                <span>最佳单圈</span>
                <b>{result.bestLap ? clock(result.bestLap) : '--:--.---'}</b>
              </div>
              <div className="box">
                <span>赛道长度</span>
                <b>{(map.length / 1000).toFixed(2)} km</b>
              </div>
              <div className="box">
                <span>难度</span>
                <b>
                  {['轻松', '标准', '硬核'][settings.difficulty]} {difficultyDots(map.difficulty)}
                </b>
              </div>
            </div>

            <div className="result-actions">
              <button className="btn primary" onClick={onRestart}>
                再来一局
              </button>
              <button className="btn" onClick={onMaps}>
                换条赛道
              </button>
              <button className="btn ghost" onClick={onRanking}>
                查看排行
              </button>
              <button className="btn ghost" onClick={onHome}>
                主菜单
              </button>
            </div>
          </section>

          <section className="result-table">
            <div className="head">
              <h3>最终排名</h3>
              <span>
                {result.online ? '在线榜单已同步' : '本地模式'} · 成绩记录 {formatTime(Math.round(result.time * 1000))}
              </span>
            </div>
            <div className="result-row head-row" style={{ color: 'var(--faint)', fontSize: 9, letterSpacing: '0.18em' }}>
              <span className="pos">名次</span>
              <span />
              <span className="name">车手</span>
              <span className="time">用时</span>
              <span className="lap">最佳圈</span>
            </div>
            {result.standings.map((s, i) => (
              <div key={s.id} className={`result-row ${s.isPlayer ? 'me' : ''}`}>
                <span className="pos">{i + 1}</span>
                <span className="swatch" style={{ background: s.color }} />
                <span className="name">
                  {s.isPlayer ? settings.name || '你' : s.name}
                  <small>{s.car}</small>
                </span>
                <span className="time">{s.finishTime ? clock(s.finishTime) : '--:--.---'}</span>
                <span className="lap">{s.bestLap ? clock(s.bestLap) : '--:--.---'}</span>
              </div>
            ))}
          </section>
        </div>
      </div>
    </div>
  );
}
