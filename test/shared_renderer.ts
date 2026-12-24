import * as PIXI from 'pixi.js';
import { createCanvasRenderer, type CanvasConfig, type Texture, type TextureProvider } from '../src/index';
import action0 from './fixtures/native_canvas/canvas-action-0.json';
import action1 from './fixtures/native_canvas/canvas-action-1.json';
import action2 from './fixtures/native_canvas/canvas-action-2.json';

class FixtureTextures implements TextureProvider {
  private readonly entries = new Map<string, {texture: PIXI.Texture; count: number}>();
  constructor(private readonly sources?: ReadonlyMap<string, HTMLImageElement>) {}
  rejectId?: string;
  acquire({id, size}: Texture): PIXI.Texture {
    if (id === this.rejectId) throw new Error('Rejected fixture texture');
    const key = `${id}:${size.width}x${size.height}`;
    let entry = this.entries.get(key);
    if (!entry) {
      let image: HTMLImageElement | HTMLCanvasElement | undefined = this.sources?.get(id);
      if (this.sources && !image) throw new Error('Missing native fixture image');
      if (!image) {
        image = document.createElement('canvas');
        image.width = size.width;
        image.height = size.height;
        const context = image.getContext('2d')!;
        context.fillStyle = id;
        context.fillRect(0, 0, size.width, size.height);
      }
      entry = {texture: new PIXI.Texture(PIXI.BaseTexture.from(image)), count: 0};
      this.entries.set(key, entry);
    }
    entry.count++;
    return entry.texture;
  }
  release(texture: PIXI.Texture) {
    for (const [id, entry] of this.entries) {
      if (entry.texture !== texture) continue;
      if (--entry.count === 0) {
        texture.destroy(true);
        this.entries.delete(id);
      }
      return;
    }
    throw new Error('Released an unowned texture');
  }
  get remaining() { return this.entries.size; }
}

const assert = (condition: unknown, message: string) => { if (!condition) throw new Error(message); };
const size = {width: 64, height: 64};
const texture = (id: string, width: number, height: number) => ({id, size: {width, height}});
const transform = (x: number, y: number) => ({position: {x, y}, scale: {x: 1, y: 1}, rotation: 0});
const configuration = (background: string, overlay: string, configType: 'build' | 'update' = 'build'): CanvasConfig => ({
  configType, canvasSize: size, alignType: 'center', enableGizmo: false,
  layers: [
    {type: 'image', id: 0, isBackground: true, texture: texture(background, 64, 64)},
    {type: 'image', id: 1, texture: texture(overlay, 16, 16), transform: transform(32, 32)},
    {type: 'particle', id: 2, transform: transform(16, 16), lifetime: {min: 1},
      spawnChance: 1, particlesPerWave: 1, frequency: 0.02, maxParticles: 10,
      spawnBehavior: {type: 'point', start: {min: 0}},
      textureBehavior: {type: 'ordered', textures: [texture('#00ff00', 8, 8)]},
      moveBehavior: configType === 'build' ? {type: 'accel', start: {min: 0}, accel: {x: 0, y: 0}} :
        {type: 'path', pathX: 'sin(t)*0', pathY: 'cos(t)*0', minMult: 1,
          speedList: {list: [{time: 0, value: 1}, {time: 1, value: 1}], isStepped: false}},
      scaleBehavior: {type: 'static', scale: {min: 1}}},
  ],
});

async function pixel(element: HTMLElement, x: number, y: number, expected: [number, number, number]) {
  const canvas = element.querySelector('canvas')!;
  const sample = document.createElement('canvas');
  sample.width = sample.height = 1;
  const context = sample.getContext('2d', {willReadFrequently: true})!;
  context.globalCompositeOperation = 'copy';
  let actual = '';
  for (let attempt = 0; attempt < 60; attempt++) {
    await new Promise(requestAnimationFrame);
    context.drawImage(canvas, x, y, 1, 1, 0, 0, 1, 1);
    const rgba = context.getImageData(0, 0, 1, 1).data;
    if (rgba[3] === 255 && expected.every((value, index) => Math.abs(rgba[index] - value) < 5)) return;
    actual = rgba.join(',');
  }
  throw new Error(`${element.id} pixel ${x},${y}: ${actual} never matched ${expected.join(',')}`);
}

async function nativeFixture(element: HTMLElement) {
  const sources = new Map<string, HTMLImageElement>();
  for (const [id, path] of [
    ['background-0', new URL('./fixtures/native_canvas/red-bg.png', import.meta.url)],
    ['background-1', new URL('./fixtures/native_canvas/yellow-bg.png', import.meta.url)],
    ['texture-0', new URL('./fixtures/native_canvas/blue-overlay.png', import.meta.url)],
    ['texture-1', new URL('./fixtures/native_canvas/green-overlay.png', import.meta.url)],
    ['texture-2', new URL('./fixtures/native_canvas/particle-dot.png', import.meta.url)],
  ] as const) {
    const image = new Image();
    image.src = path.href;
    await image.decode();
    sources.set(id, image);
  }
  const textures = new FixtureTextures(sources);
  const renderer = createCanvasRenderer({element, textures, ...size});
  try {
    await renderer.apply(action0 as unknown as CanvasConfig);
    await pixel(element, 4, 4, [240, 25, 40]);
    await pixel(element, 26, 32, [20, 60, 230]);
    await pixel(element, 34, 32, [25, 225, 65]);
    await pixel(element, 19, 32, [240, 25, 40]);
    await renderer.apply(action1 as unknown as CanvasConfig);
    await pixel(element, 4, 4, [230, 200, 30]);
    await pixel(element, 34, 32, [20, 60, 230]);
    await pixel(element, 19, 32, [230, 200, 30]);
    await renderer.apply(action2 as unknown as CanvasConfig);
    await pixel(element, 12, 52, [255, 255, 255]);
  } finally { renderer.dispose(); }
  assert(textures.remaining === 0, 'Native actions must release their textures');
}

