import '@pixi/graphics-extras';
import * as PIXI from 'pixi.js';
import { Transform, kYDir } from './base';
import type { CanvasContext } from './host';

const pi2 = 2 * Math.PI;

export interface BaseLayerConfig {
  id: number;
  enableGizmo?: boolean;
  transform?: Transform;
}

interface Listener {
  obj: PIXI.Graphics;
  overCb: any;
  outCb: any;
  moveCb: any;
  upCb: any;
};

export class BaseLayer {
  public readonly id: number;
  public readonly root: PIXI.Container;
  protected stage: PIXI.Container;

  protected constructor(id: number, stage: PIXI.Container, protected readonly context: CanvasContext) {
    this.id = id;
    this.stage = stage;
    this.root = new PIXI.Container();
    this.root.name = 'layer';
  }

  public destroy() {
    this.enableGizmo = false;
    this.root.destroy();
  }

  public updateConfig(config: BaseLayerConfig) {
    if (this.context.editable && config.enableGizmo != undefined) {
      this.enableGizmo = config.enableGizmo;
    }
    if (config.transform?.position != undefined) {
      this.setPosition(new PIXI.Point(config.transform.position.x, config.transform.position.y));
    }
    if (config.transform?.scale != undefined) {
      this.setScale(new PIXI.Point(config.transform.scale.x, config.transform.scale.y));
    }
    if (config.transform?.rotation != undefined) {
      this.setRotation(config.transform.rotation);
    }
  }

  public setIndex(zIndex: number) {
    this.root.zIndex = zIndex;
  }

  private setPosition(position: PIXI.Point, isGizmo: boolean = false) {
    this.root.position.set(position.x, kYDir * position.y);
    this.updateGizmo();
    if (isGizmo) {
      this.emitTransform();
    }
  }

  private setScale(scale: PIXI.Point, isGizmo: boolean = false) {
    this.root.scale.set(scale.x, scale.y);
    this.updateGizmo();
    if (isGizmo) {
      this.emitTransform();
    }
  }

  private setRotation(rotation: number, isGizmo: boolean = false) {
    this.root.rotation = (kYDir * rotation) % pi2;
    if (this.root.rotation < 0) {
      this.root.rotation += pi2;
    }
    this.updateGizmo();
    if (isGizmo) {
      this.emitTransform();
    }
  }

  private emitTransform(finish = false) {
    this.context.onEvent({
      eventType: 'layerTrans',
      layerId: this.id,
      transform: {
        position: { x: this.root.position.x, y: kYDir * this.root.position.y },
        scale: { x: this.root.scale.x, y: this.root.scale.y },
        rotation: kYDir > 0 ? this.root.rotation : (pi2 - this.root.rotation) % pi2,
      },
      isFinish: finish,
    });
  }

  private emitHover(hover = false) {
    this.context.onEvent({
      eventType: 'layerHover',
      layerId: this.id,
      isHover: hover,
    });
  }

  /* ========================================= Editor ========================================= */
  protected gizmo: PIXI.Container | null = null;
  private internalEnableGizmo: boolean = false;
  private onScaleCallback: any = null;
  private onPointerEventCallback: any = null;
  private pointerListeners: Listener[] = [];

  private set enableGizmo(enable: boolean) {
    if (this.internalEnableGizmo != enable) {
      this.internalEnableGizmo = enable;
      if (enable) {
        this.addGizmo();
      } else {
        this.removeGizmo();
      }
    }
  }

  protected updateGizmo() {
    if (!this.internalEnableGizmo) {
      return false;
    }
    this.gizmo!.position = this.root.position;
    this.gizmo!.rotation = this.root.rotation;
    return true;
  }

  protected addGizmo() {
    this.gizmo = new PIXI.Container();
    this.gizmo.name = 'gizmoLayer';
    this.gizmo.zIndex = 10001;
    this.gizmo.sortableChildren = true;
    this.gizmo!.position = this.root.position;
    this.gizmo!.rotation = this.root.rotation;
    this.root.parent.addChild(this.gizmo);
    this.addTransformGizmo();
  }

  protected removeGizmo() {
    this.removeTransformGizmo();
    this.gizmo!.destroy({children: true});
    this.gizmo = null;
  }

