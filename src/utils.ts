import * as PIXI from 'pixi.js';

export function clamp(num: number, min: number, max: number): number {
  return Math.min(Math.max(num, min), max);
}

export function lerp(number1: number, number2: number, t: number): number {
  return number1 + (number2 - number1) * t;
}

export function lerpPoint(point1: PIXI.Point, point2: PIXI.Point, t: number): PIXI.Point {
  return new PIXI.Point(lerp(point1.x, point2.x, t), lerp(point1.y, point2.y, t));
}

export function distance(point1: PIXI.Point, point2: PIXI.Point): number {
  const tx = point1.x - point2.x;
  const ty = point1.y - point2.y;
  return Math.sqrt(tx * tx + ty * ty);
}
