import * as PIXI from 'pixi.js';

export class Rope extends PIXI.Mesh {
  public thickness: number;

  constructor(texture: PIXI.Texture, points: PIXI.Point[], thickness: number) {
    const ropeGeometry = new PIXI.RopeGeometry(thickness, points, 0);
    const meshMaterial = new PIXI.MeshMaterial(texture);
    super(ropeGeometry, meshMaterial);
    this.thickness = thickness;
  }
  _render(renderer: PIXI.Renderer) {
    const geometry = this.geometry as PIXI.RopeGeometry;
    if (Math.abs(geometry._width - this.thickness) > 1e-1) {
      geometry._width = this.thickness;
      geometry.update();
    }
    super._render(renderer);
  }
}