  private addTransformGizmo() {
    const trans = new PIXI.Container();
    trans.name = 'transform';
    trans.zIndex = 1;
    trans.scale.set(1.0 / this.stage.scale.x);
    trans.alpha = 0.8;
    this.gizmo!.addChild(trans);

    this.onScaleCallback = (scale: number) => {
      trans.scale.set(1.0 / this.stage.scale.x);
    };
    this.context.events.on('scale', this.onScaleCallback);

    let curListener: Listener | null = null;
    let curDown: boolean = false;
    this.onPointerEventCallback = (position: PIXI.Point, movement: PIXI.Point, down: boolean) => {
      if (curListener != null && curDown) {
        if (down) {
          curListener.moveCb(position, movement);
          return;
        }
        curListener.upCb();
        curDown = false;
      }

      let hoverListener: Listener | null = null;
      for (let index = this.pointerListeners.length - 1; index >= 0; index--) {
        const listener = this.pointerListeners[index];
        if (listener.obj.containsPoint(position)) {
          hoverListener = listener;
          break;
        }
      }
      if (curListener != null && hoverListener != curListener) {
        curListener.outCb();
        curListener = null;
        curDown = false;
        this.emitHover(false);
      }
      if (curListener == null && hoverListener != null) {
        curListener = hoverListener;
        curListener.overCb();
        this.emitHover(true);
      }
      if (curListener != null && down) {
        curDown = true;
      }
    };
    this.context.events.on('pointerEvent', this.onPointerEventCallback);

    const selectedColor = 0xFFFF00;
    const xColor = 0xFB1A09;
    const yColor = 0x1DFF0A;
    const transColor = 0xFFFF00;
    const scaleColor = 0xF2A50B;
    const rotateColor = 0x1D00B2;

    // Rotate
    const drawRotate = (color: PIXI.ColorSource) => {
      rotate.clear();
      rotate.beginFill(color, 0.7);
      const startArc = kYDir > 0 ? Math.PI * 2 * 0.25 : 0;
      const endArc = kYDir > 0 ? Math.PI * 2 : Math.PI * 2 * 0.75;
      rotate.drawTorus!(0, 0, 46, 52, startArc, endArc);
      rotate.endFill();
    };
    const rotate = new PIXI.Graphics();
    rotate.eventMode = 'static';
    drawRotate(rotateColor);
    trans.addChild(rotate);

    this.pointerListeners.push({
      obj: rotate,
      overCb: () => drawRotate(selectedColor),
      outCb: () => drawRotate(rotateColor),
      moveCb: (position: PIXI.Point, movement: PIXI.Point) => {
        const offsetX = position.x - this.root.getGlobalPosition().x;
        const offsetY = position.y - this.root.getGlobalPosition().y;
        const curRotation = Math.atan2(offsetY, offsetX);
        const preRotation = Math.atan2(offsetY - movement.y, offsetX - movement.x);
        this.setRotation(kYDir * (this.root.rotation + curRotation - preRotation), true);
      },
      upCb: () => this.emitTransform(true)
    });

    // Trans All
    const drawTransAll = (color: PIXI.ColorSource, fillAlpha: number) => {
      transAll.clear();
      transAll.lineStyle(2, color);
      transAll.beginFill(color, fillAlpha);
      transAll.drawRect(0, kYDir > 0 ? 0 : -50, 50, 50);
      transAll.endFill();
    };
    const transAll = new PIXI.Graphics();
    transAll.eventMode = 'static';
    drawTransAll(transColor, 0.5);
    trans.addChild(transAll);

    this.pointerListeners.push({
      obj: transAll,
      overCb: () => drawTransAll(selectedColor, 1),
      outCb: () => drawTransAll(transColor, 0.5),
      moveCb: (position: PIXI.Point, movement: PIXI.Point) => {
        const newX = this.root.position.x + movement.x / this.stage.scale.x;
        const newY = this.root.position.y + movement.y / this.stage.scale.x;
        this.setPosition(new PIXI.Point(newX, kYDir * newY), true);
      },
      upCb: () => this.emitTransform(true)
    });

    // Trans X
    const drawTransX = (color: PIXI.ColorSource) => {
      const polygon = [70, -8, 70, 8, 100, 0];
      transX.clear();
      transX.beginFill(color);
      transX.drawRect(8, -2, 62, 4);
      transX.drawPolygon(polygon);
      transX.endFill();
    };
    const transX = new PIXI.Graphics();
    transX.eventMode = 'static';
    drawTransX(xColor);
    trans.addChild(transX);

    this.pointerListeners.push({
      obj: transX,
      overCb: () => drawTransX(selectedColor),
      outCb: () => drawTransX(xColor),
      moveCb: (position: PIXI.Point, movement: PIXI.Point) => {
        const xDir = Math.cos(this.root.rotation);
        const yDir = Math.sin(this.root.rotation);
        const distance = (movement.x * xDir + movement.y * yDir) / this.stage.scale.x;
        const newX = this.root.position.x + xDir * distance;
        const newY = this.root.position.y + yDir * distance;
        this.setPosition(new PIXI.Point(newX, kYDir * newY), true);
      },
      upCb: () => this.emitTransform(true)
    });

    // Trans Y
    const drawTransY = (color: PIXI.ColorSource) => {
      const polygon = [-8, kYDir * 70, 8, kYDir * 70, 0, kYDir * 100];
      transY.clear();
      transY.beginFill(color);
      transY.drawRect(-2, kYDir > 0 ? 8 : -70, 4, 62);
      transY.drawPolygon(polygon);
      transY.endFill();
    };
    const transY = new PIXI.Graphics();
    transY.eventMode = 'static';
    drawTransY(yColor);
    trans.addChild(transY);

    this.pointerListeners.push({
      obj: transY,
      overCb: () => drawTransY(selectedColor),
      outCb: () => drawTransY(yColor),
      moveCb: (position: PIXI.Point, movement: PIXI.Point) => {
        const xDir = -Math.sin(this.root.rotation);
        const yDir = Math.cos(this.root.rotation);
        const distance = (movement.x * xDir + movement.y * yDir) / this.stage.scale.x;
        const newX = this.root.position.x + xDir * distance;
        const newY = this.root.position.y + yDir * distance;
        this.setPosition(new PIXI.Point(newX, kYDir * newY), true);
      },
      upCb: () => this.emitTransform(true)
    });

    // Scale All
    const drawScaleAll = (color: PIXI.ColorSource) => {
      scaleAll.clear();
      scaleAll.beginFill(color);
      scaleAll.drawRect(-8, -8, 16, 16);
      scaleAll.endFill();
    };
    const scaleAll = new PIXI.Graphics();
    scaleAll.eventMode = 'static';
    drawScaleAll(scaleColor);
    trans.addChild(scaleAll);

    this.pointerListeners.push({
      obj: scaleAll,
      overCb: () => drawScaleAll(selectedColor),
      outCb: () => drawScaleAll(scaleColor),
      moveCb: (position: PIXI.Point, movement: PIXI.Point) => {
        const distance = kYDir * movement.y / this.stage.scale.x;
        const newX = this.root.scale.x + distance * 0.015;
        const newY = this.root.scale.y + distance * 0.015;
        this.setScale(new PIXI.Point(newX, newY), true);
      },
      upCb: () => this.emitTransform(true)
    });

    // Scale X
    const drawScaleX = (color: PIXI.ColorSource) => {
      scaleX.clear();
      scaleX.beginFill(color);
      scaleX.drawRect(104, -8, 16, 16);
      scaleX.endFill();
    };
    const scaleX = new PIXI.Graphics();
    scaleX.eventMode = 'static';
    drawScaleX(xColor);
    trans.addChild(scaleX);

    this.pointerListeners.push({
      obj: scaleX,
      overCb: () => drawScaleX(selectedColor),
      outCb: () => drawScaleX(xColor),
      moveCb: (position: PIXI.Point, movement: PIXI.Point) => {
        const xDir = Math.cos(this.root.rotation);
        const yDir = Math.sin(this.root.rotation);
        const distance = (movement.x * xDir + movement.y * yDir) / this.stage.scale.x;
        const newX = this.root.scale.x + distance * 0.015;
        const newY = this.root.scale.y;
        this.setScale(new PIXI.Point(newX, newY), true);
      },
      upCb: () => this.emitTransform(true)
    });

    // Scale Y
    const drawScaleY = (color: PIXI.ColorSource) => {
      scaleY.clear();
      scaleY.beginFill(color);
      scaleY.drawRect(-8, kYDir > 0 ? 104 : -120, 16, 16);
      scaleY.endFill();
    };
    const scaleY = new PIXI.Graphics();
    scaleY.eventMode = 'static';
    drawScaleY(yColor);
    trans.addChild(scaleY);

    this.pointerListeners.push({
      obj: scaleY,
      overCb: () => drawScaleY(selectedColor),
      outCb: () => drawScaleY(xColor),
      moveCb: (position: PIXI.Point, movement: PIXI.Point) => {
        const xDir = -Math.sin(this.root.rotation);
        const yDir = Math.cos(this.root.rotation);
        const distance = (movement.x * xDir + movement.y * yDir) / this.stage.scale.x;
        const newX = this.root.scale.x;
        const newY = this.root.scale.y + kYDir * distance * 0.015;
        this.setScale(new PIXI.Point(newX, newY), true);
      },
      upCb: () => this.emitTransform(true)
    });
  }

  private removeTransformGizmo() {
    this.context.events.off('scale', this.onScaleCallback);
    this.context.events.off('pointerEvent', this.onPointerEventCallback);
    this.onScaleCallback = null;
    this.onPointerEventCallback = null;
    this.pointerListeners = [];
  }
}
