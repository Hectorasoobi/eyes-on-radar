// Model loading: plain .glb by id, and gzipped ship halves with a progress counter.
import { AnimationMixer, ImageLoader, LoopOnce } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder),
  base = import.meta.env.BASE_URL;
const cache = new Map();
export const mixers = new Set();
export const net = { done: 0, listeners: new Set() }; // bytes received
// School Wi-Fi drops files now and then: every download gets a few more chances before the game gives up.
const pause = (i) => Math.min(8000, 400 * i * i);
export async function persist(job, tries = 8) {
  for (let i = 1; ; i++) {
    try {
      return await job();
    } catch (e) {
      if (i >= tries || e.missing) throw e;
      console.info('download failed, trying again:', e.message);
      await new Promise((ok) => setTimeout(ok, pause(i)));
    }
  }
}
const ask = async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw Object.assign(new Error(`${r.status} ${url}`), { missing: r.status === 404 });
  return r;
};
export const get = (url) => persist(async () => (await ask(url)).arrayBuffer());
const plain = ImageLoader.prototype.load;
ImageLoader.prototype.load = function (url, ok, prog, err) {
  let n = 0;
  const go = () =>
    plain.call(this, n && !/^(blob|data):/.test(url) ? `${url}?try=${n}` : url, ok, prog, (e) =>
      ++n < 8 ? setTimeout(go, pause(n)) : err?.(e),
    );
  return go();
};
const bytes = (url, unzip) =>
  persist(async () => {
    let mine = 0;
    try {
      let s = (await ask(url)).body.pipeThrough(
        new TransformStream({
          transform(c, k) {
            mine += c.byteLength;
            net.done += c.byteLength;
            for (const f of net.listeners) f(net.done);
            k.enqueue(c);
          },
        }),
      );
      if (unzip) s = s.pipeThrough(new DecompressionStream('gzip'));
      return await new Response(s).arrayBuffer();
    } catch (e) {
      net.done -= mine;
      throw e;
    }
  });
const parse = (b) => loader.parseAsync(b, base);
export const unzip = (file) => bytes(base + file, true);
export const loadPacked = async (id) => parse(await bytes(`${base}models/${id}.glz`, true));
const fetchModel = (id) => {
  if (!cache.has(id)) cache.set(id, bytes(`${base}models/${id}.glb`).then(parse));
  return cache.get(id);
};
export const preload = (...ids) => Promise.all(ids.map(fetchModel));
export const clipsFrom = async (id) => (await fetchModel(id)).animations;

// Returns { root, clips, play(name, {loop, clips, fade}) }. Every call gives an independent instance.
export async function spawn(id) {
  const gltf = await fetchModel(id),
    root = clone(gltf.scene);
  root.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
    if (o.isSkinnedMesh) o.frustumCulled = false;
  });
  const own = gltf.animations;
  let mixer, current;
  const play = (name, { loop = true, fade = 0.25, clips = own, speed = 1 } = {}) => {
    const clip = clips.find((c) => c.name === name);
    if (!clip) return null;
    if (!mixer) mixers.add((mixer = new AnimationMixer(root)));
    const a = mixer.clipAction(clip).reset();
    a.timeScale = speed;
    a.setLoop(loop ? 2201 : LoopOnce);
    a.clampWhenFinished = !loop;
    if (current && current !== a) {
      current.fadeOut(fade);
      a.fadeIn(fade);
    }
    a.play();
    return (current = a);
  };
  // People nobody can see stop moving; the pose is refreshed the moment they come back into view.
  const sleep = (x) => {
    if (!mixer) return;
    if (x) mixers.delete(mixer);
    else if (!mixers.has(mixer)) {
      mixers.add(mixer);
      mixer.update(1e-3);
    }
  };
  // A second clip on top of the running one, mixed by its weight (used for the small steps of a turn on the spot).
  const layer = (clip) => {
    if (!mixer) mixers.add((mixer = new AnimationMixer(root)));
    return mixer.clipAction(clip);
  };
  return {
    root,
    clips: own,
    play,
    layer,
    sleep,
    dispose() {
      if (mixer) mixers.delete(mixer);
      root.removeFromParent();
    },
  };
}
