export const kYDir = -1; // 1: defalut, -1: inverse

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface Transform {
  position: Point;
  scale: Point;
  rotation: number;
}

export interface Range {
  min: number;
  max?: number;
}

export interface Texture {
  id: string;
  size: Size;
}

export interface TimeValue {
  time: number;
  value: number | string;
}

export interface TimeValueList {
  list: TimeValue[];
  isStepped: boolean;
}
