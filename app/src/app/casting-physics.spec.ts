import { beforeAll, describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import { CastingPhysics, facing, initializePhysics } from './casting-physics';
import { blockPoint } from './casting-shape';

describe('casting physics', () => {
  beforeAll(async () => { await initializePhysics(); });

  it('distinguishes flat, rounded, and standing orientations', () => {
    expect(facing({ x: 0, y: 0, z: 0, w: 1 })).toBe('rounded');
    expect(facing({ x: 1, y: 0, z: 0, w: 0 })).toBe('flat');
    expect(facing({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 })).toBe('standing');
  });

  it('settles inside the board and reports actual orientations for different throws', () => {
    const results = new Set<string>();
    for (let seed = 1; seed <= 100; seed++) {
      let state = seed;
      const random = () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 0x100000000;
      };
      const simulation = new CastingPhysics(random);
      try {
        let settled = false;
        for (let i = 0; i < 2400 && !settled; i++) settled = simulation.step();
        expect(settled).toBe(true);
        for (const body of simulation.bodies) {
          const position = body.translation();
          expect(Math.abs(position.x)).toBeLessThan(4);
          expect(Math.abs(position.z)).toBeLessThan(2.6);
          const r = body.rotation(), quaternion = new Quaternion(r.x, r.y, r.z, r.w);
          const bottom = Array.from({ length: 49 }, (_, i) => {
            const angle = i * Math.PI / 48;
            return new Vector3(...blockPoint(1, angle, false)).applyQuaternion(quaternion).y + position.y;
          });
          expect(Math.min(...bottom)).toBeGreaterThan(-0.02);
        }
        const sides = simulation.result();
        expect(sides).toEqual(simulation.bodies.map(body => facing(body.rotation())));
        sides.forEach(side => results.add(side));
      } finally {
        simulation.dispose();
      }
    }
    expect(results.has('flat')).toBe(true);
    expect(results.has('rounded')).toBe(true);
  }, 30000);
});
