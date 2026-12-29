import type { WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const root = import.meta.env.BASE_URL;
const pending = new Map<string, ReturnType<GLTFLoader['loadAsync']>>();

export function loadModel(renderer: WebGLRenderer, filename: string, compressed: boolean) {
  const cached = pending.get(filename);
  if (cached) return cached;
  const loader = new GLTFLoader();
  const ktx = compressed
    ? new KTX2Loader().setTranscoderPath(`${root}models/basis/`).setWorkerLimit(2).detectSupport(renderer)
    : undefined;
  if (ktx) loader.setKTX2Loader(ktx).setMeshoptDecoder(MeshoptDecoder);
  const result = loader.loadAsync(`${root}models/${filename}`).catch((error: unknown) => {
    pending.delete(filename);
    throw error;
  }).finally(() => ktx?.dispose());
  pending.set(filename, result);
  return result;
}
