import * as THREE from 'three';
import type { CarSpec } from '../data/cars';
import { makeCarBody } from './carBody';
import { loadModel } from './modelLoader';

type Wheel = { pivot: THREE.Group; spin: THREE.Group; front: boolean };

const files = { coupe: 'track-gt.glb', rally: 'rally-hatch.glb', hyper: 'concept-electric.glb' } as const;

export class CarMesh {
  group = new THREE.Group();
  body = new THREE.Group();
  private fallback = new THREE.Group();
  private wheels: Wheel[] = [];
  private detailRoot: THREE.Object3D | undefined;
  private detailMaterials = new Set<THREE.Material>();
  private brakeLights: THREE.MeshStandardMaterial;
  private spec: CarSpec;
  private disposed = false;
  private opacity = 1;
  private night = 0;

  constructor(spec: CarSpec, renderer: THREE.WebGLRenderer, detailed = true) {
    this.spec = spec;
    this.group.name = `car-${spec.id}`;
    this.group.add(this.body);
    this.body.add(this.fallback);
    const rally = spec.body === 'rally';
    const radius = rally ? 0.369 : 0.349;
    const axle = rally ? 2.58 : 2.67;
    const model = makeCarBody(spec, axle, radius);
    this.brakeLights = model.brakeLights;
    this.fallback.add(model.body);
    this.makeWheels(axle, radius);
    this.addShadow(rally ? 4.1 : 4.6);
    if (detailed) void this.loadDetail(renderer);
  }

