import type { EventEmitter } from 'eventemitter3';
import type * as PIXI from 'pixi.js';
import type { Texture } from './base';
import type { WebMessageFromJs } from './canvas_config';

/**
 * The host owns the texture source. Each successful acquire adds one reference,
 * even when a background preload and a layer share the same texture. Only the
 * last release may destroy it. The renderer awaits baseTexture.resource.load()
 * for backgrounds. Disposal can release a still-loading background.
 */
export interface TextureProvider {
  acquire(texture: Texture): PIXI.Texture;
  release(texture: PIXI.Texture): void;
}

export interface CanvasContext {
  readonly editable: boolean;
  readonly textures: TextureProvider;
  readonly events: EventEmitter;
  readonly onEvent: (event: WebMessageFromJs) => void;
}
