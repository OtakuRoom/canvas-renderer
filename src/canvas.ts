//@ts-check
import * as PIXI from 'pixi.js';
import { kYDir } from './base';
import type { BaseLayer } from './base_layer';
import type { CanvasConfig } from './canvas_config';
import type { CanvasContext } from './host';
import { ImageLayer } from './image_layer';
import { ParticleLayer } from './particle_layer';

export class Canvas {
  public width = 0;
  public height = 0;
  private readonly container = new PIXI.Container();
  private readonly layers = new Map<number, BaseLayer>();

  public constructor(private readonly stage: PIXI.Container, private readonly context: CanvasContext) {
    this.container.sortableChildren = true;
    stage.addChild(this.container);
  }

  public empty(): boolean {
    return this.width <= 0 || this.height <= 0;
  }

  public updateConfig(config: CanvasConfig) {
    if (config.canvasSize) {
      this.width = config.canvasSize.width;
      this.height = config.canvasSize.height;
      this.updateGizmo();
    }
    if (this.context.editable && config.enableGizmo != undefined) {
      this.enableGizmo = config.enableGizmo;
    }

    const layers = config.layers ?? [];
    const retained = new Set(config.configType === 'update' ? layers.map(layer => layer.id) : []);
    for (const [id, layer] of this.layers) {
      if (!retained.has(id)) {
        layer.destroy();
        this.layers.delete(id);
      }
    }
    layers.forEach((layer, index) => {
      switch (layer.type) {
        case 'image':
          this.layerFor(layer.id, index, ImageLayer).updateConfig(layer);
          break;
        case 'particle':
          this.layerFor(layer.id, index, ParticleLayer).updateConfig(layer);
          break;
      }
    });
  }

  public destroy() {
    for (const layer of this.layers.values()) layer.destroy();
    this.layers.clear();
    this.enableGizmo = false;
  }

  private layerFor<T extends BaseLayer>(
    id: number, index: number, Layer: new (id: number, stage: PIXI.Container, context: CanvasContext) => T,
  ): T {
    const current = this.layers.get(id);
    const layer = current instanceof Layer ? current : new Layer(id, this.stage, this.context);
    if (layer !== current) {
      current?.destroy();
      this.layers.set(id, layer);
      this.container.addChild(layer.root);
    }
    layer.setIndex(index);
    return layer;
  }

  /* ========================================= Editor ========================================= */
  private gizmo: PIXI.Container | null = null;
  private internalEnableGizmo: boolean = false;
  private gizmoWidth: number = 0;
  private gizmoHeight: number = 0;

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

  private updateGizmo() {
    if (!this.internalEnableGizmo) {
      return false;
    }
    if (this.gizmoWidth != this.width || this.gizmoHeight != this.height) {
      this.removeGizmo();
      this.addGizmo();
    }
    return true;
  }

  private addGizmo() {
    this.gizmoWidth = this.width;
    this.gizmoHeight = this.height;
    this.gizmo = new PIXI.Graphics();
    this.gizmo.name = 'gizmoCanvas';
    this.gizmo.zIndex = 10000;
    this.container.addChild(this.gizmo);

    const edge = new PIXI.Graphics();
    edge.name = 'edge';
    edge.beginFill(0xAAAAAA, 0.4);
    edge.drawRect(-1000000, -1000000, 2000000, 2000000);
    edge.beginHole();
    edge.drawRect(0, kYDir > 0 ? 0 : -this.height, this.gizmoWidth, this.gizmoHeight);
    edge.endHole();
    edge.endFill();
    edge.beginFill(0x000000, 0.00001);
    edge.drawRect(0, kYDir > 0 ? 0 : -this.height, this.gizmoWidth, this.gizmoHeight);
    edge.endFill();
    edge.lineStyle(10, 0x00FF00, 0.5, 1);
    edge.drawRect(0, kYDir > 0 ? 0 : -this.height, this.gizmoWidth, this.gizmoHeight);
    this.gizmo.addChild(edge);
  }

  private removeGizmo() {
    this.gizmo!.destroy({children: true});
    this.gizmo = null;
  }
}
