import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function box(group: THREE.Group, material: THREE.Material, size: [number, number, number], at: [number, number, number]) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...at);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function label(text: string, shade: string, horizontal: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = horizontal ? 1024 : 256;
  canvas.height = horizontal ? 128 : 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = shade;
  ctx.font = 'bold 82px "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (horizontal) ctx.fillText(text, 512, 64);
  else [...text].forEach((character, i) => ctx.fillText(character, 128, 95 + 155 * i));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
  return new THREE.Mesh(new THREE.PlaneGeometry(horizontal ? 37 : 5, horizontal ? 4.65 : 12), material);
}

function mergeDetails(group: THREE.Group) {
  const batches = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const originals: THREE.Mesh[] = [];
  group.updateMatrixWorld(true);
  const inverse = group.matrixWorld.clone().invert();
  group.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || object.material instanceof THREE.MeshBasicMaterial || Array.isArray(object.material)) return;
    const transform = inverse.clone().multiply(object.matrixWorld);
    const mesh = object as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
    const list = batches.get(mesh.material) ?? [];
    list.push(mesh.geometry.clone().applyMatrix4(transform));
    batches.set(mesh.material, list);
    originals.push(mesh);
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
}

function xieheTeachingBlock(
  root: THREE.Group,
  name: string,
  position: [number, number],
  size: [number, number],
  floors: number,
  rotation = 0.18,
) {
  const group = new THREE.Group();
  group.name = `河西校区 · ${name}`;
  group.position.set(position[0], 0, position[1]);
  group.rotation.y = rotation;
  const brick = new THREE.MeshStandardMaterial({ color: 0xb77b67, roughness: 0.9 });
  const cream = new THREE.MeshStandardMaterial({ color: 0xe2d6c1, roughness: 0.87 });
  const tile = new THREE.MeshStandardMaterial({ color: 0x72685e, roughness: 0.86 });
  const window = new THREE.MeshPhysicalMaterial({ color: 0x5c8791, roughness: 0.28, metalness: 0.27, clearcoat: 0.5 });
  const width = size[0];
  const depth = size[1];
  const height = Math.max(9, floors * 3.05);
  box(group, brick, [width, height, depth], [0, height / 2, 0]);
  box(group, cream, [width + 0.24, 0.24, depth + 0.24], [0, height + 0.12, 0]);
  const roof = box(group, tile, [width + 1.8, 0.35, depth + 2.2], [0, height + 0.6, 0]);
  roof.rotation.z = rotation > 0.2 ? -0.02 : 0.02;
  for (let floor = 0; floor < floors; floor++) {
    const y = 1.55 + floor * 3.05;
    for (let bay = -Math.floor(width / 3.3); bay <= Math.floor(width / 3.3); bay++) {
      if (Math.abs(bay) % 4 === 0) continue;
      box(group, window, [0.92, 1.36, 0.09], [bay * 3.05, y, depth / 2 + 0.07]);
      box(group, cream, [0.16, 1.55, depth + 0.12], [bay * 3.05 - 1.3, y, 0]);
    }
  }
  box(group, cream, [5.4, 6.7, 0.18], [0, 3.32, depth / 2 + 0.13]);
  box(group, tile, [6.8, 0.22, 2.4], [0, 6.82, depth / 2 + 0.24]);
  const sign = label(name, '#a6312d', true);
  sign.scale.set(0.55, 0.55, 0.55);
  sign.position.set(0, height + 1.35, depth / 2 + 0.25);
  group.add(sign);
  root.add(group);
}

