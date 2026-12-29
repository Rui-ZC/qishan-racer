import rawTrack from './track.json';
import satellite from './satellite.json';
import roadProfile from './campus-road-profile.json';
import { asset } from '../ui/assets';

export type MapTheme = 'campus' | 'night' | 'reverse';

export interface MapDef {
  id: string;
  name: string;
  en: string;
  subtitle: string;
  desc: string;
  theme: MapTheme;
  width: number;
  laps: number;
  timeOfDay: number;
  difficulty: 1 | 2 | 3;
  accent: string;
  thumb: string;
  track: [number, number][];
  roadWidths?: number[];
  length: number;
}

const campusData = rawTrack as unknown as {
  pts: [number, number][];
  length: number;
  width: number;
  start: [number, number];
};
const campusTrack = campusData.pts;
const reverseTrack = [...campusTrack].reverse();
const reverseWidth = [...roadProfile.widths].reverse();

export function roadWidthLabel(map: MapDef) {
  if (!map.roadWidths) return `${map.width} m`;
  return `${roadProfile.range[0]}–${roadProfile.range[1]} m`;
}

export const MAPS: MapDef[] = [
  {
    id: 'fjnu',
    name: '旗山 · 协和校内环线',
    en: 'QISHAN CAMPUS LOOP',
    subtitle: '协和出发 · 星槎桥 · 溪源路 · 仓山大道',
    desc:
      '从协和体育场北侧发车，沿协和沿江路北上，经星槎桥跨过溪源江进入旗山校区；沿溪源路贴水而行，转明德路穿过西区与北区，再顺仓山大道纵贯图书馆、行政楼与南区，最后经学府桥回到协和。3.6 公里全校内环线，真实道路中心线、实测建筑与水系。',
    theme: 'campus',
    width: campusData.width,
    laps: 3,
    timeOfDay: 16.1,
    difficulty: 2,
    accent: '#ffcf5c',
    thumb: asset('art/campus-thumb.jpg'),
    track: campusTrack,
    roadWidths: roadProfile.widths,
    length: campusData.length,
  },
  {
    id: 'fjnu-night',
    name: '旗山 · 夜间环线',
    en: 'QISHAN AFTER DARK',
    subtitle: '同一圈 · 路灯全开 · 夜色赛道',
    desc:
      '入夜后的同一圈校内环线。教学楼与宿舍的窗灯、溪源江边的路灯和车灯在湿冷空气里铺开，刹车点更难判断，星槎桥与学府桥的桥面反光会把走线照得很清楚。适合练习夜间节奏与稳定圈速。',
    theme: 'night',
    width: campusData.width,
    laps: 3,
    timeOfDay: 21.6,
    difficulty: 2,
    accent: '#5ad7ff',
    thumb: asset('art/campus-night.jpg'),
    track: campusTrack,
    roadWidths: roadProfile.widths,
    length: campusData.length,
  },
  {
    id: 'fjnu-rev',
    name: '旗山 · 反向环线',
    en: 'QISHAN REVERSE',
    subtitle: '逆时针 · 学府桥先过 · 反向发车',
    desc:
      '把 3.6 公里校内环线整个调转方向：从协和沿江路南下，经学府桥进入旗山，再沿仓山大道北上、穿明德路、贴溪源路西行，最后由星槎桥回到协和。刹车点、弯心与超车区全部重排。',
    theme: 'reverse',
    width: campusData.width,
    laps: 3,
    timeOfDay: 8.4,
    difficulty: 3,
    accent: '#a8e063',
    thumb: asset('art/campus-reverse.jpg'),
    track: reverseTrack,
    roadWidths: reverseWidth,
    length: campusData.length,
  },
];

export const getMap = (id: string) => MAPS.find((m) => m.id === id) ?? MAPS[0];

export const SATELLITE = satellite as {
  west: number;
  east: number;
  south: number;
  north: number;
  pxW: number;
  pxH: number;
  metersPerPixel: number;
};

export const GROUND_W = SATELLITE.pxW * SATELLITE.metersPerPixel;
export const GROUND_H = SATELLITE.pxH * SATELLITE.metersPerPixel;