async function rejectedParticleTexture(element: HTMLElement) {
  const textures = new FixtureTextures();
  const renderer = createCanvasRenderer({element, textures, ...size});
  const config = configuration('#ff0000', '#0000ff', 'update');
  const particle = config.layers!.find(layer => layer.type === 'particle')!;
  if (particle.type !== 'particle') throw new Error('Missing fixture particle');
  particle.textureBehavior!.textures = [texture('#00ff00', 8, 8), texture('#ffff00', 8, 8)];
  config.layers = [particle];

  try {
    textures.rejectId = '#ffff00';
    let rejected = false;
    try {
      await renderer.apply(config);
    } catch (error) {
      if (!(error instanceof Error) || error.message !== 'Rejected fixture texture') throw error;
      rejected = true;
    }
    assert(rejected, 'Expected second particle texture to be rejected');
    assert(textures.remaining === 0, 'Rejected particle update must release its first texture');

    textures.rejectId = undefined;
    await renderer.apply(config);
    assert(textures.remaining === 2, 'Identical update must retry both particle textures');
    await renderer.apply(config);
    assert(textures.remaining === 2, 'Identical successful update must retain exactly its two textures');
  } finally { renderer.dispose(); }
  assert(textures.remaining === 0, 'Retried particle must release both textures on disposal');
}

async function run() {
  const first = document.getElementById('first')!;
  const second = document.getElementById('second')!;
  const a = new FixtureTextures();
  const b = new FixtureTextures();
  const aEvents: string[] = [];
  const bEvents: string[] = [];
  const one = createCanvasRenderer({element: first, textures: a, ...size, editable: true, onEvent: event => aEvents.push(event.eventType)});
  const two = createCanvasRenderer({element: second, textures: b, ...size, onEvent: event => bEvents.push(event.eventType)});
  try {
    await Promise.all([one.apply(configuration('#ff0000', '#0000ff')), two.apply(configuration('#0000ff', '#ff0000'))]);
    await pixel(first, 3, 3, [255, 0, 0]);
    await pixel(first, 32, 32, [0, 0, 255]);
    await pixel(first, 16, 48, [0, 255, 0]);
    await pixel(second, 3, 3, [0, 0, 255]);
    await one.apply(configuration('#0000ff', '#ff0000', 'update'));
    await pixel(first, 3, 3, [0, 0, 255]);
    await pixel(first, 32, 32, [255, 0, 0]);
    await pixel(first, 16, 48, [0, 255, 0]);
    await pixel(second, 32, 32, [255, 0, 0]);
    assert(aEvents.join() === 'canvasLoadFinish,canvasLoadFinish' && bEvents.join() === 'canvasLoadFinish',
      'Renderer events must remain instance-local');
    one.resize(128, 64);
    await pixel(first, 35, 3, [0, 0, 255]);
    // The same layer and pointer input must leave the reader free of editing controls.
    one.resize(64, 64);
    const edited = configuration('#0000ff', '#ff0000', 'update');
    edited.enableGizmo = true;
    edited.layers![1].enableGizmo = true;
    await Promise.all([one.apply(edited), two.apply(edited)]);
    await pixel(first, 28, 36, [245, 132, 9]);
    await pixel(second, 28, 36, [255, 0, 0]);
    const hover: CanvasConfig = {configType: 'interact', pointerPosition: {x: 28, y: 36}, pointerDown: false};
    await Promise.all([one.apply(hover), two.apply(hover)]);
    assert(aEvents.includes('layerHover') && !bEvents.includes('layerHover'), 'Only the editor can hover a gizmo');
  } finally {
    one.dispose();
    two.dispose();
    // A queued host resize can still arrive after unmount.
    one.resize(64, 64);
    one.dispose();
  }
  assert(a.remaining === 0 && b.remaining === 0, 'All texture references must be released');
  assert(!first.querySelector('canvas') && !second.querySelector('canvas'), 'Disposed renderer must remove its canvas');
  const third = createCanvasRenderer({element: first, textures: a, ...size});
  await third.apply(configuration('#ff0000', '#0000ff'));
  await pixel(first, 3, 3, [255, 0, 0]);
  third.dispose();
  assert(a.remaining === 0, 'Remount must not retain a previous renderer texture');
  await nativeFixture(first);
  await rejectedParticleTexture(first);
}

run().then(() => {document.getElementById('result')!.textContent = 'PASS';}, error => {
  document.getElementById('result')!.textContent = 'FAIL: ' + String(error);
  console.error(error);
});
