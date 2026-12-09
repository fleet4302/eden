import { PCFShadowMap, PerspectiveCamera, Scene, SRGBColorSpace, WebGLRenderer } from 'three';
import { events } from '../core/events';

export interface RendererOptions {
  container: HTMLElement;
  fov: number;
  maxPixelRatio: number;
  /** Shot mode: fixed DPR 1 and preserveDrawingBuffer for reliable captures. */
  deterministic: boolean;
}

/** Owns the WebGL renderer, main scene and camera, and keeps them sized to the container. */
export class Renderer {
  readonly gl: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera: PerspectiveCamera;
  private ro: ResizeObserver;
  private maxPixelRatio: number;
  /** Current CSS size and pixel ratio. */
  size = { width: 1, height: 1, dpr: 1 };

  constructor(private readonly opts: RendererOptions) {
    this.gl = new WebGLRenderer({
      // Anti-aliasing is done by the post pipeline's multisampled buffer.
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: opts.deterministic,
    });
    this.gl.outputColorSpace = SRGBColorSpace;
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = PCFShadowMap;
    // The pipeline refreshes the shadow map exactly once per frame.
    this.gl.shadowMap.autoUpdate = false;
    this.gl.domElement.tabIndex = 0;
    this.gl.domElement.id = 'eden-canvas';
    opts.container.appendChild(this.gl.domElement);

    this.maxPixelRatio = opts.maxPixelRatio;
    this.camera = new PerspectiveCamera(opts.fov, 1, 0.2, 3000);
    this.scene.background = null;

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(opts.container);
    this.resize();
  }

  setFov(fov: number): void {
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  setMaxPixelRatio(r: number): void {
    this.maxPixelRatio = r;
    this.resize();
  }

  resize(): void {
    const { clientWidth: w, clientHeight: h } = this.opts.container;
    const width = Math.max(1, w);
    const height = Math.max(1, h);
    const dpr = this.opts.deterministic
      ? 1
      : Math.min(window.devicePixelRatio || 1, this.maxPixelRatio);
    this.gl.setPixelRatio(dpr);
    this.gl.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.size = { width, height, dpr };
    events.emit('resize', this.size);
  }

  dispose(): void {
    this.ro.disconnect();
    this.gl.dispose();
    this.gl.domElement.remove();
  }
}
