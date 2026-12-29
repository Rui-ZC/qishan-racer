export function clock(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return '--:--.---';
  const total = Math.max(0, Math.round(seconds * 1000));
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const ms = total % 1000;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

export function shortClock(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '--:--';
  const total = Math.round(seconds * 1000);
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const ms = Math.floor((total % 1000) / 100);
  return `${m}:${String(s).padStart(2, '0')}.${ms}`;
}

export function difficultyDots(level: 1 | 2 | 3) {
  return '●'.repeat(level) + '○'.repeat(3 - level);
}

export const TIME_PRESETS: { label: string; hour: number }[] = [
  { label: '上午', hour: 9.5 },
  { label: '正午', hour: 12.6 },
  { label: '黄昏', hour: 17.6 },
  { label: '夜晚', hour: 21.5 },
];

export function timeLabel(hour: number) {
  const minutes = Math.round(hour * 60) % 1440;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const phase = hour < 6 ? '凌晨' : hour < 11 ? '上午' : hour < 14 ? '正午' : hour < 18 ? '下午' : hour < 21 ? '黄昏' : '夜晚';
  return `${phase} ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
