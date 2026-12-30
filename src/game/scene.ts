import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import campus from '../data/campus.json';
import campusMesh from '../data/campus-mesh.json';
import campusTrees from '../data/campus-trees.json';
import { GROUND_H, GROUND_W, SATELLITE } from '../data/maps';
import type { MapDef } from '../data/maps';
import type { CollisionHit } from './car';
import type { Track } from './track';
import { loadCampusBuildings, makeCampusTerrain } from './campusAssets';
import { loadModel } from './modelLoader';
import { campusLandmarks } from './landmarks';
import { makeStoneShore } from './shoreline';
import { makeLakeReflection } from './lakeReflection';

type Ring = [number, number][];
interface BuildingDef {
  n: string;
  h: number;
  f?: number;
  t?: string;
  pts: Ring[];
}
interface PolyDef {
  n?: string;
  a?: number;
  t?: string;
  h?: number;
  pts: Ring[];
}
interface CampusData {
  buildings: BuildingDef[];
  water: PolyDef[];
  sports: PolyDef[];
  grass: PolyDef[];
  roads: PolyDef[];
}

const CAMPUS = campus as unknown as CampusData;
const REAL_FOOTPRINTS = new Set(campusMesh);
const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function inside(x: number, z: number, ring: Ring) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], zi = ring[i][1];
    const xj = ring[j][0], zj = ring[j][1];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) hit = !hit;
  }
  return hit;
}

function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat = true) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d')!;
  draw(ctx);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  }
  return tex;
}

function windowTexture() {
  return canvasTexture(128, 128, (ctx) => {
    ctx.fillStyle = '#8d959b';
    ctx.fillRect(0, 0, 128, 128);
    const rnd = mulberry32(23);
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const lit = rnd();
        const g = 40 + rnd() * 50;
        ctx.fillStyle = lit > 0.72 ? '#f3d9a4' : `rgb(${g * 0.55},${g * 0.7},${g * 0.9})`;
        ctx.fillRect(x * 16 + 3, y * 16 + 3, 10, 9);
      }
    }
    ctx.strokeStyle = 'rgba(40,44,48,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 8; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 16, 0);
      ctx.lineTo(i * 16, 128);
      ctx.moveTo(0, i * 16);
      ctx.lineTo(128, i * 16);
      ctx.stroke();
    }
  });
}

function litTexture() {
  return canvasTexture(128, 128, (ctx) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 128, 128);
    const rnd = mulberry32(91);
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        if (rnd() > 0.55) {
          const a = 0.5 + rnd() * 0.5;
          ctx.fillStyle = `rgba(255,${196 + rnd() * 40},${120 + rnd() * 60},${a})`;
          ctx.fillRect(x * 16 + 3, y * 16 + 3, 10, 9);
        }
      }
    }
  });
}

function checkerTexture() {
  return canvasTexture(128, 32, (ctx) => {
    for (let x = 0; x < 16; x++) {
      for (let y = 0; y < 4; y++) {
        ctx.fillStyle = (x + y) % 2 ? '#101214' : '#f0f0ec';
        ctx.fillRect(x * 8, y * 8, 8, 8);
      }
    }
  });
}

function dashTexture() {
  return canvasTexture(16, 64, (ctx) => {
    ctx.clearRect(0, 0, 16, 64);
    ctx.fillStyle = '#e9e6da';
    ctx.fillRect(2, 8, 12, 30);
  });
}

function pavementTexture() {
  return canvasTexture(128, 128, (ctx) => {
    ctx.fillStyle = '#aaa699';
    ctx.fillRect(0, 0, 128, 128);
    const rnd = mulberry32(34);
    for (let y = 0; y < 128; y += 16) {
      for (let x = -32; x < 128; x += 32) {
        const tone = 142 + Math.round(rnd() * 37);
        ctx.fillStyle = `rgb(${tone + 8}, ${tone + 5}, ${tone})`;
        ctx.fillRect(x + (y % 32 ? 16 : 0), y, 31, 15);
      }
    }
  });
}

function bannerTexture(text: string) {
  return canvasTexture(1024, 128, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 1024, 0);
    g.addColorStop(0, '#101d2c');
    g.addColorStop(0.5, '#1d3448');
    g.addColorStop(1, '#101d2c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1024, 128);
    ctx.strokeStyle = '#ffcf5c';
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, 1004, 108);
    ctx.fillStyle = '#ffcf5c';
    ctx.font = 'bold 54px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 512, 66);
  }, false);
}

function shapeFromRing(ring: Ring) {
  const shape = new THREE.Shape();
  shape.moveTo(ring[0][0], -ring[0][1]);
  for (let i = 1; i < ring.length; i++) shape.lineTo(ring[i][0], -ring[i][1]);
  shape.closePath();
  return shape;
}

