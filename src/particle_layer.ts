//@ts-check
import { BehaviorEntry, Emitter, EmitterConfigV3 } from '@pixi/particle-emitter';
import * as PIXI from 'pixi.js';
import { Point, Range, Size, Texture, TimeValueList, kYDir } from './base';
import { BaseLayer, BaseLayerConfig } from './base_layer';
import type { CanvasContext } from './host';

interface SpawnBehavior {
  type: 'point' | 'rect' | 'torus';
  start?: Range;
  size?: Size;
  radius?: Range;
}

interface TextureBehavior {
  type: 'ordered' | 'random';
  textures?: Texture[];
}

interface MoveBehavior {
  type: 'accel' | 'path';
  start?: Range;
  accel?: Point;
  pathX?: string;
  pathY?: string;
  speedList?: TimeValueList;
  minMult?: number;
}

interface RotationBehavior {
  type: 'common' | 'motion';
  speed?: Range;
  accel?: number;
}

interface ScaleBehavior {
  type: 'static' | 'common';
  scale?: Range;
  scaleList?: TimeValueList;
  minMult?: number;
}

interface AlphaBehavior {
  type: 'static' | 'common';
  alpha?: number;
  alphaList?: TimeValueList;
}

interface ColorBehavior {
  type: 'static' | 'common';
  color?: string;
  colorList?: TimeValueList;
}

interface TailingBehavior {
  type: 'common' | 'speed';
  duration?: Range;
  segmentCount?: number;
  scale?: number;
}

export interface ParticleLayerConfig extends BaseLayerConfig {
  lifetime?: Range,
  spawnChance?: number,
  particlesPerWave?: number,
  frequency?: number,
  maxParticles?: number,
  spawnBehavior?: SpawnBehavior;
  textureBehavior?: TextureBehavior;
  moveBehavior?: MoveBehavior;
  rotationBehavior?: RotationBehavior;
  scaleBehavior?: ScaleBehavior;
  alphaBehavior?: AlphaBehavior;
  colorBehavior?: ColorBehavior;
  tailingBehavior?: TailingBehavior;
}

export class ParticleLayer extends BaseLayer {
  private container: PIXI.Container;
  private emitter: Emitter | null = null;
  private configString: string = '';
  private spawnBehavior: SpawnBehavior = { type: 'point' };
  private textures: PIXI.Texture[] = [];

  public constructor(id: number, stage: PIXI.Container, context: CanvasContext) {
    super(id, stage, context);
    this.container = new PIXI.Container();
    this.root.addChild(this.container);
  }

  public destroy() {
    this.releaseEmitter();
    this.container.destroy();
    super.destroy();
  }

