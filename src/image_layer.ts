//@ts-check
import * as PIXI from 'pixi.js';
import { Texture, kYDir } from './base';
import { BaseLayer, BaseLayerConfig } from './base_layer';
import type { CanvasContext } from './host';

export interface ImageLayerConfig extends BaseLayerConfig {
  isBackground?: boolean;
  texture?: Texture;
}

export class ImageLayer extends BaseLayer {
  private sprite: PIXI.Sprite;
  private texture: PIXI.Texture | null = null;

  public constructor(id: number, stage: PIXI.Container, context: CanvasContext) {
    super(id, stage, context);
    this.sprite = new PIXI.Sprite();
    this.root.addChild(this.sprite);
  }

  public destroy() {
    if (this.texture) {
      this.context.textures.release(this.texture);
    }
    this.sprite.destroy();
    super.destroy();
  }

  public updateConfig(config: ImageLayerConfig) {
    super.updateConfig(config);
    if (this.id === 0) {
      this.sprite.anchor.set(0, kYDir > 0 ? 0 : 1);
    } else {
      this.sprite.anchor.set(0.5, 0.5);
    }
    const texture = config.texture ? this.context.textures.acquire(config.texture) : null;
    if (this.texture) this.context.textures.release(this.texture);
    this.texture = texture;
    this.sprite.texture = texture ?? PIXI.Texture.EMPTY;
  }

  /* ========================================= Editor ========================================= */
  private gizmoWidth: number = 0;
  private gizmoHeight: number = 0;

  protected updateGizmo() {
    if (!super.updateGizmo()) {
      return false;
    }
    if (this.gizmoWidth != this.root.width || this.gizmoHeight != this.root.height) {
      this.removeEdgeGizmo();
      this.addEdgeGizmo();
    }
    return true;
  }

  protected addGizmo() {
    super.addGizmo();
    this.addEdgeGizmo();
  }

  protected removeGizmo() {
    this.removeEdgeGizmo();
    super.removeGizmo();
  }

  private addEdgeGizmo() {
    this.gizmoWidth = this.root.width;
    this.gizmoHeight = this.root.height;
    const edge = new PIXI.Graphics();
    edge.name = 'edge';
    edge.zIndex = 0;
    edge.lineStyle(4, 0x00CC00, 0.6, 1);
    edge.drawRect(-this.gizmoWidth / 2, -this.gizmoHeight / 2, this.gizmoWidth, this.gizmoHeight);
    this.gizmo!.addChild(edge);
  }

  private removeEdgeGizmo() {
    const edge = this.gizmo!.getChildByName('edge');
    edge?.destroy();
    this.gizmoWidth = this.gizmoHeight = 0;
  }
}
