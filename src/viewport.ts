//@ts-check
import * as PIXI from 'pixi.js';
import { Size, kYDir } from './base';
import { Canvas } from './canvas';
import type { CanvasConfig } from './canvas_config';
import type { CanvasContext } from './host';

export class Viewport {
  private alignType: 'uninited' | 'center' = 'uninited';
  private alignScale: number = 1;
  private viewportOffset: PIXI.Point = new PIXI.Point(0, 0);
  private viewportScale: number = 1;
  private prePointerPosition: PIXI.Point = new PIXI.Point(0, 0);

  public constructor(
    private readonly stage: PIXI.Container,
    private readonly canvas: Canvas,
    private readonly context: CanvasContext,
    private size: Size,
  ) {}

  public updateConfig(config: CanvasConfig) {
    if (config.viewportScale != undefined) {
      this.viewportScale = config.viewportScale;
      this.updateScale();
    }
    if (config.viewportOffset != undefined) {
      this.viewportOffset =
        new PIXI.Point(config.viewportOffset.x, config.viewportOffset.y);
      this.updatePosition();
    }
    if (this.context.editable && config.configType === 'interact' && config.pointerPosition != undefined) {
      const position = new PIXI.Point(config.pointerPosition.x, config.pointerPosition.y);
      const movement = new PIXI.Point(
        position.x - this.prePointerPosition.x, position.y - this.prePointerPosition.y);
      this.prePointerPosition = position;
      this.context.events.emit('pointerEvent', position, movement, config.pointerDown ?? false);
    }
  }

  public resize(size: Size) {
    this.size = size;
    this.updateAlign();
  }

  public alignCanvas(alignType: 'center') {
    if (this.canvas.empty()) {
      console.error('Invalid canvas size: ', this.canvas);
      return;
    }
    this.alignType = alignType;
    this.updateAlign();
  }

  private updateAlign() {
    if (this.alignType == 'center') {
      const innerWidth = this.size.width;
      const innerHeight = this.size.height;
      const widthFactor = innerWidth / this.canvas.width;
      const heightFactor = innerHeight / this.canvas.height;
      this.alignScale = Math.min(widthFactor, heightFactor);

      const widthDelta = (innerWidth / this.alignScale - this.canvas.width) / 2;
      const heightDelta = (innerHeight / this.alignScale - this.canvas.height) / 2;
      this.stage.pivot.set(-widthDelta, (kYDir > 0 ? 0 : -this.canvas.height) - heightDelta);
    }
    this.updatePosition();
    this.updateScale();
  }

  private updatePosition() {
    this.stage.position.set(this.viewportOffset.x, this.viewportOffset.y);
  }

  private updateScale() {
    const scale = this.alignScale * this.viewportScale;
    this.stage.scale.set(scale);
    this.context.events.emit('scale', scale);
  }
}
