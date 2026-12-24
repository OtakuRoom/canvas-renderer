import { Particle, ParticleUtils, PropertyList, PropertyNode, ValueList, behaviors } from '@pixi/particle-emitter';
import * as PIXI from 'pixi.js';
import { kYDir } from './base';
import * as RenderUtils from './render_utils';
import * as Utils from './utils';
import { compilePathExpression } from './path_expression';

interface TailingData {
  rope: RenderUtils.Rope;
  duration: number;
  points: PIXI.Point[];
  spawnTimes: number[];
}

export class TailingBehavior implements behaviors.IEmitterBehavior {
  public static type = 'tailing';

  public order = behaviors.BehaviorOrder.Late + 2;
  private minDuration: number;
  private maxDuration: number;
  private pointCount: number;

  public constructor(config: {
    minDuration: number; maxDuration: number; segmentCount: number;
  }) {
    this.minDuration = config.minDuration;
    this.maxDuration = config.maxDuration;
    this.pointCount = Math.ceil(config.segmentCount) + 1;
  }

  public initParticles(first: Particle) {
    let next = first;
    while (next) {
      const points: PIXI.Point[] = [];
      const spawnTimes: number[] = [];
      const position = next.position.clone();
      for (let i = 0; i < this.pointCount; i++) {
        points.push(position);
        spawnTimes.push(next.age);
      }
      const rope = new RenderUtils.Rope(next.texture, points, next.height);
      next.parent.addChild(rope);

      next.config.tailingData = {
        rope: rope,
        duration: Math.random() * (this.maxDuration - this.minDuration) + this.minDuration,
        points: points,
        spawnTimes: spawnTimes,
      } as TailingData;

      next.visible = false;
      next = next.next;
    }
  }

  public updateParticle?(particle: Particle, deltaSec: number) {
    const tailingData = particle.config.tailingData as TailingData;
    const points = tailingData.points;
    const spawnTimes = tailingData.spawnTimes;
    const tmpPoints = [...points, particle.position];
    const tmpSpawnTimes = [...spawnTimes, particle.age];

    const timeout = particle.age - tailingData.duration;
    let startIdx = 0;
    while (startIdx + 2 < tmpSpawnTimes.length && tmpSpawnTimes[startIdx + 1] < timeout) {
      startIdx++;
    }

    let t = Utils.clamp(
      (timeout - tmpSpawnTimes[startIdx]) / (tmpSpawnTimes[startIdx + 1] - tmpSpawnTimes[startIdx]),
      0, 1);
    let startPoint = points[0] = Utils.lerpPoint(tmpPoints[startIdx], tmpPoints[startIdx + 1], t);
    spawnTimes[0] = Utils.lerp(tmpSpawnTimes[startIdx], tmpSpawnTimes[startIdx + 1], t);

    let length = Utils.distance(startPoint, tmpPoints[startIdx + 1]);
    for (let i = startIdx + 1; i < tmpPoints.length - 1; i++) {
      length += Utils.distance(tmpPoints[i], tmpPoints[i + 1]);
    }

    if (length > 1e-1) {
      const segmentSize = length / (this.pointCount - 1);
      let curIndex = 1;
      let curDistance = 0;
      for (let i = startIdx + 1; i < tmpPoints.length; i++) {
        const distance = Utils.distance(tmpPoints[i - 1], tmpPoints[i]);
        curDistance += i == startIdx + 1 ? Utils.distance(startPoint, tmpPoints[i]) : distance;
        while (curDistance >= segmentSize - 1e-5) {
          curDistance -= segmentSize;
          let t = 1 - curDistance / distance;
          points[curIndex] = Utils.lerpPoint(tmpPoints[i - 1], tmpPoints[i], t);
          spawnTimes[curIndex] = Utils.lerp(tmpSpawnTimes[i - 1], tmpSpawnTimes[i], t);
          curIndex++;
        }
      }
      console.assert(this.pointCount == curIndex);
    }

    tailingData.rope.thickness = particle.height;
    tailingData.rope.alpha = particle.alpha;
    tailingData.rope.tint = particle.tint;
  }

  public recycleParticle?(particle: Particle, natural: boolean) {
    const tailingData = particle.config.tailingData as TailingData;
    tailingData.rope.removeFromParent();
    tailingData.rope.destroy();
  }
}

export class TailingBySpeedBehavior implements behaviors.IEmitterBehavior {
  public static type = 'tailingBySpeed';

  public order = behaviors.BehaviorOrder.Late + 2;
  private scale: number;

  public constructor(config: {
    scale: number;
  }) {
    this.scale = config.scale;
  }

  public initParticles(first: Particle) {
    let next = first;
    while (next) {
      next.config.startScale = next.scale.x;
      next.config.prePosition = next.position.clone();
      next = next.next;
    }
  }

  public updateParticle?(particle: Particle, deltaSec: number) {
    const prePosition = particle.config.prePosition as PIXI.Point;
    const velocity = Utils.distance(prePosition, particle.position) / deltaSec;
    particle.config.prePosition = particle.position.clone();

    const hasScaleUpdate = particle.config.scaleMult != undefined;
    const scale = hasScaleUpdate ? particle.scale.x : particle.config.startScale as number;
    particle.scale.x = scale * (velocity * this.scale + 1);
  }
}

function compileAxis(path: string) {
  try {
    return compilePathExpression(path);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    // An incomplete expression in the editor freezes only that axis.
    return () => 0;
  }
}

// Reference: https://github.com/pixijs/particle-emitter/blob/master/src/behaviors/PathMovement.ts
export class ExtensionPathBehavior implements behaviors.IEmitterBehavior {
  public static type = 'extensionMovePath';

  public order = behaviors.BehaviorOrder.Late;
  private pathX: (t: number) => number;
  private pathY: (t: number) => number;
  private list: PropertyList<number>;
  private minMult: number;
  private rotate: boolean;

  public constructor(config: {
    pathX: string; pathY: string; speed: ValueList<number>; minMult?: number; rotate?: boolean;
  }) {
    this.pathX = compileAxis(config.pathX);
    this.pathY = compileAxis(config.pathY);
    this.list = new PropertyList(false);
    this.list.reset(PropertyNode.createList(config.speed));
    this.minMult = config.minMult ?? 1;
    this.rotate = !!config.rotate;
  }

  public initParticles(first: Particle) {
    let next = first;
    while (next) {
      next.config.initRotation = next.rotation;
      if (!next.config.initPosition) {
        next.config.initPosition = new PIXI.Point(next.x, next.y);
      } else {
        next.config.initPosition = next.position.clone();
      }
      next.config.movement = 0;
      next.config.speedMult = (Math.random() * (1 - this.minMult)) + this.minMult;
      next = next.next;
    }
  }

  public updateParticle(particle: Particle, deltaSec: number) {
    const speed = this.list.interpolate(particle.agePercent) * particle.config.speedMult;
    particle.config.movement += speed * deltaSec;

    const helperPoint = new PIXI.Point();
    helperPoint.x = this.pathX(particle.config.movement);
    helperPoint.y = kYDir * this.pathY(particle.config.movement);
    ParticleUtils.rotatePoint(particle.config.initRotation, helperPoint);

    const newX = particle.config.initPosition.x + helperPoint.x;
    const newY = particle.config.initPosition.y + helperPoint.y;
    if (this.rotate) {
      particle.rotation = Math.atan2(newY - particle.position.y, newX - particle.position.x);
    }
    particle.position.x = newX;
    particle.position.y = newY;
  }
}