  private makeWheels(wheelbase: number, radius: number) {
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x141619, roughness: 0.85 });
    const rimMat = new THREE.MeshStandardMaterial({ color: this.spec.rim, metalness: 0.78, roughness: 0.33 });
    const discMat = new THREE.MeshStandardMaterial({ color: 0x8c939b, metalness: 0.8, roughness: 0.43 });
    const caliperMat = new THREE.MeshStandardMaterial({ color: 0xab3730, metalness: 0.2, roughness: 0.5 });
    const profile: [number, number][] = [
      [radius * 0.67, -0.145], [radius * 0.79, -0.152], [radius * 0.94, -0.146],
      [radius * 0.99, -0.115], [radius, -0.075], [radius, 0.075], [radius * 0.99, 0.115],
      [radius * 0.94, 0.146], [radius * 0.79, 0.152], [radius * 0.67, 0.145],
    ];
    const tireGeo = new THREE.LatheGeometry(profile.map(([r, a]) => new THREE.Vector2(r, a)), 32).rotateZ(Math.PI / 2);
    const outerGeo = new THREE.TorusGeometry(radius * 0.69, 0.015, 8, 30).rotateY(Math.PI / 2);
    const piston = new THREE.CylinderGeometry(radius * 0.18, radius * 0.18, 0.24, 16).rotateZ(Math.PI / 2);
    const discGeo = new THREE.CylinderGeometry(radius * 0.59, radius * 0.59, 0.026, 28).rotateZ(Math.PI / 2);
    const spokeGeo = new THREE.BoxGeometry(0.034, 0.031, radius * 0.58);
    const caliperGeo = new THREE.BoxGeometry(0.065, 0.118, 0.082);
    for (const front of [true, false]) {
      for (const side of [-1, 1]) {
        const pivot = new THREE.Group();
        pivot.position.set(side * 0.87, radius, (front ? 1 : -1) * wheelbase / 2);
        const spin = new THREE.Group();
        const tire = new THREE.Mesh(tireGeo, tireMat);
        tire.castShadow = true;
        const ring = new THREE.Mesh(outerGeo, rimMat);
        ring.position.x = side * 0.145;
        const disc = new THREE.Mesh(discGeo, discMat);
        disc.position.x = side * 0.084;
        spin.add(tire, ring, disc, new THREE.Mesh(piston, rimMat));
        for (let i = 0; i < 10; i++) {
          const angle = (i / 10) * Math.PI * 2;
          const spoke = new THREE.Mesh(spokeGeo, rimMat);
          spoke.position.set(side * 0.135, -Math.sin(angle) * radius * 0.4, Math.cos(angle) * radius * 0.4);
          spoke.rotation.x = angle;
          spoke.rotation.y = side * 0.09;
          spin.add(spoke);
        }
        const caliper = new THREE.Mesh(caliperGeo, caliperMat);
        caliper.position.set(side * 0.092, 0.04, -radius * 0.55);
        pivot.add(spin, caliper);
        this.fallback.add(pivot);
        this.wheels.push({ pivot, spin, front });
      }
    }
  }

  private async loadDetail(renderer: THREE.WebGLRenderer) {
    try {
      const hyper = this.spec.body === 'hyper';
      const rally = this.spec.body === 'rally';
      const { scene: template } = await loadModel(renderer, files[this.spec.body], !hyper);
      if (this.disposed) return;
      const model = template.clone(true);
      this.detailRoot = new THREE.Group();
      this.body.add(this.detailRoot);
      this.detailRoot.add(model);
      model.updateWorldMatrix(true, true);
      const car = new THREE.Box3().setFromObject(model);
      this.detailRoot.position.y = -car.min.y;
      this.detailRoot.updateWorldMatrix(true, true);

      const materials = new Map<THREE.Material, THREE.Material>();
      const clone = (source: THREE.Material) => {
        let material = materials.get(source);
        if (!material) {
          material = source.clone();
          materials.set(source, material);
          this.detailMaterials.add(material);
          if (material instanceof THREE.MeshStandardMaterial) {
            if (['Paint 1 Carmine', 'paint_body', 'paint'].includes(material.name)) {
              material.color.set(this.spec.paint);
              material.envMapIntensity = 1.65;
            }
            if (material.name === 'Brakelight' || material.name.startsWith('light_rear')) {
              material.emissive.set(0xdd161a);
              this.brakeLights = material;
            }
            if (material.name === 'Headlight' || material.name.startsWith('light_front')) {
              material.emissive.set(0xdce9ff);
              material.emissiveIntensity = 1.1;
            }
            if (material.name === 'livery_blue' || material.name === 'livery_blue_body') material.color.set(0x26374a);
            if (material instanceof THREE.MeshPhysicalMaterial && material.transmission > 0) {
              material.transmission = 0;
              material.color.multiplyScalar(0.42);
              material.roughness = Math.max(0.14, material.roughness);
            }
          }
        }
        return material;
      };

      model.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.castShadow = true;
        object.receiveShadow = true;
        object.material = Array.isArray(object.material) ? object.material.map(clone) : clone(object.material);
      });
      const wheelNames = hyper ? ['WheelFrontL', 'WheelFrontR', 'WheelRearL', 'WheelRearR'] :
        [rally ? 'steer_FL' : 'wheel_FL', rally ? 'steer_FR' : 'wheel_FR', 'wheel_RL', 'wheel_RR'];
      const wheels: Wheel[] = [];
      for (const [index, name] of wheelNames.entries()) {
        const asset = model.getObjectByName(name);
        if (!asset) continue;
        const pivot = new THREE.Group();
        const spin = new THREE.Group();
        const front = index < 2;
        pivot.position.copy(this.detailRoot.worldToLocal(asset.getWorldPosition(new THREE.Vector3())));
        this.detailRoot.add(pivot);
        pivot.add(spin);
        spin.attach(asset);
        if (front && hyper) {
          const side = Math.sign(pivot.position.x);
          asset.applyQuaternion(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), side * -Math.PI / 6));
        }
        const caliper = asset.children.find((child) => child.name.endsWith('BrakePad') || child.name.startsWith('caliper_'));
        if (caliper) pivot.attach(caliper);
        wheels.push({ pivot, spin, front });
      }
      this.wheels = wheels;
      this.fallback.visible = false;
      this.setOpacity(this.opacity);
    } catch (error) {
      console.warn(`无法加载${this.spec.name}的外观模型`, error);
    }
  }

  private addShadow(length: number) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const shade = ctx.createRadialGradient(32, 32, 3, 32, 32, 31);
    shade.addColorStop(0, 'rgba(0,0,0,0.87)');
    shade.addColorStop(0.60, 'rgba(0,0,0,0.55)');
    shade.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, 64, 64);
    const map = new THREE.CanvasTexture(canvas);
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.0, length * 1.32),
      new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.73, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.013;
    this.group.add(shadow);
  }

  setOpacity(opacity: number) {
    this.opacity = opacity;
    if (opacity === 1) return;
    this.body.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        material.transparent = true;
        material.opacity = opacity;
        material.depthWrite = false;
      }
    });
  }

  update(p: { steer: number; spin: number; pitch: number; roll: number; nitro: boolean; brake: boolean }) {
    for (const w of this.wheels) {
      if (w.front) w.pivot.rotation.y = p.steer;
      w.spin.rotation.x = p.spin;
    }
    this.body.rotation.x = p.pitch;
    this.body.rotation.z = p.roll;
    this.brakeLights.emissiveIntensity = p.brake ? 3.8 : 0.55 + this.night * 0.75;
  }

  setNight(factor: number) {
    this.night = factor;
  }

  dispose() {
    this.disposed = true;
    this.detailRoot?.removeFromParent();
    for (const mat of this.detailMaterials) mat.dispose();
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    this.group.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      geometries.add(object.geometry);
      for (const material of (Array.isArray(object.material) ? object.material : [object.material])) {
        materials.add(material);
        if (material instanceof THREE.MeshBasicMaterial) material.map?.dispose();
      }
    });
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
  }
}
