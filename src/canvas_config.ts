import { Point, Size, Transform } from "./base";
import type { ImageLayerConfig } from "./image_layer";
import type { ParticleLayerConfig } from "./particle_layer";

export type CanvasLayerConfig = (ImageLayerConfig & {type: 'image'}) | (ParticleLayerConfig & {type: 'particle'});

export interface CanvasConfig {
  configType: 'build' | 'update' | 'interact';
  canvasSize?: Size;
  layers?: CanvasLayerConfig[];
  enableGizmo?: boolean;
  alignType?: 'center';
  viewportOffset?: Point;
  viewportScale?: number;
  pointerPosition?: Point;
  pointerDown?: boolean;
}

export interface WebMessageFromJs {
  eventType: 'scriptLoadFinish' | 'canvasLoadFinish' | 'layerTrans' | 'layerHover';
  layerId?: number;      // For layerHover and layerTrans
  transform?: Transform; // For layerTrans
  isFinish?: boolean;    // For layerTrans
  isHover?: boolean;     // For layerHover
}