function ribbonGeometry(
  track: Track,
  halfWidth: (roadWidth: number) => number,
  offset: (roadWidth: number) => number,
  y: number,
  vScale: number,
) {
  const n = track.points.length;
  const pos = new Float32Array(n * 2 * 3);
  const uv = new Float32Array(n * 2 * 2);
  const idx: number[] = [];
  let s = 0;
  for (let i = 0; i < n; i++) {
    const p = track.points[i];
    const a = track.points[(i - 1 + n) % n];
    const b = track.points[(i + 1) % n];
    let tx = b.x - a.x;
    let tz = b.y - a.y;
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    const nx = tz;
    const nz = -tx;
    const roadWidth = track.widthAtIndex(i);
    const middle = offset(roadWidth);
    const edge = halfWidth(roadWidth);
    const cx = p.x + nx * middle;
    const cz = p.y + nz * middle;
    pos.set([cx + nx * edge, y, cz + nz * edge], i * 6);
    pos.set([cx - nx * edge, y, cz - nz * edge], i * 6 + 3);
    uv.set([0, s / vScale], i * 4);
    uv.set([1, s / vScale], i * 4 + 2);
    if (i > 0) {
      const k = (i - 1) * 2;
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
    s += Math.hypot(p.x - b.x, p.y - b.y);
  }
  const k = (n - 1) * 2;
  idx.push(k, k + 1, 0, k + 1, 1, 0);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export type Quality = 'high' | 'balanced' | 'perf';

export interface SceneInit {
  canvas: HTMLCanvasElement;
  map: MapDef;
  track: Track;
  timeOfDay: number;
  quality: Quality;
}

export class RaceScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly track: Track;
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private sky: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private ambient: THREE.AmbientLight;
  private lampMat!: THREE.MeshStandardMaterial;
  private wallMats: THREE.MeshStandardMaterial[] = [];
  private campusMaterials = new Set<THREE.MeshStandardMaterial>();
  private campusTextures = new Set<THREE.Texture>();
  private roofMat: THREE.MeshStandardMaterial;
  private surfaceRoot = new THREE.Group();
  private textures = new Set<THREE.Texture>();
  private updateTrees: ((x: number, z: number) => void) | undefined;
  private env: THREE.Texture;
  private groundMat: THREE.MeshBasicMaterial;
  private waterMat!: THREE.MeshStandardMaterial;
  private lakeReflector: ReturnType<typeof makeLakeReflection> | undefined;
  private blockers: { ring: Ring; minX: number; maxX: number; minZ: number; maxZ: number }[] = [];
  private grid = new Map<number, number[]>();
  private cell = 28;
  private skyTime = 0;
  private night = 0;
  private nightTarget = 0;
  private quality: Quality;
  private disposed = false;
  private waterTex!: THREE.Texture;

  constructor(init: SceneInit) {
    const { canvas, map, track, timeOfDay, quality } = init;
    this.track = track;
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== 'perf', powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality === 'high' ? 2 : quality === 'balanced' ? 1.5 : 1));
    this.renderer.shadowMap.enabled = quality !== 'perf';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.camera = new THREE.PerspectiveCamera(62, 1, 0.64, 18000);
    this.camera.position.set(0, 60, 0);

    const skyGeo = new THREE.SphereGeometry(14500, 40, 24);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uPhotograph: { value: null },
        uHasPhotograph: { value: 0 },
        uTop: { value: new THREE.Color('#3f6fa6') },
        uHorizon: { value: new THREE.Color('#cfdde4') },
        uBottom: { value: new THREE.Color('#7d8a7b') },
        uSun: { value: new THREE.Vector3(0, 1, 0) },
        uSunColor: { value: new THREE.Color('#fff2d8') },
        uGlow: { value: 1 },
        uNight: { value: 0 },
        uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTop, uHorizon, uBottom, uSunColor;
        uniform vec3 uSun;
        uniform float uGlow, uNight, uTime;
        uniform sampler2D uPhotograph;
        uniform float uHasPhotograph;
        varying vec3 vDir;
        float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164))) * 43758.5453); }
        void main() {
          vec3 d = normalize(vDir);
          float h = d.y;
          vec3 col;
          if (h > 0.0) {
            float t = pow(clamp(h, 0.0, 1.0), 0.42);
            col = mix(uHorizon, uTop, t);
          } else {
            col = mix(uHorizon, uBottom, pow(clamp(-h * 5.0, 0.0, 1.0), 0.6));
          }
          float sd = max(dot(d, normalize(uSun)), 0.0);
          if (h > 0.0 && uHasPhotograph > 0.5) {
            vec2 uv = vec2(atan(d.z, d.x) / 6.2831853 + 0.5, asin(h) / 3.14159265 + 0.5);
            vec3 sky = texture2D(uPhotograph, uv).rgb;
            col = mix(col, sky, smoothstep(0.0, 0.22, h) * (1.0 - uNight) * 0.91);
          }
          col += uSunColor * pow(sd, 900.0) * 16.0 * uGlow;
          col += uSunColor * pow(sd, 10.0) * 0.24 * uGlow;
          float x = d.x * 500.0, y = d.y * 500.0, z = d.z * 500.0;
          vec3 cellId = floor(vec3(x, y, z));
          float star = step(0.9975, hash(cellId)) * smoothstep(0.05, 0.35, h);
          col += vec3(0.9, 0.95, 1.0) * star * uNight * (0.55 + 0.45 * sin(uTime * 1.7 + hash(cellId) * 40.0));
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.sky = new THREE.Mesh(skyGeo, this.skyMat);
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);
    this.texture('sky.jpg', true, (texture) => {
      texture.wrapS = THREE.RepeatWrapping;
      this.skyMat.uniforms.uPhotograph.value = texture;
      this.skyMat.uniforms.uHasPhotograph.value = 1;
    });

    this.scene.fog = new THREE.FogExp2(0xd8d5c7, 0.00042);

    this.sun = new THREE.DirectionalLight(0xffe6c1, 1.92);
    this.sun.castShadow = true;
    const sc = this.sun.shadow.camera as THREE.OrthographicCamera;
    sc.left = -190;
    sc.right = 190;
    sc.top = 190;
    sc.bottom = -190;
    sc.near = 10;
    sc.far = 900;
    this.sun.shadow.mapSize.set(quality === 'high' ? 2048 : 1024, quality === 'high' ? 2048 : 1024);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.22;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    this.hemi = new THREE.HemisphereLight(0xd6e8f4, 0x6a7055, 0.72);
    this.scene.add(this.hemi);
    this.ambient = new THREE.AmbientLight(0xfff3dc, 0.16);
    this.scene.add(this.ambient);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.env;
    pmrem.dispose();

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const satTex = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}maps/campus/satellite.jpg`);
    satTex.colorSpace = THREE.SRGBColorSpace;
    satTex.anisotropy = maxAniso;
    this.textures.add(satTex);
    // Aerial imagery already carries baked lighting; render it unlit and drive
    // day/night through the material tint so ACES tone mapping does not flatten it.
    this.groundMat = new THREE.MeshBasicMaterial({ map: satTex, color: 0xffffff, toneMapped: false });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(GROUND_W, GROUND_H), this.groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.16;
    ground.receiveShadow = true;
    this.scene.add(ground);

    const outer = new THREE.Mesh(
      new THREE.PlaneGeometry(12000, 12000),
      new THREE.MeshStandardMaterial({ color: 0x8c9877, roughness: 1 }),
    );
    outer.rotation.x = -Math.PI / 2;
    outer.position.y = -25;
    this.scene.add(outer);

    void makeCampusTerrain().then((terrain) => {
      if (this.disposed) {
        terrain.geometry.dispose();
        terrain.material.dispose();
        return;
      }
      this.scene.add(terrain);
    }).catch((error: unknown) => console.warn(error));

    const winTex = windowTexture();
    const litTex = litTexture();
    winTex.anisotropy = 6;
    litTex.colorSpace = THREE.SRGBColorSpace;
    const wallColors = [0xe3c7b1, 0xd8b69d, 0xcfa88f, 0xe7d5c0];
    for (const c of wallColors) {
      const m = new THREE.MeshStandardMaterial({
        color: c,
        map: winTex,
        emissive: new THREE.Color(0xffd9a0),
        emissiveMap: litTex,
        emissiveIntensity: 0,
        roughness: 0.72,
        metalness: 0.08,
        envMapIntensity: 0.4,
      });
      // ExtrudeGeometry side UVs are in metres, so one 8x8 tile spans 26 m x 24 m
      // (~3.2 m bays, 3 m floors) instead of squeezing eight floors into 3.6 m.
      m.map!.repeat.set(1 / 26, 1 / 24);
      this.wallMats.push(m);
    }
    this.roofMat = new THREE.MeshStandardMaterial({ color: 0xa39a88, roughness: 0.9, metalness: 0.05 });
    this.buildBuildings();
    this.buildWater();
    this.buildLakeBanks();
    this.buildCampusGround();
    this.buildSports();
    this.loadSurveySurfaces();
    this.buildTrees();
    this.buildTrackMesh(map);
    this.buildBridges();
    this.buildLamps();
    this.buildStartGantry();
    this.setTime(timeOfDay);

    if (quality !== 'perf') {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(
        new THREE.Vector2(window.innerWidth, window.innerHeight),
        quality === 'high' ? 0.24 : 0.16,
        0.5,
        0.94,
      );
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
    }

    this.resize();
  }

  private texture(filename: string, color: boolean, ready?: (texture: THREE.Texture) => void) {
    const result = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}maps/campus/materials/${filename}`, (texture) => {
      if (this.disposed) texture.dispose();
      else ready?.(texture);
    });
    result.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    result.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.textures.add(result);
    return result;
  }

  private buildCampusGround() {
    const grassMap = this.texture('grass.jpg', true);
    grassMap.wrapS = grassMap.wrapT = THREE.RepeatWrapping;
    const grass = new THREE.MeshStandardMaterial({ color: 0x90b183, map: grassMap, roughness: 1 });
    const pathMap = pavementTexture();
    this.textures.add(pathMap);
    const paths = new THREE.MeshStandardMaterial({ color: 0x8e8a7f, map: pathMap, roughness: 1 });
    const surfaces: [PolyDef[], THREE.MeshStandardMaterial, number, number, THREE.Object3D][] = [
      [CAMPUS.grass, grass, -0.07, 4.8, this.scene],
      [CAMPUS.roads, paths, -0.035, 2.4, this.surfaceRoot],
    ];
    for (const [polygons, material, height, repeat, parent] of surfaces) {
      const tiles = new Map<string, THREE.BufferGeometry[]>();
      for (const poly of polygons) {
        for (const ring of poly.pts) {
          if (ring.length < 3) continue;
          const geometry = new THREE.ShapeGeometry(shapeFromRing(ring));
          geometry.rotateX(-Math.PI / 2);
          geometry.translate(0, height, 0);
          const vertices = geometry.attributes.position;
          const uv = geometry.attributes.uv;
          for (let i = 0; i < vertices.count; i++) uv.setXY(i, vertices.getX(i) / repeat, vertices.getZ(i) / repeat);
          const tile = `${Math.floor(ring[0][0] / 250)}:${Math.floor(ring[0][1] / 250)}`;
          const list = tiles.get(tile) ?? [];
          list.push(geometry);
          tiles.set(tile, list);
        }
      }
      for (const geometries of tiles.values()) {
        const mesh = new THREE.Mesh(mergeGeometries(geometries), material);
        mesh.receiveShadow = true;
        parent.add(mesh);
        for (const geometry of geometries) geometry.dispose();
      }
    }
  }

  private loadSurveySurfaces() {
    this.scene.add(this.surfaceRoot);
    const road = this.texture('asphalt.jpg', true);
    const paving = pavementTexture();
    this.textures.add(paving);
    for (const map of [road, paving]) map.wrapS = map.wrapT = THREE.RepeatWrapping;
    void new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}maps/campus/surfaces.glb`).then(({ scene }) => {
      if (this.disposed) {
        scene.traverse((object) => {
          if (!(object instanceof THREE.Mesh)) return;
          object.geometry.dispose();
          const material = object.material as THREE.MeshStandardMaterial;
          material.map?.dispose();
          material.dispose();
        });
        return;
      }
      scene.name = '原始 3WS 校园道路、广场、水域与运动场';
      const lakes: THREE.Mesh[] = [];
      scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.receiveShadow = true;
        const material = object.material;
        if (!(material instanceof THREE.MeshStandardMaterial)) return;
        if (material.name === 'water') {
          object.material = this.waterMat;
          material.dispose();
          lakes.push(object);
        } else if (material.name === 'road' || material.name === 'avenue') {
          material.map = road;
          material.color.set(material.name === 'road' ? 0xb9b8b2 : 0xa6a7a3);
        } else if (material.name === 'path' || material.name === 'hexi-paving') {
          material.map = paving;
          material.color.set(material.name === 'hexi-paving' ? 0x9a6d58 : 0x9d9383);
        } else if (material.map) {
          this.textures.add(material.map);
        }
      });
      if (this.quality === 'high' && lakes.length) {
        this.lakeReflector = makeLakeReflection(lakes);
        for (const lake of lakes) lake.visible = false;
        this.scene.add(this.lakeReflector);
      }
      this.surfaceRoot.visible = false;
      this.scene.add(scene);
    }).catch((error: unknown) => console.warn('无法加载原始 3WS 场地模型', error));
  }

  private buildBuildings() {
    const rnd = mulberry32(17);
    const trackPts = this.track.points;
    const facadeTrim = new THREE.MeshStandardMaterial({ color: 0xe7ded0, roughness: 0.72, metalness: 0.04 });
    const facadeGlass = new THREE.MeshPhysicalMaterial({
      color: 0x4f7481,
      roughness: 0.24,
      metalness: 0.24,
      clearcoat: 0.48,
      clearcoatRoughness: 0.18,
    });
    const facadeAccent = new THREE.MeshStandardMaterial({ color: 0xb6654c, roughness: 0.76 });
    const rooftopMat = new THREE.MeshStandardMaterial({ color: 0x6d716c, roughness: 0.82, metalness: 0.12 });
    const planterMat = new THREE.MeshStandardMaterial({ color: 0x776b5e, roughness: 0.92 });
    const planterGreen = new THREE.MeshStandardMaterial({ color: 0x587a4a, roughness: 0.95 });
    const addBox = (group: THREE.Group, material: THREE.Material, size: [number, number, number], at: [number, number, number]) => {
      const box = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
      box.position.set(...at);
      box.castShadow = true;
      box.receiveShadow = true;
      group.add(box);
      return box;
    };
    const addArchitecturalDetails = (ring: Ring, height: number, index: number) => {
      const minX = Math.min(...ring.map(([x]) => x));
      const maxX = Math.max(...ring.map(([x]) => x));
      const minZ = Math.min(...ring.map(([, z]) => z));
      const maxZ = Math.max(...ring.map(([, z]) => z));
      const width = clamp(maxX - minX, 7, 120);
      const depth = clamp(maxZ - minZ, 7, 120);
      const centerX = (minX + maxX) / 2;
      const centerZ = (minZ + maxZ) / 2;
      const group = new THREE.Group();
      group.name = `建筑细节 · ${index + 1}`;
      group.position.set(centerX, 0, centerZ);
      const axis = ring.reduce((best, point, i) => {
        const next = ring[(i + 1) % ring.length];
        const length = Math.hypot(next[0] - point[0], next[1] - point[1]);
        return length > best.length ? { length, angle: Math.atan2(next[0] - point[0], next[1] - point[1]) } : best;
      }, { length: 0, angle: 0 });
      group.rotation.y = axis.angle;
      const floors = clamp(Math.round(height / 3), 2, 12);
      const floorHeight = height / floors;
      const facadeWidth = Math.max(5.5, width * 0.72);
      const facadeDepth = Math.max(5.5, depth * 0.72);
      addBox(group, facadeTrim, [width + 1.15, 0.34, depth + 1.15], [0, 0.18, 0]);
      addBox(group, facadeTrim, [width + 0.8, 0.26, depth + 0.8], [0, height + 0.14, 0]);
      addBox(group, rooftopMat, [Math.max(3.2, width * 0.2), 0.85, Math.max(2.6, depth * 0.18)], [width * 0.22, height + 0.62, -depth * 0.12]);
      addBox(group, rooftopMat, [Math.max(2.2, width * 0.12), 0.58, Math.max(2.0, depth * 0.12)], [-width * 0.22, height + 0.48, depth * 0.13]);
      for (let floor = 1; floor < floors; floor++) {
        const y = floor * floorHeight;
        addBox(group, facadeTrim, [facadeWidth, 0.075, 0.18], [0, y, facadeDepth / 2]);
        addBox(group, facadeTrim, [facadeWidth, 0.075, 0.18], [0, y, -facadeDepth / 2]);
      }
      const windowRows = Math.min(7, Math.max(3, Math.round(facadeWidth / 8)));
      const windowWidth = Math.max(0.7, facadeWidth / (windowRows * 1.65));
      for (let floor = 0; floor < floors; floor++) {
        const y = floor * floorHeight + floorHeight * 0.53;
        if (y < 1.1 || y > height - 0.8) continue;
        for (let bay = 0; bay < windowRows; bay++) {
          const x = (bay - (windowRows - 1) / 2) * (facadeWidth / windowRows);
          addBox(group, facadeGlass, [windowWidth, Math.min(1.35, floorHeight * 0.48), 0.08], [x, y, facadeDepth / 2 + 0.06]);
          addBox(group, facadeGlass, [windowWidth, Math.min(1.35, floorHeight * 0.48), 0.08], [x, y, -facadeDepth / 2 - 0.06]);
        }
      }
      addBox(group, facadeAccent, [Math.min(7.5, facadeWidth * 0.22), Math.min(height * 0.62, 12), 0.12], [0, Math.min(height * 0.36, 6), facadeDepth / 2 + 0.08]);
      if (width > 14 && depth > 12) {
        for (const side of [-1, 1]) {
          const planterX = side * Math.min(width * 0.34, 28);
          addBox(group, planterMat, [2.4, 0.58, 1.25], [planterX, 0.3, depth * 0.5 + 2.2]);
          addBox(group, planterGreen, [1.65, 0.42, 0.82], [planterX, 0.78, depth * 0.5 + 2.2]);
        }
      }
      group.updateMatrixWorld(true);
      const inverse = group.matrixWorld.clone().invert();
      const batches = new Map<THREE.Material, THREE.BufferGeometry[]>();
      const originals: THREE.Mesh[] = [];
      group.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        const transform = inverse.clone().multiply(object.matrixWorld);
        const parts = batches.get(object.material) ?? [];
        parts.push(object.geometry.clone().applyMatrix4(transform));
        batches.set(object.material, parts);
        originals.push(object);
      });
      for (const mesh of originals) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
      }
      for (const [material, parts] of batches) {
        const geometry = mergeGeometries(parts);
        for (const part of parts) part.dispose();
        const mesh = new THREE.Mesh(geometry, material);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
      }
      this.scene.add(group);
    };
    const trackCrosses = (ring: Ring) => {
      for (let i = 0; i < trackPts.length; i += 4) {
        if (inside(trackPts[i].x, trackPts[i].y, ring)) return true;
      }
      return false;
    };
    const placeholders = new THREE.Group();
    this.scene.add(placeholders);
    for (const [index, b] of CAMPUS.buildings.entries()) {
      const ring = b.pts[0];
      if (!ring || ring.length < 3) continue;
      const h = Math.max(2.5, b.h || 8);
      const shape = shapeFromRing(ring);
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: h,
        bevelEnabled: true,
        bevelSegments: 2,
        bevelSize: Math.min(0.42, h * 0.025),
        bevelThickness: Math.min(0.32, h * 0.02),
        curveSegments: 2,
      });
      geo.rotateX(-Math.PI / 2);
      geo.computeVertexNormals();
      const variant = Math.floor(rnd() * this.wallMats.length);
      const mesh = new THREE.Mesh(geo, [this.roofMat, this.wallMats[variant]]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      (REAL_FOOTPRINTS.has(index) ? placeholders : this.scene).add(mesh);
      // keep the racing line clear: a footprint the track crosses is visual only
      if (trackCrosses(ring)) continue;
      if (!REAL_FOOTPRINTS.has(index) && h > 5) addArchitecturalDetails(ring, h, index);
      let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
      for (const [x, z] of ring) {
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minZ = Math.min(minZ, z);
        maxZ = Math.max(maxZ, z);
      }
      const item = { ring, minX, maxX, minZ, maxZ };
      const idx = this.blockers.length;
      this.blockers.push(item);
      for (let cx = Math.floor(minX / this.cell); cx <= Math.floor(maxX / this.cell); cx++) {
        for (let cz = Math.floor(minZ / this.cell); cz <= Math.floor(maxZ / this.cell); cz++) {
          const key = (cx + 512) * 2048 + (cz + 512);
          let arr = this.grid.get(key);
          if (!arr) this.grid.set(key, (arr = []));
          arr.push(idx);
        }
      }
    }
    void loadCampusBuildings().then(({ scene, materials, textures }) => {
      if (this.disposed) {
        for (const material of materials) material.dispose();
        for (const texture of textures) texture.dispose();
        scene.traverse((object) => {
          if (object instanceof THREE.Mesh) object.geometry.dispose();
        });
        return;
      }
      for (const placeholder of placeholders.children) {
        if (placeholder instanceof THREE.Mesh) placeholder.geometry.dispose();
      }
      placeholders.removeFromParent();
      this.campusMaterials = materials;
      this.campusTextures = textures;
      this.scene.add(scene);
      this.scene.add(campusLandmarks());
      this.applyNight(this.night);
    }).catch((error: unknown) => console.warn(error));
  }

  private buildWater() {
    this.waterTex = canvasTexture(128, 128, (ctx) => {
      const image = ctx.createImageData(128, 128);
      for (let y = 0; y < 128; y++) {
        for (let x = 0; x < 128; x++) {
          const a = x * TAU / 128;
          const b = y * TAU / 128;
          const v = 128 + 33 * Math.sin(a * 2 + b * 7 + Math.sin(b + a) * 2)
            + 22 * Math.sin(b * 9 - a + Math.cos(a * 2) * 1.3);
          const i = (y * 128 + x) * 4;
          image.data.set([v, v, v, 255], i);
        }
      }
      ctx.putImageData(image, 0, 0);
    });
    this.waterTex.colorSpace = THREE.NoColorSpace;
    this.waterTex.repeat.set(1 / 27, 1 / 21);
    this.textures.add(this.waterTex);
    this.waterMat = new THREE.MeshPhysicalMaterial({
      color: 0x527a69,
      roughness: 0.31,
      metalness: 0.12,
      bumpMap: this.waterTex,
      bumpScale: 0.13,
      clearcoat: 0.8,
      clearcoatRoughness: 0.22,
      envMapIntensity: 0.5,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    for (const w of CAMPUS.water) {
      for (const ring of w.pts) {
        if (ring.length < 3) continue;
        const geo = new THREE.ShapeGeometry(shapeFromRing(ring), 1);
        geo.rotateX(-Math.PI / 2);
        const mesh = new THREE.Mesh(geo, this.waterMat);
        mesh.position.y = -0.025;
        mesh.receiveShadow = true;
        this.surfaceRoot.add(mesh);
      }
    }
  }

  private buildLakeBanks() {
    const map = pavementTexture();
    this.textures.add(map);
    const stone = new THREE.MeshStandardMaterial({ color: 0x9d9688, map, roughness: 0.91, side: THREE.DoubleSide });
    for (const { pts, a } of CAMPUS.water) {
      if (!a || a < 4000) continue;
      for (const ring of pts) {
        if (ring.length < 3) continue;
        const mesh = new THREE.Mesh(makeStoneShore(ring), stone);
        mesh.receiveShadow = true;
        this.scene.add(mesh);
      }
    }
  }

  private buildSports() {
    const red = new THREE.MeshStandardMaterial({ color: 0x9d3f33, roughness: 0.85 });
    const green = new THREE.MeshStandardMaterial({ color: 0x3f7a49, roughness: 0.9 });
    const blue = new THREE.MeshStandardMaterial({ color: 0x2f5f86, roughness: 0.8 });
    const lineMat = new THREE.LineBasicMaterial({ color: 0xf1efe8, transparent: true, opacity: 0.75 });
    for (const s of CAMPUS.sports) {
      for (const ring of s.pts) {
        if (ring.length < 3) continue;
        const name = s.n || '';
        const mat = /田径|操场/.test(name) ? red : /排球|网球|羽毛球/.test(name) ? blue : green;
        const geo = new THREE.ShapeGeometry(shapeFromRing(ring), 1);
        geo.rotateX(-Math.PI / 2);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.y = -0.044;
        mesh.receiveShadow = true;
        this.surfaceRoot.add(mesh);
        const lineGeo = new THREE.BufferGeometry().setFromPoints(
          ring.map(([x, z]) => new THREE.Vector3(x, -0.039, z)),
        );
        const line = new THREE.LineLoop(lineGeo, lineMat);
        this.surfaceRoot.add(line);
      }
    }
  }

  private buildTrees() {
    const rnd = mulberry32(2024);
    const positions = campusTrees
      .filter((_p, i) => this.quality === 'high' || i % (this.quality === 'perf' ? 5 : 2) === 0)
      .map(([x, z, s]) => ({ x, z, s }));
    const trackPts = this.track.points;
    const buildingRings = CAMPUS.buildings.map((building) => building.pts[0]).filter(Boolean).map((ring) => ({
      ring,
      minX: Math.min(...ring.map(([x]) => x)),
      maxX: Math.max(...ring.map(([x]) => x)),
      minZ: Math.min(...ring.map(([, z]) => z)),
      maxZ: Math.max(...ring.map(([, z]) => z)),
    }));
    const nearTrack = (x: number, z: number, d: number) => {
      const dd = d * d;
      for (let i = 0; i < trackPts.length; i += 2) {
        const dx = trackPts[i].x - x;
        const dz = trackPts[i].y - z;
        if (dx * dx + dz * dz < dd) return true;
      }
      return false;
    };
    const inBuilding = (x: number, z: number) => {
      for (const { ring, minX, maxX, minZ, maxZ } of buildingRings) {
        if (x < minX - 2 || x > maxX + 2 || z < minZ - 2 || z > maxZ + 2) continue;
        if (inside(x, z, ring)) return true;
      }
      return false;
    };
    const inWater = (x: number, z: number) => {
      for (const w of CAMPUS.water) for (const r of w.pts) if (inside(x, z, r)) return true;
      return false;
    };
    // roadside rows
    const step = Math.max(18, Math.round(trackPts.length / 170));
    for (let i = 0; i < trackPts.length; i += step) {
      const a = trackPts[(i - 1 + trackPts.length) % trackPts.length];
      const b = trackPts[(i + 1) % trackPts.length];
      const p = trackPts[i];
      let tx = b.x - a.x;
      let tz = b.y - a.y;
      const l = Math.hypot(tx, tz) || 1;
      tx /= l; tz /= l;
      const off = this.track.widthAtIndex(i) / 2 + 3.4 + rnd() * 2.2;
      for (const side of [-1, 1]) {
        if (rnd() < 0.35) continue;
        const x = p.x + tz * off * side;
        const z = p.y - tx * off * side;
        if (nearTrack(x, z, this.track.width / 2 + 2.3) || inBuilding(x, z) || inWater(x, z)) continue;
        positions.push({ x, z, s: 0.8 + rnd() * 0.7 });
      }
    }
    const trunks = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.16, 0.3, 2.4, 5),
      new THREE.MeshStandardMaterial({ color: 0x4b3a2a, roughness: 0.95 }),
      positions.length,
    );
    const canopySource = new THREE.IcosahedronGeometry(1, 1);
    const vertexMap = new Map<string, number>();
    const canopyPositions: number[] = [];
    const canopyIndices: number[] = [];
    const raw = canopySource.attributes.position;
    for (let i = 0; i < raw.count; i++) {
      const xyz = [raw.getX(i), raw.getY(i), raw.getZ(i)];
      const key = xyz.map((v) => Math.round(v * 10000)).join('/');
      let index = vertexMap.get(key);
      if (index === undefined) {
        index = canopyPositions.length / 3;
        vertexMap.set(key, index);
        canopyPositions.push(...xyz);
      }
      canopyIndices.push(index);
    }
    canopySource.dispose();
    const canopyGeometry = new THREE.BufferGeometry();
    canopyGeometry.setAttribute('position', new THREE.Float32BufferAttribute(canopyPositions, 3));
    canopyGeometry.setIndex(canopyIndices);
    const verts = canopyGeometry.attributes.position;
    for (let i = 0; i < verts.count; i++) {
      const x = verts.getX(i), y = verts.getY(i), z = verts.getZ(i);
      const noise = Math.sin(x * 13 + y * 8) * Math.cos(z * 12 - y * 8);
      const scale = 1 + noise * 0.13;
      verts.setXYZ(i, x * scale, y * scale, z * scale);
    }
    canopyGeometry.computeVertexNormals();
    const crowns = new THREE.InstancedMesh(
      canopyGeometry,
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96 }),
      positions.length * 5,
    );
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const col = new THREE.Color();
    positions.forEach((p, i) => {
      const sc = p.s;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * TAU);
      m.compose(new THREE.Vector3(p.x, 1.1 * sc, p.z), q, new THREE.Vector3(sc, sc, sc));
      trunks.setMatrixAt(i, m);
      const angle = rnd() * TAU;
      const hue = 0.22 + rnd() * 0.09;
      for (let branch = 0; branch < 5; branch++) {
        const a = angle + branch * TAU / 4;
        const offset = branch === 0 ? 0 : (0.78 + rnd() * 0.41) * sc;
        const width = (branch === 0 ? 1.82 : 1.03 + rnd() * 0.42) * sc;
        const height = (branch === 0 ? 4.12 : 2.85 + rnd() * 0.63) * sc;
        m.compose(
          new THREE.Vector3(p.x + Math.cos(a) * offset, height, p.z + Math.sin(a) * offset),
          q, new THREE.Vector3(width, width * (0.75 + rnd() * 0.36), width * 0.94),
        );
        const index = i * 5 + branch;
        crowns.setMatrixAt(index, m);
        col.setHSL(hue, 0.35 + rnd() * 0.24, 0.13 + rnd() * 0.13, THREE.SRGBColorSpace);
        crowns.setColorAt(index, col);
      }
    });
    trunks.castShadow = false;
    crowns.castShadow = false;
    trunks.receiveShadow = true;
    crowns.receiveShadow = true;
    this.scene.add(trunks, crowns);
    if (this.quality === 'perf') return;

    void loadModel(this.renderer, 'broadleaf.glb', true).then(({ scene }) => {
      if (this.disposed) return;
      scene.updateMatrixWorld(true);
      const size = new THREE.Box3().setFromObject(scene).getSize(new THREE.Vector3());
      const detail: THREE.InstancedMesh[] = [];
      const limit = this.quality === 'high' ? 72 : 30;
      scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        const geom = object.geometry.clone();
        for (const name of ['position', 'normal', 'tangent']) {
          const attribute = geom.getAttribute(name);
          if (!attribute) continue;
          const decoded = new Float32Array(attribute.count * attribute.itemSize);
          for (let i = 0; i < attribute.count; i++) {
            for (let axis = 0; axis < attribute.itemSize; axis++) {
              decoded[i * attribute.itemSize + axis] = attribute.getComponent(i, axis);
            }
          }
          geom.setAttribute(name, new THREE.BufferAttribute(decoded, attribute.itemSize));
        }
        geom.applyMatrix4(object.matrixWorld);
        const instance = new THREE.InstancedMesh(geom, object.material, limit);
        instance.userData.sharedMaterial = true;
        instance.castShadow = true;
        instance.receiveShadow = true;
        instance.frustumCulled = false;
        instance.count = 0;
        this.scene.add(instance);
        detail.push(instance);
      });
      let lastX = Infinity;
      let lastZ = Infinity;
      let previous: number[] = [];
      const originals = detail.length ? {
        trunk: (trunks.instanceMatrix.array as Float32Array).slice(),
        crown: (crowns.instanceMatrix.array as Float32Array).slice(),
      } : undefined;
      if (!originals) return;
      const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
      this.updateTrees = (x, z) => {
        if (Math.hypot(x - lastX, z - lastZ) < 12) return;
        lastX = x;
        lastZ = z;
        const sorted = positions.map((p, index) => ({ index, distance: (p.x - x) ** 2 + (p.z - z) ** 2 }))
          .filter(({ distance }) => distance < 125 ** 2)
          .sort((a, b) => a.distance - b.distance).slice(0, limit);
        for (const index of previous) {
          trunks.setMatrixAt(index, m.fromArray(originals.trunk, index * 16));
          for (let j = 0; j < 5; j++) crowns.setMatrixAt(index * 5 + j, m.fromArray(originals.crown, (index * 5 + j) * 16));
        }
        for (const [i, { index }] of sorted.entries()) {
          const p = positions[index];
          trunks.setMatrixAt(index, hidden);
          for (let j = 0; j < 5; j++) crowns.setMatrixAt(index * 5 + j, hidden);
          const scale = p.s * 5.2 / size.y;
          q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), index * 0.927);
          m.compose(new THREE.Vector3(p.x, 0, p.z), q, new THREE.Vector3(scale, scale, scale));
          for (const part of detail) part.setMatrixAt(i, m);
        }
        for (const part of detail) {
          part.count = sorted.length;
          part.instanceMatrix.needsUpdate = true;
        }
        trunks.instanceMatrix.needsUpdate = true;
        crowns.instanceMatrix.needsUpdate = true;
        previous = sorted.map(({ index }) => index);
      };
    }).catch((error: unknown) => console.warn('无法加载校园阔叶树模型', error));
  }

  private buildTrackMesh(map: MapDef) {
    const roadGrain = this.texture('asphalt.jpg', true);
    const normal = this.texture('asphalt-normal.jpg', false);
    for (const texture of [roadGrain, normal]) {
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(3.2, 1.8);
    }
    const asphalt = new THREE.MeshStandardMaterial({
      map: roadGrain,
      normalMap: normal,
      normalScale: new THREE.Vector2(0.35, 0.35),
      color: 0xaaa9a5,
      roughness: 0.96,
      metalness: 0.02,
    });
    const surface = new THREE.Mesh(ribbonGeometry(this.track, (w) => w / 2, () => 0, 0.05, 9), asphalt);
    surface.receiveShadow = true;
    this.scene.add(surface);

    const shoulder = new THREE.Mesh(
      ribbonGeometry(this.track, (w) => w / 2 + 1.4, () => 0, 0.035, 9),
      new THREE.MeshStandardMaterial({ color: 0x6e6a5f, roughness: 1 }),
    );
    shoulder.receiveShadow = true;
    this.scene.add(shoulder);

    const white = new THREE.MeshStandardMaterial({ color: 0xe9e6da, roughness: 0.6 });
    for (const side of [-1, 1]) {
      const line = new THREE.Mesh(ribbonGeometry(this.track, () => 0.11, (w) => side * (w / 2 - 0.55), 0.075, 9), white);
      this.scene.add(line);
    }

    const dashMat = new THREE.MeshBasicMaterial({
      map: dashTexture(),
      transparent: true,
      alphaTest: 0.35,
      depthWrite: false,
    });
    dashMat.map!.wrapS = dashMat.map!.wrapT = THREE.RepeatWrapping;
    const center = new THREE.Mesh(ribbonGeometry(this.track, () => 0.16, () => 0, 0.078, 9), dashMat);
    this.scene.add(center);

    const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0xafab9d, map: pavementTexture(), roughness: 1 });
    const curbMat = new THREE.MeshStandardMaterial({ color: 0xa39e91, roughness: 0.96 });
    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(ribbonGeometry(this.track, () => 0.13, (w) => side * (w / 2 + 0.08), 0.105, 1.6), curbMat);
      curb.receiveShadow = true;
      const walk = new THREE.Mesh(ribbonGeometry(this.track, () => 0.63, (w) => side * (w / 2 + 0.85), 0.09, 1.64), sidewalkMat);
      walk.receiveShadow = true;
      this.scene.add(curb, walk);
    }

    const startSmp = this.track.sampleAt(0);
    const start = new THREE.Mesh(
      new THREE.PlaneGeometry(this.track.widthAt(0) - 0.6, 3.2),
      new THREE.MeshStandardMaterial({ map: checkerTexture(), roughness: 0.65 }),
    );
    start.rotation.x = -Math.PI / 2;
    start.rotation.z = startSmp.heading;
    start.position.set(startSmp.x, 0.085, startSmp.z);
    this.scene.add(start);
  }

  private buildBridges() {
    const bridges: [string, Ring][] = [
      ['星槎桥', [[-241.1, 428.6], [-162.7, 357.6]]],
      ['学府桥', [[-81, 935.4], [31.5, 974.8]]],
    ];
    const concrete = new THREE.MeshStandardMaterial({ color: 0xa7a494, roughness: 0.93 });
    const metal = new THREE.MeshStandardMaterial({ color: 0x758281, roughness: 0.52, metalness: 0.4 });
    for (const [name, [[ax, az], [bx, bz]]] of bridges) {
      const span = Math.hypot(bx - ax, bz - az);
      const group = new THREE.Group();
      group.name = name;
      group.position.set((ax + bx) / 2, 0, (az + bz) / 2);
      group.rotation.y = Math.atan2(bx - ax, bz - az);
      const base = new THREE.BoxGeometry(0.3, 0.24, span);
      const bar = new THREE.BoxGeometry(0.085, 0.08, span);
      const individual = new THREE.BoxGeometry(0.16, 0.96, 0.14);
      const n = Math.round(span / 2.65);
      const posts = new THREE.InstancedMesh(individual, concrete, (n + 1) * 2);
      let index = 0;
      for (const side of [-1, 1]) {
        const width = this.track.widthAt(this.track.project(group.position.x, group.position.z).s);
        const x = side * (width / 2 + 1.36);
        const curb = new THREE.Mesh(base, concrete);
        curb.position.set(x, 0.12, 0);
        group.add(curb);
        for (const y of [0.62, 1.12]) {
          const rail = new THREE.Mesh(bar, metal);
          rail.position.set(x, y, 0);
          group.add(rail);
        }
        for (let i = 0; i <= n; i++) {
          posts.setMatrixAt(index++, new THREE.Matrix4().makeTranslation(x, 0.62, span * (i / n - 0.5)));
        }
      }
      group.add(posts);
      group.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.castShadow = this.quality === 'high';
        object.receiveShadow = true;
      });
      this.scene.add(group);
    }
  }

  private buildLamps() {
    const pts: { x: number; z: number }[] = [];
    const n = this.track.points.length;
    const step = Math.round(n / 78);
    for (let i = 0; i < n; i += step) {
      const p = this.track.points[i];
      const a = this.track.points[(i - 1 + n) % n];
      const b = this.track.points[(i + 1) % n];
      let tx = b.x - a.x;
      let tz = b.y - a.y;
      const l = Math.hypot(tx, tz) || 1;
      tx /= l; tz /= l;
      const off = this.track.widthAtIndex(i) / 2 + 2.4;
      pts.push({ x: p.x + tz * off, z: p.y - tx * off });
    }
    this.lampMat = new THREE.MeshStandardMaterial({
      color: 0x2c2f31,
      roughness: 0.6,
      metalness: 0.5,
    });
    const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.13, 6.4, 6), this.lampMat, pts.length);
    const headMat = new THREE.MeshStandardMaterial({
      color: 0xdfe9ee,
      emissive: 0xffe8b8,
      emissiveIntensity: 0,
      roughness: 0.35,
    });
    const head = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 0.16, 0.34), headMat, pts.length);
    const glowTex = canvasTexture(64, 64, (ctx) => {
      const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,214,150,0.95)');
      g.addColorStop(0.35, 'rgba(255,186,104,0.35)');
      g.addColorStop(1, 'rgba(255,170,80,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
    });
    this.lampGlowMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: 0xffd9a0,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const glow = new THREE.InstancedMesh(new THREE.PlaneGeometry(13, 13), this.lampGlowMat, pts.length);
    const m = new THREE.Matrix4();
    const flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
    pts.forEach((p, i) => {
      m.makeTranslation(p.x, 3.2, p.z);
      pole.setMatrixAt(i, m);
      m.makeTranslation(p.x, 6.35, p.z);
      head.setMatrixAt(i, m);
      m.compose(new THREE.Vector3(p.x, 0.16, p.z), flat, new THREE.Vector3(1, 1, 1));
      glow.setMatrixAt(i, m);
    });
    pole.castShadow = this.quality === 'high';
    this.scene.add(pole, head, glow);
    this.lampHeadMat = headMat;
  }

  private lampHeadMat!: THREE.MeshStandardMaterial;
  private lampGlowMat!: THREE.MeshBasicMaterial;

  private buildStartGantry() {
    const smp = this.track.sampleAt(0);
    const yaw = smp.heading;
    const group = new THREE.Group();
    group.position.set(smp.x, 0, smp.z);
    group.rotation.y = yaw;
    const frame = new THREE.MeshStandardMaterial({ color: 0x1b2a35, roughness: 0.5, metalness: 0.6 });
    const half = this.track.widthAt(0) / 2 + 1.6;
    for (const side of [-1, 1]) {
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.45, 6.2, 0.45), frame);
      pole.position.set(side * half, 3.1, 0);
      pole.castShadow = true;
      group.add(pole);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(half * 2, 0.7, 0.7), frame);
    beam.position.set(0, 6.2, 0);
    beam.castShadow = true;
    group.add(beam);
    const bannerTex = bannerTexture('旗山逐风 · QISHAN DRIFT');
    const bannerMat = new THREE.MeshStandardMaterial({
      map: bannerTex,
      emissive: 0xffffff,
      emissiveMap: bannerTex,
      emissiveIntensity: 0.5,
      side: THREE.FrontSide,
    });
    for (const dir of [1, -1]) {
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 1.25), bannerMat);
      banner.position.set(0, 5.45, 0);
      banner.rotation.y = dir > 0 ? Math.PI : 0;
      group.add(banner);
    }
    this.scene.add(group);
  }

  /** time of day in hours, 0..24 */
  setTime(hours: number) {
    const h = clamp(hours, 0, 24);
    const day = (h - 6) / 12;
    const elevation = Math.sin(day * Math.PI) * 1.12;
    const azimuth = -Math.PI * 0.5 + day * Math.PI;
    const dir = new THREE.Vector3(
      Math.cos(azimuth) * Math.cos(elevation),
      Math.sin(elevation),
      Math.sin(azimuth) * Math.cos(elevation) * 0.55,
    ).normalize();
    const sunHeight = dir.y;
    const dayF = smooth(-0.08, 0.24, sunHeight);
    const dusk = smooth(0.0, 0.32, sunHeight) * (1 - smooth(0.32, 0.62, sunHeight));
    this.nightTarget = 1 - dayF;

    const dayTop = new THREE.Color('#5b99c4');
    const dayHorizon = new THREE.Color('#ead9bf');
    const duskHorizon = new THREE.Color('#f2a463');
    const nightTop = new THREE.Color('#060b16');
    const nightHorizon = new THREE.Color('#16202f');

    const top = nightTop.clone().lerp(dayTop, dayF);
    const horizon = nightHorizon.clone().lerp(dayHorizon, dayF).lerp(duskHorizon, dusk * 0.75);
    const bottom = new THREE.Color('#201d1b').lerp(new THREE.Color('#a7a58d'), dayF);
    (this.skyMat.uniforms.uTop.value as THREE.Color).copy(top);
    (this.skyMat.uniforms.uHorizon.value as THREE.Color).copy(horizon);
    (this.skyMat.uniforms.uBottom.value as THREE.Color).copy(bottom);
    (this.skyMat.uniforms.uSun.value as THREE.Vector3).copy(dir);
    (this.skyMat.uniforms.uSunColor.value as THREE.Color).copy(
      new THREE.Color('#ffc77a').lerp(new THREE.Color('#fff0d0'), smooth(0.1, 0.6, sunHeight)),
    );
    this.skyMat.uniforms.uGlow.value = 0.6 + dusk * 0.7;
    this.skyMat.uniforms.uNight.value = this.nightTarget;

    this.sun.position.copy(dir).multiplyScalar(420);
    this.sun.intensity = 2.15 * dayF;
    this.sun.color.copy(new THREE.Color('#ffad63').lerp(new THREE.Color('#fff0d1'), smooth(0.05, 0.5, sunHeight)));
    this.sun.visible = sunHeight > -0.04;
    this.hemi.intensity = 0.22 + 0.72 * dayF;
    this.ambient.intensity = 0.045 + 0.08 * dayF;
    (this.scene.fog as THREE.FogExp2).color.copy(horizon);
    (this.scene.fog as THREE.FogExp2).density = 0.00012 + this.nightTarget * 0.00056;
    this.renderer.toneMappingExposure = 1.12 + this.nightTarget * 0.12;
    this.scene.environmentIntensity = 0.18 + 0.45 * dayF;
    this.groundMat.color.set('#232f3c').lerp(new THREE.Color(0xffffff), 0.12 + 0.88 * dayF);
    if (this.bloom) this.bloom.strength = 0.18 + this.nightTarget * 0.46;
    this.applyNight(this.nightTarget);
  }

  private applyNight(f: number) {
    for (const m of this.wallMats) m.emissiveIntensity = f * 1.15;
    for (const m of this.campusMaterials) {
      m.emissiveIntensity = f * 0.36;
      const tint = m.userData.originalColor as THREE.Color | undefined;
      if (tint) m.color.copy(tint).multiplyScalar(1 - f * 0.36);
    }
    if (this.lampHeadMat) this.lampHeadMat.emissiveIntensity = f * 3.2;
    if (this.lampGlowMat) this.lampGlowMat.opacity = f * 0.5;
    this.night = f;
  }

  setNightImmediate(f: number) {
    this.nightTarget = f;
    this.applyNight(f);
  }

  get nightFactor() {
    return this.night;
  }

  /** circle vs building footprints; returns the push-out normal */
  collide(x: number, z: number, radius: number): CollisionHit | null {
    const cx = Math.floor(x / this.cell);
    const cz = Math.floor(z / this.cell);
    let best: CollisionHit | null = null;
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gz = cz - 1; gz <= cz + 1; gz++) {
        const arr = this.grid.get((gx + 512) * 2048 + (gz + 512));
        if (!arr) continue;
        for (const bi of arr) {
          const b = this.blockers[bi];
          if (x < b.minX - radius || x > b.maxX + radius || z < b.minZ - radius || z > b.maxZ + radius) continue;
          const ring = b.ring;
          let insidePoly = false;
          for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
            const xi = ring[i][0], zi = ring[i][1];
            const xj = ring[j][0], zj = ring[j][1];
            if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) insidePoly = !insidePoly;
          }
          let bd = 1e18;
          let bx = 0;
          let bz = 0;
          for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
            const ax = ring[j][0], az = ring[j][1];
            const bx2 = ring[i][0], bz2 = ring[i][1];
            const dx = bx2 - ax;
            const dz = bz2 - az;
            const l2 = dx * dx + dz * dz || 1;
            let t = ((x - ax) * dx + (z - az) * dz) / l2;
            t = clamp(t, 0, 1);
            const px = ax + dx * t;
            const pz = az + dz * t;
            const d = (x - px) * (x - px) + (z - pz) * (z - pz);
            if (d < bd) {
              bd = d;
              bx = px;
              bz = pz;
            }
          }
          const dist = Math.sqrt(bd);
          if (!insidePoly && dist >= radius) continue;
          let nx: number;
          let nz: number;
          let depth: number;
          if (insidePoly) {
            nx = (bx - x) / (dist || 1);
            nz = (bz - z) / (dist || 1);
            depth = radius + dist;
          } else {
            nx = (x - bx) / (dist || 1);
            nz = (z - bz) / (dist || 1);
            depth = radius - dist;
          }
          if (!best || depth > best.depth) best = { nx, nz, depth, strength: depth };
        }
      }
    }
    return best;
  }

  update(dt: number, focusX: number, focusZ: number) {
    if (this.disposed) return;
    this.skyTime += dt;
    this.skyMat.uniforms.uTime.value = this.skyTime;
    if (this.lakeReflector) {
      const water = this.lakeReflector.material as THREE.ShaderMaterial;
      water.uniforms.time.value = this.skyTime;
      water.uniforms.night.value = this.night;
    }
    this.waterTex.offset.y = (this.waterTex.offset.y - dt * 0.008) % 1;
    this.sky.position.copy(this.camera.position);
    this.updateTrees?.(focusX, focusZ);
    this.sun.target.position.set(focusX, 0, focusZ);
    this.sun.position.set(focusX, 0, focusZ).add(this.skyMat.uniforms.uSun.value.clone().multiplyScalar(420));
  }

  render() {
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    if (this.composer) this.composer.setSize(w, h);
  }

  dispose() {
    this.disposed = true;
    this.lakeReflector?.dispose();
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (obj.userData.sharedMaterial) return;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat?.dispose();
    });
    this.env.dispose();
    for (const texture of this.textures) texture.dispose();
    for (const texture of this.campusTextures) texture.dispose();
    this.renderer.dispose();
    this.composer?.dispose();
  }
}

export const CAMPUS_BOUNDS = {
  minX: -SATELLITE.pxW * SATELLITE.metersPerPixel * 0.5,
  maxX: SATELLITE.pxW * SATELLITE.metersPerPixel * 0.5,
  minZ: -SATELLITE.pxH * SATELLITE.metersPerPixel * 0.5,
  maxZ: SATELLITE.pxH * SATELLITE.metersPerPixel * 0.5,
};