  public updateConfig(config: ParticleLayerConfig) {
    super.updateConfig(config);

    const configString = JSON.stringify(config, (key: string, value: any) => {
      if (key == 'transform' || key == 'enableGizmo') return undefined;
      return value;
    });
    if (this.configString == configString) {
      return;
    }
    const newTextures: PIXI.Texture[] = [];
    const behaviors: BehaviorEntry[] = [];
    if (config.spawnBehavior != undefined) {
      switch (config.spawnBehavior.type) {
        case 'point':
          behaviors.push({
            type: 'spawnPoint',
            config: {},
          });
          break;
        case 'rect':
          behaviors.push({
            type: 'spawnShape',
            config: {
              type: 'rect',
              data: {
                w: config.spawnBehavior.size!.width,
                h: config.spawnBehavior.size!.height,
                x: -config.spawnBehavior.size!.width / 2,
                y: -config.spawnBehavior.size!.height / 2,
                rotation: false,
              },
            }
          });
          break;
        case 'torus':
          behaviors.push({
            type: 'spawnShape',
            config: {
              type: 'torus',
              data: {
                radius: config.spawnBehavior.radius!.max!,
                innerRadius: config.spawnBehavior.radius!.min,
                x: 0,
                y: 0,
                rotation: false,
              },
            }
          });
          break;
      }
      const start = this.toRandNumber(config.spawnBehavior.start!);
      if (config.rotationBehavior != undefined && config.rotationBehavior.type == 'common') {
        const speed = this.toRandNumber(config.rotationBehavior.speed!);
        behaviors.push({
          type: 'rotation',
          config: {
            minStart: kYDir > 0 ? start.min : - start.max,
            maxStart: kYDir > 0 ? start.max : - start.min,
            minSpeed: kYDir > 0 ? speed.min : -speed.max,
            maxSpeed: kYDir > 0 ? speed.max : - speed.min,
            accel: kYDir * config.rotationBehavior.accel!,
          }
        });
      } else {
        behaviors.push({
          type: 'rotationStatic',
          config: {
            min: kYDir > 0 ? start.min : - start.max,
            max: kYDir > 0 ? start.max : - start.min,
          }
        });
      }
    }
    if (config.textureBehavior != undefined) {
      switch (config.textureBehavior.type) {
        case 'ordered':
          behaviors.push({
            type: 'textureOrdered',
            config: { textures: newTextures }
          });
          break;
        case 'random':
          behaviors.push({
            type: 'textureRandom',
            config: { textures: newTextures }
          });
      }
    }
    if (config.moveBehavior != undefined) {
      const rotate =
        config.rotationBehavior != undefined && config.rotationBehavior.type == 'motion';
      switch (config.moveBehavior.type) {
        case 'accel':
          const start = this.toRandNumber(config.moveBehavior.start!);
          behaviors.push({
            type: 'moveAcceleration',
            config: {
              accel: this.toPoint(config.moveBehavior.accel!),
              minStart: start.min,
              maxStart: start.max,
              rotate: rotate,
            },
          });
          break;
        case 'path':
          behaviors.push({
            type: 'extensionMovePath',
            config: {
              pathX: config.moveBehavior.pathX!,
              pathY: config.moveBehavior.pathY!,
              speed: this.toValueList(config.moveBehavior.speedList!),
              minMult: config.moveBehavior.minMult!,
              rotate: rotate,
            },
          });
          break;
      }
    }
    if (config.scaleBehavior != undefined) {
      switch (config.scaleBehavior.type) {
        case 'static':
          behaviors.push({
            type: 'scaleStatic',
            config: this.toRandNumber(config.scaleBehavior.scale!),
          });
          break;
        case 'common':
          behaviors.push({
            type: 'scale',
            config: {
              scale: this.toValueList(config.scaleBehavior.scaleList!),
              minMult: config.scaleBehavior.minMult,
            },
          });
          break;
      }
    }
    if (config.alphaBehavior != undefined) {
      switch (config.alphaBehavior.type) {
        case 'static':
          behaviors.push({
            type: 'alphaStatic',
            config: {
              alpha: config.alphaBehavior.alpha!,
            },
          });
          break;
        case 'common':
          behaviors.push({
            type: 'alpha',
            config: {
              alpha: this.toValueList(config.alphaBehavior.alphaList!),
            },
          });
          break;
      }
    }
    if (config.colorBehavior != undefined) {
      switch (config.colorBehavior.type) {
        case 'static':
          behaviors.push({
            type: 'colorStatic',
            config: {
              color: config.colorBehavior.color!,
            },
          });
          break;
        case 'common':
          behaviors.push({
            type: 'color',
            config: {
              color: this.toValueList(config.colorBehavior.colorList!),
            },
          });
          break;
      }
    }
    if (config.tailingBehavior != undefined) {
      switch (config.tailingBehavior.type) {
        case 'common':
          const duration = this.toRandNumber(config.tailingBehavior.duration!);
          behaviors.push({
            type: 'tailing',
            config: {
              minDuration: duration.min,
              maxDuration: duration.max,
              segmentCount: config.tailingBehavior.segmentCount!,
            }
          });
          break;
        case 'speed':
          behaviors.push({
            type: 'tailingBySpeed',
            config: {
              scale: config.tailingBehavior.scale!,
            }
          });
          break;
      }
    }

    const emitterConfig: EmitterConfigV3 = {
      // Match LayerConfig.particle when a host omits the lifetime.
      lifetime: this.toRandNumber(config.lifetime ?? {min: 5}),
      spawnChance: config.spawnChance,
      particlesPerWave: config.particlesPerWave,
      frequency: config.frequency!,
      maxParticles: config.maxParticles,
      pos: { x: 0, y: 0 },
      behaviors: behaviors,
    };
    let emitter: Emitter;
    try {
      for (const texture of config.textureBehavior?.textures ?? []) {
        newTextures.push(this.context.textures.acquire(texture));
      }
      // Pixi subscribes to the shared ticker before constructing behaviors if
      // autoUpdate is set. Subscribe only after every behavior has succeeded.
      emitter = new Emitter(this.container, emitterConfig);
    } catch (error) {
      // Any provider or behavior can fail. Release only this attempt's references.
      newTextures.forEach(texture => this.context.textures.release(texture));
      throw error;
    }

    this.releaseEmitter();
    this.textures = newTextures;
    this.emitter = emitter;
    emitter.autoUpdate = true;
    this.configString = configString;
    if (config.spawnBehavior) {
      this.spawnBehavior = config.spawnBehavior;
      this.updateGizmo();
    }
  }

