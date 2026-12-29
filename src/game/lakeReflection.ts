import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const shader = {
  name: 'Campus lake reflection',
  uniforms: {
    color: { value: new THREE.Color() },
    tDiffuse: { value: null },
    textureMatrix: { value: new THREE.Matrix4() },
    time: { value: 0 },
    night: { value: 0 },
  },
  vertexShader: `
    uniform mat4 textureMatrix;
    varying vec4 projected;
    varying vec3 worldPoint;
    void main() {
      worldPoint = (modelMatrix * vec4(position, 1.0)).xyz;
      projected = textureMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * viewMatrix * vec4(worldPoint, 1.0);
    }
  `,
  fragmentShader: `
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform float time;
    uniform float night;
    varying vec4 projected;
    varying vec3 worldPoint;
    void main() {
      vec2 m = worldPoint.xz;
      vec2 wave = vec2(
        sin(m.y * 1.7 + m.x * 0.56 + time * 1.24) + 0.55 * sin(m.y * 3.2 - time * 1.35),
        sin(m.x * 2.26 - m.y * 0.68 + time * 1.53) + 0.5 * cos(m.y * 4.2 + time)
      );
      vec3 view = normalize(cameraPosition - worldPoint);
      float reflected = 0.22 + 0.61 * pow(1.0 - clamp(view.y, 0.0, 1.0), 3.5);
      vec2 uv = projected.xy / projected.w;
      uv += wave * (vec2(0.0016, 0.0024) + (1.0 - view.y) * 0.0017);
      uv = clamp(uv, 0.001, 0.999);
      vec3 bounce = texture2D(tDiffuse, uv).rgb;
      vec3 water = color * mix(1.0, 0.19, night) * (1.0 + wave.x * 0.043 + wave.y * 0.027);
      gl_FragColor = vec4(mix(water, bounce * vec3(0.76, 0.89, 0.91), reflected), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
};

export function makeLakeReflection(meshes: THREE.Mesh[]) {
  const parts = meshes.map((mesh) => mesh.geometry.clone().rotateX(Math.PI / 2));
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  const reflection = new Reflector(geometry, {
    shader,
    color: 0x416554,
    clipBias: 0.0018,
    textureWidth: 768,
    textureHeight: 448,
    multisample: 0,
  });
  reflection.rotation.x = -Math.PI / 2;
  const material = reflection.material as THREE.ShaderMaterial;
  material.side = THREE.DoubleSide;
  const render = reflection.onBeforeRender;
  let samples = 0;
  reflection.onBeforeRender = (renderer, scene, camera, geometry, material, group) => {
    if (samples++ % 2 !== 0) return;
    render.call(reflection, renderer, scene, camera, geometry, material, group);
  };
  return reflection;
}
