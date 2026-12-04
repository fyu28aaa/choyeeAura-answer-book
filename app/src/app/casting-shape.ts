export const BLOCK_HEIGHT = 0.55;

export function blockPoint(radius: number, angle: number, rounded: boolean): [number, number, number] {
  const sine = Math.sin(angle);
  const x = Math.cos(angle) * radius;
  const z = sine * radius * 0.62 * (0.78 + 0.22 * sine);
  const y = rounded ? 0.07 + (BLOCK_HEIGHT - 0.07) * Math.sqrt(Math.max(0, 1 - radius * radius)) : 0;
  return [x, y, z];
}
