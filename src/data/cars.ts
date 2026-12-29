export interface CarSpec {
  id: string;
  name: string;
  en: string;
  klass: string;
  desc: string;
  topSpeed: number; // km/h
  accel: number; // 0-10 rating
  handling: number; // 0-10 rating
  weight: number; // kg
  power: number; // 0-10 rating
  paint: string;
  accent: string;
  rim: string;
  body: 'coupe' | 'rally' | 'hyper';
}

export const CARS: CarSpec[] = [
  {
    id: 'gt',
    name: '逐风 GT',
    en: 'ZHUFENG GT',
    klass: 'GT 跑车',
    desc: '长鼻短尾的前中置跑车，底盘沉稳，高速弯信心充足。旗山环线的默认座驾。',
    topSpeed: 308,
    accel: 8.4,
    handling: 8.8,
    weight: 1480,
    power: 8.2,
    paint: '#16c79a',
    accent: '#0d2f28',
    rim: '#c9d3d0',
    body: 'coupe',
  },
  {
    id: 'rs',
    name: '溪源 RS',
    en: 'XIYUAN RS',
    klass: 'WRC 拉力',
    desc: '短轴距四驱拉力车，转向极灵敏，出弯抓地强。适合湖岸窄弯与山道。',
    topSpeed: 282,
    accel: 8.1,
    handling: 9.5,
    weight: 1320,
    power: 7.8,
    paint: '#f2b134',
    accent: '#1a1a1a',
    rim: '#e8c56a',
    body: 'rally',
  },
  {
    id: 'ev',
    name: '玑衡 EV',
    en: 'JI HENG EV',
    klass: '纯电超跑',
    desc: '双电机四驱，瞬时扭矩。极速最高，但重心转移更快，收油要果断。',
    topSpeed: 336,
    accel: 9.5,
    handling: 8.1,
    weight: 1650,
    power: 9.6,
    paint: '#6f8cff',
    accent: '#10162e',
    rim: '#d7dcff',
    body: 'hyper',
  },
];

export const getCar = (id: string) => CARS.find((c) => c.id === id) ?? CARS[0];