function xieheDormitory(root: THREE.Group, position: [number, number], rotation = 0.22) {
  const group = new THREE.Group();
  group.position.set(position[0], 0, position[1]);
  group.rotation.y = rotation;
  const wall = new THREE.MeshStandardMaterial({ color: 0xc98e72, roughness: 0.94 });
  const trim = new THREE.MeshStandardMaterial({ color: 0xe5d7c2, roughness: 0.88 });
  const roof = new THREE.MeshStandardMaterial({ color: 0x776b5f, roughness: 0.9 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x68939b, roughness: 0.33, metalness: 0.16 });
  const width = 32;
  const depth = 19;
  const height = 21;
  box(group, wall, [width, height, depth], [0, height / 2, 0]);
  box(group, trim, [width + 0.3, 0.28, depth + 0.3], [0, height + 0.14, 0]);
  box(group, roof, [width + 1.1, 0.32, depth + 1.0], [0, height + 0.52, 0]);
  for (let floor = 0; floor < 6; floor++) {
    for (let bay = -4; bay <= 4; bay++) {
      box(group, glass, [1.46, 1.17, 0.08], [bay * 3.38, 2.05 + floor * 3.02, depth / 2 + 0.08]);
      box(group, trim, [0.16, 1.34, depth + 0.1], [bay * 3.38 - 1.66, 2.05 + floor * 3.02, 0]);
    }
  }
  root.add(group);
}

function xieheDistrict(root: THREE.Group) {
  xieheTeachingBlock(root, '协和图书馆', [-479.3, 763.5], [47, 25], 3, 0.21);
  xieheTeachingBlock(root, '协和教学楼 A', [-776.6, 777.2], [42, 24], 5, 0.12);
  xieheTeachingBlock(root, '协和教学楼 B', [-367.8, 742.4], [50, 25], 5, 0.16);
  xieheTeachingBlock(root, '协和教学楼 C', [-692.3, 655.2], [40, 23], 5, 0.18);
  xieheTeachingBlock(root, '协和教学楼 D', [-610.9, 631.3], [42, 23], 5, 0.17);
  xieheDormitory(root, [-609.8, 1019.8], 0.24);
  xieheDormitory(root, [-768.7, 990.2], 0.22);
  xieheDormitory(root, [-505.5, 996.5], 0.24);
}

