import * as THREE from 'three';
import type { CastingPhysics, CastSide } from './casting-physics';
import { BLOCK_HEIGHT, blockPoint } from './casting-shape';

const HEIGHT = BLOCK_HEIGHT;

function woodTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable');
  ctx.fillStyle = '#d4b28b';
  ctx.fillRect(0, 0, 1024, 1024);
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  for (let i = 0; i < 2600; i++) {
    const y = rand() * 1024;
    const x = rand() * 1024;
    const length = 30 + rand() * 420;
    ctx.strokeStyle = i % 3 ? `rgba(94,57,38,${0.025 + rand() * 0.09})` : `rgba(255,246,218,${0.04 + rand() * 0.13})`;
    ctx.lineWidth = 0.35 + rand() * 1.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + length * 0.3, y + rand() * 8, x + length * 0.7, y - rand() * 8, x + length, y + rand() * 3);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function lacquerTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable');
  ctx.fillStyle = '#c9695e';
  ctx.fillRect(0, 0, 512, 512);
  let seed = 193;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  for (let i = 0; i < 1200; i++) {
    const y = rand() * 512;
    const x = rand() * 512;
    ctx.strokeStyle = i % 2 ? `rgba(104,27,30,${rand() * 0.1})` : `rgba(255,220,181,${rand() * 0.13})`;
    ctx.lineWidth = 0.4 + rand() * 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + 40, y + 2, x + 120, y - 3, x + 180, y);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function blockGeometry(): THREE.BufferGeometry {
  const vertices: number[] = [];
  const indices: number[] = [];
  const uv: number[] = [];
  const rings = 20;
  const segments = 48;
  const point = (r: number, angle: number, top: boolean) => {
    const [x, y, z] = blockPoint(r, angle, top);
    vertices.push(x, y, z);
    uv.push((x + 1) / 2, z / 0.62);
  };
  const groups: Array<{ start: number; count: number; material: number }> = [];
  for (const top of [true, false]) {
    const start = indices.length;
    const offset = vertices.length / 3;
    for (let i = 0; i <= rings; i++) {
      for (let j = 0; j <= segments; j++) point(i / rings, j * Math.PI / segments, top);
    }
    for (let i = 0; i < rings; i++) {
      for (let j = 0; j < segments; j++) {
        const a = offset + i * (segments + 1) + j;
        const b = a + segments + 1;
        const c = a + 1;
        const d = b + 1;
        if (top) indices.push(a, c, b, b, c, d);
        else indices.push(a, b, c, b, d, c);
      }
    }
    groups.push({ start, count: indices.length - start, material: top ? 0 : 1 });
  }
  const sideStart = indices.length;
  const wall = (points: Array<[number, number, number]>) => {
    const offset = vertices.length / 3;
    for (const [x, y, z] of points) {
      vertices.push(x, y, z);
      uv.push((x + 1) / 2, z / 0.62);
    }
    for (let i = 0; i < points.length / 2 - 1; i++) {
      const a = offset + i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  };
  const curve: Array<[number, number, number]> = [];
  for (let j = 0; j <= segments; j++) {
    const a = j * Math.PI / segments;
    curve.push(blockPoint(1, a, false), blockPoint(1, a, true));
  }
  wall(curve);
  const straight: Array<[number, number, number]> = [];
  for (let i = 0; i <= segments; i++) {
    const x = -1 + 2 * i / segments;
    straight.push([x, 0, 0], [x, 0.07 + (HEIGHT - 0.07) * Math.sqrt(Math.max(0, 1 - x * x)), 0]);
  }
  wall(straight);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  for (const group of groups) geometry.addGroup(group.start, group.count, group.material);
  geometry.addGroup(sideStart, indices.length - sideStart, 2);
  geometry.computeVertexNormals();
  return geometry;
}

export class CastingScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-4, 4, 2.5, -2.5, 0.1, 50);
  private readonly blocks: THREE.Group[] = [];
  private readonly resizeObserver: ResizeObserver;
  private readonly geometry = blockGeometry();
  private readonly texture = woodTexture();
  private readonly lacquer = lacquerTexture();
  private frame = 0;
  private activeSimulation?: CastingPhysics;
  private cancelCast?: () => void;
  private disposed = false;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.scene.background = new THREE.Color('#543f36');
    this.camera.position.set(0, 7.8, 7.2);
    this.camera.lookAt(0, 0, 0);

    this.scene.add(new THREE.HemisphereLight('#fff6e8', '#756352', 1.1));
    const light = new THREE.DirectionalLight('#fff2e4', 2.8);
    light.position.set(-3, 7, 3);
    light.castShadow = true;
    light.shadow.mapSize.set(1024, 1024);
    light.shadow.camera.left = -5;
    light.shadow.camera.right = 5;
    light.shadow.camera.top = 5;
    light.shadow.camera.bottom = -5;
    light.shadow.bias = -0.00025;
    light.shadow.normalBias = 0.025;
    light.shadow.radius = 3;
    this.scene.add(light);
    const fill = new THREE.DirectionalLight('#e7cabc', 0.65);
    fill.position.set(4, 4, -4);
    this.scene.add(fill);
    const frontFill = new THREE.DirectionalLight('#fff0dd', 0.8);
    frontFill.position.set(0, 3, 7);
    this.scene.add(frontFill);

    const board = new THREE.Mesh(
      new THREE.BoxGeometry(8, 0.3, 5.2),
      new THREE.MeshStandardMaterial({ map: this.texture, color: '#ffffff', roughness: 0.9 }),
    );
    board.position.y = -0.15;
    board.receiveShadow = true;
    this.scene.add(board);
    const trimMaterial = new THREE.MeshStandardMaterial({ color: '#816049', roughness: 0.65 });
    for (const [x, z, width, depth] of [[0, -2.52, 8, 0.16], [0, 2.52, 8, 0.16], [-3.92, 0, 0.16, 5], [3.92, 0, 0.16, 5]]) {
      const trim = new THREE.Mesh(new THREE.BoxGeometry(width, 0.13, depth), trimMaterial);
      trim.position.set(x, 0.03, z);
      trim.receiveShadow = true;
      this.scene.add(trim);
    }
    const material = [
      new THREE.MeshPhysicalMaterial({ map: this.lacquer, color: '#b44840', roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.36, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ map: this.lacquer, color: '#e8a08a', roughness: 0.64, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ map: this.lacquer, color: '#7c302e', roughness: 0.42, side: THREE.DoubleSide }),
    ];
    for (let i = 0; i < 2; i++) {
      const group = new THREE.Group();
      const mesh = new THREE.Mesh(this.geometry, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      this.scene.add(group);
      this.blocks.push(group);
    }
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.canvas);
    this.reset();
    this.resize();
  }

  private resize(): void {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (!width || !height) return;
    const aspect = width / height;
    const viewHeight = aspect < 1.6 ? 5 : 4.2;
    this.camera.left = -viewHeight * aspect / 2;
    this.camera.right = viewHeight * aspect / 2;
    this.camera.top = viewHeight / 2;
    this.camera.bottom = -viewHeight / 2;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.renderer.render(this.scene, this.camera);
  }

  private place(sides: [number, number]): void {
    this.blocks.forEach((block, i) => {
      block.position.set(i ? 1.35 : -1.35, sides[i] ? 0.01 : HEIGHT + 0.01, i ? 0.1 : -0.1);
      block.rotation.order = 'YXZ';
      block.rotation.set(sides[i] ? 0 : Math.PI, i ? -0.4 : 0.4, 0);
    });
  }

  reset(): void {
    this.place([0, 1]);
    this.renderer.render(this.scene, this.camera);
  }

  async cast(): Promise<[CastSide, CastSide]> {
    const { CastingPhysics, initializePhysics } = await import('./casting-physics');
    await initializePhysics();
    if (this.disposed) throw new Error('Casting scene disposed');
    const simulation = new CastingPhysics(() => {
      const value = new Uint32Array(1);
      crypto.getRandomValues(value);
      return value[0] / 0x100000000;
    });
    this.activeSimulation = simulation;
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    return new Promise((resolve, reject) => {
      let previous: number | undefined;
      let accumulator = 0;
      this.cancelCast = () => reject(new Error('Casting scene disposed'));
      const step = (now: number) => {
        try {
          accumulator += reducedMotion ? 100 / 120 : Math.min((now - (previous ?? now)) / 1000, 0.1);
          previous = now;
          let settled = false;
          while (accumulator >= 1 / 120 && !settled) {
            settled = simulation.step();
            accumulator -= 1 / 120;
          }
          if (!reducedMotion || settled) {
            this.blocks.forEach((block, i) => {
              const position = simulation.bodies[i].translation();
              const rotation = simulation.bodies[i].rotation();
              block.position.set(position.x, position.y, position.z);
              block.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
            });
            this.renderer.render(this.scene, this.camera);
          }
          if (settled) {
            const result = simulation.result();
            simulation.dispose();
            this.activeSimulation = undefined;
            this.cancelCast = undefined;
            resolve(result);
          } else {
            this.frame = requestAnimationFrame(step);
          }
        } catch (error) {
          simulation.dispose();
          this.activeSimulation = undefined;
          this.cancelCast = undefined;
          reject(error);
        }
      };
      this.frame = requestAnimationFrame(step);
    });
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.cancelCast?.();
    this.activeSimulation?.dispose();
    this.resizeObserver.disconnect();
    this.scene.traverse(object => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach(material => material.dispose());
      }
    });
    this.texture.dispose();
    this.lacquer.dispose();
    this.renderer.dispose();
  }
}
