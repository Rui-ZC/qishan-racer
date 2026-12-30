import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import terrain from '../data/campus-terrain.json';
import { GROUND_H, GROUND_W } from '../data/maps';

let terrainRequest: Promise<ArrayBuffer> | undefined;

export async function makeCampusTerrain() {
  const url = `${import.meta.env.BASE_URL}maps/campus/terrain.bin`;
  terrainRequest ??= fetch(url).then((response) => {
    if (!response.ok) throw new Error(`校区高程读取失败 (${response.status})`);
    return response.arrayBuffer();
  }).catch((error: unknown) => {
    terrainRequest = undefined;
    throw error;
  });
  const data = new DataView(await terrainRequest);
  const { extent, segments, unitsPerMetre } = terrain;
  const geometry = new THREE.PlaneGeometry(extent * 2, extent * 2, segments, segments);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  const mix = THREE.MathUtils.smoothstep;
  const colors = new Float32Array(positions.count * 3);
  const low = new THREE.Color(0x899277);
  const forest = new THREE.Color(0x536e50);
  const rock = new THREE.Color(0x7d8266);
  const color = new THREE.Color();
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const z = positions.getZ(i);
    const height = data.getInt16(i * 2, true) / unitsPerMetre;
    const gap = Math.max(Math.abs(x) - GROUND_W / 2, Math.abs(z) - GROUND_H / 2);
    positions.setY(i, -1.1 + height * mix(gap, 15, 520));
    const mottling = Math.sin(x * 0.007 + Math.cos(z * 0.003) * 2.4) * Math.sin(z * 0.008 - x * 0.003);
    color.copy(low).lerp(forest, mix(height + mottling * 45, 0, 130));
    color.lerp(rock, mix(height + mottling * 58, 350, 720) * 0.48);
    color.multiplyScalar(0.94 + mottling * 0.09).toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
}

export async function loadCampusBuildings() {
  const { scene } = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}maps/campus/buildings.glb`);
  const materials = new Set<THREE.MeshStandardMaterial>();
  const textures = new Set<THREE.Texture>();
  scene.name = '旗山与河西校园原始建筑模型';
  scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.castShadow = true;
    object.receiveShadow = true;
    const list = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of list) {
      if (!(material instanceof THREE.MeshStandardMaterial) || materials.has(material)) continue;
      materials.add(material);
      material.envMapIntensity = 0.25;
      material.roughness = Math.max(material.roughness, 0.58);
      const roofTints: Record<string, number> = {
        tex_roofA: 0xb09d82,
        tex_roofN: 0xc2b395,
        tex_roofS: 0xb3a187,
      };
      const tint = roofTints[material.name];
      if (tint !== undefined) material.color.multiply(new THREE.Color(tint));
      if (material.name.includes('teach') || material.name.includes('office') || material.name.includes('library') || material.name.includes('main')) {
        material.color.multiply(new THREE.Color(0xd8b9a2));
      }
      if (/glass|window|curtain|reflect/i.test(material.name)) {
        material.color.lerp(new THREE.Color(0x5c8791), 0.38);
        material.roughness = 0.26;
        material.metalness = Math.max(material.metalness, 0.18);
        material.envMapIntensity = 0.52;
      }
      if (/wall|facade|brick|concrete/i.test(material.name)) {
        material.roughness = 0.82;
        material.envMapIntensity = 0.2;
      }
      material.userData.originalColor = material.color.clone();
      for (const texture of [material.map, material.emissiveMap]) {
        if (!texture) continue;
        texture.anisotropy = 8;
        textures.add(texture);
      }
    }
  });
  return { scene, materials, textures };
}