  private releaseEmitter() {
    this.emitter?.destroy();
    this.textures.forEach(texture => this.context.textures.release(texture));
  }

  private toPoint(point: Point) {
    return new PIXI.Point(point.x, kYDir * point.y);
  }

  private toRandNumber(range: Range) {
    return { min: range.min, max: range.max == undefined ? range.min : range.max };
  }

  private toValueList(list: TimeValueList) {
    // For unknown reason, the size of ValueList must be no less than 3
    if (list.list.length == 2) {
      list = { ...list, list: [...list.list, list.list[1]] };
    }
    return list;
  }

  /* ========================================= Editor ========================================= */
  private gizmoType: 'point' | 'rect' | 'torus' | null = null;
  private gizmoWidth: number = 0;
  private gizmoHeight: number = 0;
  private gizmoInnerRadius: number = 0;
  private gizmoOuterRadius: number = 0;

  protected updateGizmo() {
    if (!super.updateGizmo()) {
      return false;
    }
    if (this.spawnBehavior.type == 'point') {
      if (this.gizmoType != 'point') {
        this.removeSpawnGizmo();
      }
    }
    if (this.spawnBehavior.type == 'rect') {
      const newSize = this.spawnBehavior.size!;
      if (this.gizmoType != 'rect' || newSize.width != this.gizmoWidth ||
        newSize.height != this.gizmoHeight) {
        this.removeSpawnGizmo();
        this.addRectGizmo(newSize.width, newSize.height);
      }
    }
    if (this.spawnBehavior.type == 'torus') {
      const newRadius = this.spawnBehavior.radius!;
      if (this.gizmoType != 'torus' || newRadius.min != this.gizmoInnerRadius ||
        newRadius.max! != this.gizmoOuterRadius) {
        this.removeSpawnGizmo();
        this.addTorusGizmo(newRadius.min, newRadius.max!);
      }
    }
    return true;
  }

  protected removeGizmo() {
    this.removeSpawnGizmo();
    super.removeGizmo();
  }

  private addTorusGizmo(innerRadius: number, outerRadius: number) {
    this.gizmoType = 'torus';
    this.gizmoInnerRadius = innerRadius;
    this.gizmoOuterRadius = outerRadius;
    const torus = new PIXI.Graphics();
    torus.name = 'spawn';
    torus.zIndex = 0;
    torus.lineStyle(4, 0x00CCCC, 0.6, 1);
    torus.drawCircle(0, 0, this.gizmoInnerRadius);
    torus.lineStyle(4, 0x00CC00, 0.6, 1);
    torus.drawCircle(0, 0, this.gizmoOuterRadius);
    this.root.addChild(torus);
  }

  private addRectGizmo(width: number, height: number) {
    this.gizmoType = 'rect';
    this.gizmoWidth = width;
    this.gizmoHeight = height;
    const rect = new PIXI.Graphics();
    rect.name = 'spawn';
    rect.zIndex = 0;
    rect.lineStyle(4, 0x00CC00, 0.6, 1);
    rect.drawRect(-this.gizmoWidth / 2, -this.gizmoHeight / 2, this.gizmoWidth, this.gizmoHeight);
    this.root.addChild(rect);
  }

  private removeSpawnGizmo() {
    const spawn = this.root.getChildByName('spawn');
    spawn?.destroy();
    this.gizmoType = null;
    this.gizmoWidth = this.gizmoHeight = 0;
    this.gizmoInnerRadius = this.gizmoOuterRadius = 0;
  }
}
