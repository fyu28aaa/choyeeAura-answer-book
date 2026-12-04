import RAPIER from '@dimforge/rapier3d-compat';
import { blockPoint } from './casting-shape';

const STEP = 1 / 120;
const MAX_STEPS = 2400;

let initialization: Promise<void> | undefined;

export function initializePhysics(): Promise<void> {
  initialization ??= RAPIER.init().catch(error => {
    initialization = undefined;
    throw error;
  });
  return initialization;
}

export type CastSide = 'flat' | 'rounded' | 'standing';

export function facing(rotation: { x: number; y: number; z: number; w: number }): CastSide {
  // The local flat face points down; the curved face points up.
  const up = 1 - 2 * (rotation.x * rotation.x + rotation.z * rotation.z);
  if (Math.abs(up) < 0.45) return 'standing';
  return up > 0 ? 'rounded' : 'flat';
}

function hullPoints(): Float32Array {
  const points: number[] = [];
  for (let i = 0; i <= 8; i++) {
    const r = i / 8;
    for (let j = 0; j <= 24; j++) {
      const angle = j * Math.PI / 24;
      points.push(...blockPoint(r, angle, false), ...blockPoint(r, angle, true));
    }
  }
  return new Float32Array(points);
}

export class CastingPhysics {
  readonly world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  readonly bodies: RAPIER.RigidBody[] = [];
  private steps = 0;
  private readonly snapshots: Array<{ position: RAPIER.Vector; rotation: RAPIER.Rotation } | undefined> = [];
  private readonly points = hullPoints();

  constructor(random: () => number = Math.random) {
    this.world.timestep = STEP;
    this.world.numSolverIterations = 12;
    this.world.maxCcdSubsteps = 3;
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(4, 1, 2.6).setTranslation(0, -1, 0).setFriction(0.7).setRestitution(0.12));
    for (const [x, z, hx, hz] of [[-4, 0, 0.1, 2.6], [4, 0, 0.1, 2.6], [0, -2.6, 4, 0.1], [0, 2.6, 4, 0.1]]) {
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, 1.5, hz).setTranslation(x, 1.5, z).setFriction(0.7));
    }
    for (let i = 0; i < 2; i++) {
      const direction = i === 0 ? 1 : -1;
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(i === 0 ? -1.5 : 1.5, 2.4 + random() * 0.4, (random() - 0.5) * 0.3)
          .setLinvel(direction * (0.1 + random() * 0.3), 1.2 + random() * 0.6, (random() - 0.5) * 0.6)
          .setAngvel({ x: (random() - 0.5) * 18, y: (random() - 0.5) * 12, z: (random() - 0.5) * 15 })
          .setLinearDamping(0.6).setAngularDamping(1.5).setCcdEnabled(true).setAdditionalSolverIterations(8),
      );
      const collider = RAPIER.ColliderDesc.convexHull(this.points);
      if (!collider) {
        this.world.free();
        throw new Error('Unable to build the block collision shape');
      }
      this.world.createCollider(collider.setFriction(0.7).setRestitution(0.14).setDensity(1), body);
      this.bodies.push(body);
    }
  }

  step(): boolean {
    this.world.step();
    this.steps++;
    if (this.steps === 360) {
      for (const body of this.bodies) {
        body.setLinearDamping(2);
        body.setAngularDamping(5);
      }
    }
    if (this.steps % 60 === 0) {
      this.bodies.forEach((body, index) => {
        const position = body.translation(), rotation = body.rotation(), previous = this.snapshots[index];
        if (previous && this.steps >= 240) {
          const distance = Math.hypot(position.x - previous.position.x, position.y - previous.position.y, position.z - previous.position.z);
          const dot = Math.abs(rotation.x * previous.rotation.x + rotation.y * previous.rotation.y + rotation.z * previous.rotation.z + rotation.w * previous.rotation.w);
          const angle = 2 * Math.acos(Math.min(1, dot));
          let minY = Infinity;
          const x = rotation.x, y = rotation.y, z = rotation.z, w = rotation.w;
          for (let i = 0; i < this.points.length; i += 3) {
            const height = position.y + 2 * (x * y + z * w) * this.points[i]
              + (1 - 2 * (x * x + z * z)) * this.points[i + 1]
              + 2 * (y * z - x * w) * this.points[i + 2];
            minY = Math.min(minY, height);
          }
          if (distance < 0.1 && angle < 0.3 && minY > -0.12 && minY < 0.1) {
            if (minY < 0) body.setTranslation({ x: position.x, y: position.y - minY, z: position.z }, false);
            body.sleep();
          }
        }
        this.snapshots[index] = { position, rotation };
      });
    }
    if (this.bodies.every(body => body.isSleeping())) return true;
    if (this.steps >= MAX_STEPS) throw new Error('The blocks did not settle');
    return false;
  }

  result(): [CastSide, CastSide] {
    return [facing(this.bodies[0].rotation()), facing(this.bodies[1].rotation())];
  }

  dispose(): void {
    this.world.free();
  }
}