export function campusLandmarks() {
  const root = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: 0xa39d90, roughness: 0.88 });
  const concrete = new THREE.MeshStandardMaterial({ color: 0x7d817a, roughness: 0.88 });
  const roof = new THREE.MeshStandardMaterial({ color: 0x849a96, metalness: 0.28, roughness: 0.62, side: THREE.DoubleSide });
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x53727b, roughness: 0.23, metalness: 0.44, clearcoat: 0.52, side: THREE.DoubleSide,
  });
  const rails = new THREE.MeshStandardMaterial({ color: 0x7b8584, roughness: 0.47, metalness: 0.52 });
  const terracotta = new THREE.MeshStandardMaterial({ color: 0x9f6250, roughness: 0.94 });
  const paleTrim = new THREE.MeshStandardMaterial({ color: 0xb5b0a4, roughness: 0.88 });
  const darkTile = new THREE.MeshStandardMaterial({ color: 0x4a4640, roughness: 0.88, side: THREE.DoubleSide });

  const library = new THREE.Group();
  library.name = '旗山校区 · 又玄图书馆';
  library.position.set(157.8, 0, 51);
  library.rotation.y = Math.atan2(0.28, 1);
  root.add(library);
  for (const side of [-1, 1]) {
    const x = side * 33.7;
    const canopy = box(library, roof, [24.7, 0.34, 24.5], [x + side * 0.6, 23.6, 16.8]);
    canopy.rotation.z = side * 0.155;
    const trim = box(library, paleTrim, [24.8, 0.69, 0.26], [x + side * 0.6, 23.47, 29.08]);
    trim.rotation.z = canopy.rotation.z;
    for (let column = 0; column < 5; column++) {
      const position = (column - 2) * 3.95;
      const rise = side * position * 0.155;
      box(library, paleTrim, [0.48, 3.1 + rise, 0.60], [x + position, 21.84 + rise / 2, 25.9]);
    }
    for (let bar = 0; bar < 6; bar++) {
      box(library, rails, [19, 0.085, 0.21], [x, 21.04 + bar * 0.33, 25.99]);
    }
    const finX = x - side * 4.65;
    box(library, terracotta, [5.15, 17.8, 0.26], [x + side * 4.1, 10.32, 27.14]);
    box(library, glass, [6.8, 17.45, 0.30], [finX, 10.4, 27.16]);
    for (let i = 0; i < 13; i++) {
      box(library, rails, [7, 0.115, 0.38], [finX, 2.35 + i * 1.26, 27.43]);
    }
  }
  const gallery = new THREE.Group();
  gallery.position.set(0, 0, 15.8);
  library.add(gallery);
  for (let bay = -7; bay <= 7; bay++) {
    const position = bay * 2.49;
    const curve = 4.7 - (position / 17.45) ** 2 * 4.7;
    const segment = box(gallery, glass, [2.59, 5.4, 0.29], [position, 4.9, curve]);
    segment.rotation.y = Math.atan2(position * 9.4, 17.45 ** 2);
    box(gallery, rails, [0.19, 5.6, 0.25], [position + 1.24, 4.92, curve + 0.26]);
    const sill = box(gallery, roof, [2.7, 0.26, 1.2], [position, 7.72, curve]);
    sill.rotation.y = segment.rotation.y;
    for (let slat = 0; slat < 10; slat++) {
      const louvre = box(gallery, rails, [2.62, 0.13, 0.38], [position, 3.35 + slat * 0.42, curve + 0.31]);
      louvre.rotation.y = segment.rotation.y;
    }
  }
  for (let step = 0; step < 11; step++) {
    box(library, stone, [40 - step * 0.25, 0.16 * (step + 1), 0.66], [0, (step + 1) * 0.08, 31.0 - step * 0.65]);
  }
  for (const side of [-1, 1]) {
    box(library, paleTrim, [6.3, 0.42, 11.6], [side * 22.7, 0.28, 27.7]);
    box(library, new THREE.MeshStandardMaterial({ color: 0x536d35, roughness: 1 }), [5.9, 0.35, 11.1], [side * 22.7, 0.63, 27.7]);
  }
  const libraryLabel = label('圖書館', '#286697', false);
  libraryLabel.position.set(-37.8, 11.6, 27.34);
  library.add(libraryLabel);
  const entranceLabel = label('又玄图书馆', '#e3d5a5', true);
  entranceLabel.scale.setScalar(0.52);
  entranceLabel.position.set(0, 8.44, 21.0);
  library.add(entranceLabel);
  mergeDetails(library);

  const hexi = new THREE.Group();
  hexi.name = '河西校区 · 协和学院行政楼';
  hexi.position.set(-459.4, 0, 546.8);
  hexi.rotation.y = 0.284;
  root.add(hexi);
  box(hexi, paleTrim, [52, 1.04, 13.2], [0, 14.55, 3.35]);
  for (const side of [-1, 1]) {
    const sloping = box(hexi, darkTile, [49, 0.30, 7.54], [0, 15.52, 3.3 + side * 3.64]);
    sloping.rotation.x = side * 0.207;
    box(hexi, paleTrim, [50.2, 0.23, 0.30], [0, 14.73, 3.3 + side * 7.14]);
  }
  const hexiLabel = label('福建師範大學協和學院', '#a32831', true);
  hexiLabel.position.set(0, 17.52, 5.38);
  hexi.add(hexiLabel);
  for (let x = -17; x <= 17; x += 3.4) {
    box(hexi, concrete, [0.075, 2.8, 0.14], [x, 17.0, 5.29]);
  }
  for (let bay = -7; bay <= 7; bay++) {
    if (bay === 0) continue;
    for (let story = 0; story < 4; story++) {
      box(hexi, glass, [0.84, 1.26, 0.15], [bay * 3, 3.4 + story * 2.68, 11.25]);
    }
  }
  for (const side of [-1, 1]) {
    for (let story = 0; story < 3; story++) {
      const y = 2.1 + story * 3.14;
      box(hexi, paleTrim, [6.7, 0.19, 1.65], [side * 26, y, 9.9]);
      box(hexi, rails, [6.6, 0.09, 0.12], [side * 26, y + 0.92, 10.71]);
    }
  }
  mergeDetails(hexi);
  xieheDistrict(root);
  return root;
}
