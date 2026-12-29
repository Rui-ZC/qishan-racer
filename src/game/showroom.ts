import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { CarSpec } from '../data/cars';
import { CarMesh } from './carMesh';

export class Showroom {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private car: CarMesh | null = null;
  private platform: THREE.Group;
  private raf = 0;
  private angle = 0.6;
  private dragging = false;
  private lastX = 0;
  private disposed = false;
  private clock = new THREE.Clock();
  private canvas: HTMLCanvasElement;
  private onDown = (e: PointerEvent) => {
    this.dragging = true;
    this.lastX = e.clientX;
    this.canvas.setPointerCapture?.(e.pointerId);
  };
  private onMove = (e: PointerEvent) => {
    if (!this.dragging) return;
    this.angle += (e.clientX - this.lastX) * 0.008;
    this.lastX = e.clientX;
  };
  private onUp = () => {
    this.dragging = false;
  };

  constructor(canvas: HTMLCanvasElement, spec: CarSpec) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60);
    this.camera.position.set(5.4, 2.4, 6.6);
    this.camera.lookAt(0, 0.85, 0);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0xdfefff, 0x1a2027, 0.9);
    this.scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff3e2, 3);
    key.position.set(5, 8, 4);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -8;
    key.shadow.camera.right = 8;
    key.shadow.camera.top = 8;
    key.shadow.camera.bottom = -8;
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xccdef0, 1.9);
    rim.position.set(-6, 4, -5);
    this.scene.add(rim);
    const fill = new THREE.PointLight(0xffe6ce, 18, 20);
    fill.position.set(0, 2.2, 5);
    this.scene.add(fill);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(9, 64),
      new THREE.MeshStandardMaterial({ color: 0x0d1418, roughness: 0.32, metalness: 0.55 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    this.platform = new THREE.Group();
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(2.55, 2.75, 0.16, 64),
      new THREE.MeshStandardMaterial({ color: 0x121b21, roughness: 0.4, metalness: 0.7 }),
    );
    disc.position.y = 0.08;
    disc.receiveShadow = true;
    this.platform.add(disc);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.6, 0.035, 12, 96),
      new THREE.MeshStandardMaterial({ color: 0x889294, roughness: 0.4, metalness: 0.65 }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.15;
    this.platform.add(ring);
    this.scene.add(this.platform);

    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onUp);
    canvas.addEventListener('pointerleave', this.onUp);

    this.setCar(spec);
    this.resize();
    this.loop();
  }

  setCar(spec: CarSpec) {
    if (this.car) {
      this.platform.remove(this.car.group);
      this.car.dispose();
    }
    this.car = new CarMesh(spec, this.renderer);
    this.car.group.position.y = 0.16;
    this.platform.add(this.car.group);
    this.angle = 0.6;
  }

  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, this.clock.getDelta());
    if (!this.dragging) this.angle += dt * 0.22;
    this.platform.rotation.y = this.angle;
    if (this.car) {
      this.car.update({ steer: Math.sin(this.angle * 0.7) * 0.22, spin: 0, pitch: 0, roll: 0, nitro: false, brake: false });
    }
    this.renderer.render(this.scene, this.camera);
  };

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('pointermove', this.onMove);
    this.canvas.removeEventListener('pointerup', this.onUp);
    this.canvas.removeEventListener('pointercancel', this.onUp);
    this.canvas.removeEventListener('pointerleave', this.onUp);
    this.car?.dispose();
    this.renderer.dispose();
  }
}
