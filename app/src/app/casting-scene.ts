import * as THREE from 'three';

const HEIGHT = 0.42;
const DURATION = 1900;

function woodTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable');
  ctx.fillStyle = '#9c5736';
  ctx.fillRect(0, 0, 512, 512);
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
  for (let i = 0; i < 420; i++) {
    const y = rand() * 512;
    ctx.strokeStyle = i % 3 ? `rgba(51,19,10,${rand() * 0.08})` : `rgba(255,199,143,${rand() * 0.09})`;
    ctx.lineWidth = 0.3 + rand() * 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(150, y + rand() * 8, 320, y - rand() * 8, 512, y + rand() * 4);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function blockGeometry(): THREE.BufferGeometry {
  const vertices: number[] = [];
  const indices: number[] = [];
  const rings = 20;
  const segments = 48;
  const point = (r: number, angle: number, top: boolean) => {
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r * 0.62;
    const y = top ? 0.07 + (HEIGHT - 0.07) * Math.sqrt(Math.max(0, 1 - r * r)) : 0;
    vertices.push(x, y, z);
  };
  for (const top of [true, false]) {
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
  }
  const wall = (points: Array<[number, number, number]>) => {
    const offset = vertices.length / 3;
    for (const [x, y, z] of points) vertices.push(x, y, z);
    for (let i = 0; i < points.length / 2 - 1; i++) {
      const a = offset + i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  };
  const curve: Array<[number, number, number]> = [];
  for (let j = 0; j <= segments; j++) {
    const a = j * Math.PI / segments;
    curve.push([Math.cos(a), 0, Math.sin(a) * 0.62], [Math.cos(a), 0.07, Math.sin(a) * 0.62]);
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
  geometry.setIndex(indices);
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
  private frame = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene.background = new THREE.Color('#342017');
    this.camera.position.set(0, 6.7, 7.7);
    this.camera.lookAt(0, 0, 0);

    this.scene.add(new THREE.HemisphereLight('#ffe3bf', '#493020', 1.6));
    const light = new THREE.DirectionalLight('#fff0d6', 3.1);
    light.position.set(-3, 8, 5);
    light.castShadow = true;
    light.shadow.mapSize.set(1024, 1024);
    light.shadow.camera.left = -5;
    light.shadow.camera.right = 5;
    light.shadow.camera.top = 5;
    light.shadow.camera.bottom = -5;
    light.shadow.bias = -0.0004;
    this.scene.add(light);

    const board = new THREE.Mesh(
      new THREE.BoxGeometry(8, 0.3, 5.2),
      new THREE.MeshStandardMaterial({ map: this.texture, color: '#b88d6f', roughness: 0.83 }),
    );
    board.position.y = -0.2;
    board.receiveShadow = true;
    this.scene.add(board);
    const trimMaterial = new THREE.MeshStandardMaterial({ color: '#6f3925', roughness: 0.55 });
    for (const [x, z, width, depth] of [[0, -2.52, 8, 0.16], [0, 2.52, 8, 0.16], [-3.92, 0, 0.16, 5], [3.92, 0, 0.16, 5]]) {
      const trim = new THREE.Mesh(new THREE.BoxGeometry(width, 0.13, depth), trimMaterial);
      trim.position.set(x, 0.03, z);
      trim.receiveShadow = true;
      this.scene.add(trim);
    }
    const material = new THREE.MeshStandardMaterial({ color: '#963d29', roughness: 0.4, metalness: 0.03, side: THREE.DoubleSide });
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
    const viewHeight = aspect < 1.6 ? 5.4 : 4.7;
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

  cast(sides: [number, number]): Promise<void> {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.place(sides);
      this.renderer.render(this.scene, this.camera);
      return Promise.resolve();
    }
    return new Promise(resolve => {
      const start = performance.now();
      const startPositions = this.blocks.map(block => block.position.clone());
      const startRotations = this.blocks.map(block => block.rotation.clone());
      const step = (now: number) => {
        const t = Math.min((now - start) / DURATION, 1);
        const ease = 1 - Math.pow(1 - t, 3);
        this.blocks.forEach((block, i) => {
          const endY = sides[i] ? 0.01 : HEIGHT + 0.01;
          const arc = t < 0.55 ? 2 * Math.sin(Math.PI * t / 0.55) : Math.abs(Math.sin((t - 0.55) * Math.PI * 4)) * (1 - t) * 0.65;
          block.position.set(startPositions[i].x + (i ? -1 : 1) * Math.sin(Math.PI * t) * 0.4, THREE.MathUtils.lerp(startPositions[i].y, endY, ease) + arc, startPositions[i].z + Math.sin(Math.PI * t) * (i ? -0.3 : 0.3));
          block.rotation.order = 'YXZ';
          const targetX = sides[i] ? 0 : Math.PI;
          block.rotation.set(startRotations[i].x + (Math.PI * 4 + targetX - startRotations[i].x) * ease, startRotations[i].y + (i ? -1 : 1) * Math.PI * 2 * ease, Math.sin(Math.PI * t) * (i ? -1 : 1));
        });
        this.renderer.render(this.scene, this.camera);
        if (t < 1) this.frame = requestAnimationFrame(step);
        else {
          this.place(sides);
          this.renderer.render(this.scene, this.camera);
          resolve();
        }
      };
      this.frame = requestAnimationFrame(step);
    });
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    this.scene.traverse(object => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach(material => material.dispose());
      }
    });
    this.texture.dispose();
    this.renderer.dispose();
  }
}
