import { Emitter } from '@pixi/particle-emitter';
import { EventEmitter } from 'eventemitter3';
import * as PIXI from 'pixi.js';
import { Canvas } from './canvas';
import type { CanvasConfig, WebMessageFromJs } from './canvas_config';
import { ExtensionPathBehavior, TailingBehavior, TailingBySpeedBehavior } from './custom_behaviors';
import type { CanvasContext, TextureProvider } from './host';
import { Viewport } from './viewport';

export type { Point, Size, Transform, Texture } from './base';
export type { CanvasConfig, CanvasLayerConfig, WebMessageFromJs } from './canvas_config';
export type { ImageLayerConfig } from './image_layer';
export type { ParticleLayerConfig } from './particle_layer';
export type { TextureProvider } from './host';

Emitter.registerBehavior(TailingBehavior);
Emitter.registerBehavior(TailingBySpeedBehavior);
Emitter.registerBehavior(ExtensionPathBehavior);

export interface CanvasRendererOptions {
  element: HTMLElement;
  textures: TextureProvider;
  onEvent?: (event: WebMessageFromJs) => void;
  width?: number;
  height?: number;
  resolution?: number;
  getResolution?: () => number;
  /** The native editor opts in; browser readers are read-only by default. */
  editable?: boolean;
}

/** A renderer instance has its own scene, viewport, event listeners and texture references. */
export function createCanvasRenderer(options: CanvasRendererOptions) {
  const context: CanvasContext = {
    editable: options.editable === true,
    textures: options.textures,
    events: new EventEmitter(),
    onEvent: options.onEvent ?? (() => {}),
  };
  let width = Math.max(1, options.width ?? options.element.clientWidth);
  let height = Math.max(1, options.height ?? options.element.clientHeight);
  const app = new PIXI.Application({
    width,
    height,
    backgroundAlpha: 0,
    antialias: true,
    resolution: options.resolution ?? 1,
    autoDensity: true,
  });
  options.element.appendChild(app.view as HTMLCanvasElement);
  const canvas = new Canvas(app.stage, context);
  const viewport = new Viewport(app.stage, canvas, context, {width, height});
  let disposed = false;
  let revision = 0;
  const backgrounds = new Set<{texture: PIXI.Texture}>();

  function resize(newWidth: number, newHeight: number, resolution?: number) {
    if (disposed || newWidth <= 0 || newHeight <= 0) return;
    width = newWidth;
    height = newHeight;
    if (resolution !== undefined) app.renderer.resolution = resolution;
    app.renderer.resize(width, height);
    viewport.resize({width, height});
  }

  const { getResolution } = options;
  if (getResolution) {
    app.ticker.add(() => {
      const resolution = getResolution();
      if (app.renderer.resolution !== resolution) resize(width, height, resolution);
    });
  }

  function releaseBackground(background: {texture: PIXI.Texture}) {
    if (backgrounds.delete(background)) context.textures.release(background.texture);
  }

  /**
   * Only the latest build or update emits canvasLoadFinish. A superseded
   * background never replaces the current layers, and load errors still reject
   * apply. A failure during layer updates may leave a partial scene for retry.
   */
  async function apply(config: CanvasConfig) {
    if (disposed) return;
    viewport.updateConfig(config);
    if (config.configType === 'interact') return;

    const current = ++revision;
    // Wait for the background to load to avoid flickering. Each pending apply owns its reference.
    const image = config.layers?.find(layer => layer.type === 'image' && layer.isBackground && layer.texture);
    const background = image?.type === 'image' && image.texture
      ? {texture: context.textures.acquire(image.texture)} : undefined;
    if (background) backgrounds.add(background);
    try {
      if (background) await background.texture.baseTexture.resource.load();
      if (disposed || current !== revision) return;
      canvas.updateConfig(config);
      if (config.alignType) viewport.alignCanvas(config.alignType);
      context.onEvent({eventType: 'canvasLoadFinish'});
    } finally {
      if (background) releaseBackground(background);
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    canvas.destroy();
    for (const background of backgrounds) releaseBackground(background);
    context.events.removeAllListeners();
    app.destroy(true, {children: true});
  }

  return {apply, resize, dispose};
}
