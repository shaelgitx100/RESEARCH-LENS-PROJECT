import { useEffect, useRef } from 'react';
import { Renderer, Program, Mesh, Triangle } from 'ogl';
import { useReducedMotion } from './MotionPrimitives';

const VERT = /* glsl */ `
  attribute vec2 uv;
  attribute vec2 position;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position, 0.0, 1.0);
  }
`;

const FRAG = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform vec2 uMouse;
  uniform vec2 uResolution;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    vec2 uv = vUv;
    float t = uTime * 0.16;
    vec2 m = uMouse;

    float n1 = noise(uv * 2.6 + vec2(t, -t * 0.6));
    float n2 = noise(uv * 4.2 - vec2(t * 0.5, t * 0.8) + n1 * 0.7);

    float distToMouse = length(uv - m);
    float mouseGlow = smoothstep(0.65, 0.0, distToMouse) * 0.28;

    vec3 base = vec3(0.028, 0.036, 0.052);
    vec3 cyan = vec3(0.07, 0.24, 0.38);
    vec3 volt = vec3(0.18, 0.34, 0.14);

    vec3 col = mix(base, cyan, smoothstep(0.25, 0.85, n1) * 0.65);
    col = mix(col, volt, smoothstep(0.55, 0.95, n2) * 0.35);
    col += vec3(0.22, 0.68, 0.95) * mouseGlow;

    // Subtle film grain
    float grain = (hash(uv * uResolution + fract(uTime)) - 0.5) * 0.035;
    col += grain;

    gl_FragColor = vec4(col, 0.92);
  }
`;

/**
 * Lazy-loaded WebGL shader gradient mesh powered by OGL.
 * Reacts subtly to pointer movement and respects reduced motion.
 */
export default function WebGLAtmosphere() {
  const containerRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (reduced) return;
    const container = containerRef.current;
    if (!container) return;

    let renderer: Renderer | null = null;
    let rafId = 0;

    try {
      renderer = new Renderer({ alpha: true, dpr: Math.min(window.devicePixelRatio || 1, 1.5) });
    } catch {
      return;
    }

    const gl = renderer.gl;
    gl.clearColor(0, 0, 0, 0);
    container.appendChild(gl.canvas);

    const geometry = new Triangle(gl);
    const mouse = [0.5, 0.5];
    const targetMouse = [0.5, 0.5];

    const program = new Program(gl, {
      vertex: VERT,
      fragment: FRAG,
      uniforms: {
        uTime: { value: 0 },
        uMouse: { value: mouse },
        uResolution: { value: [container.clientWidth || 800, container.clientHeight || 300] },
      },
    });

    const mesh = new Mesh(gl, { geometry, program });

    const resize = () => {
      if (!renderer || !container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 300;
      renderer.setSize(w, h);
      program.uniforms.uResolution.value = [w, h];
    };
    resize();

    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      targetMouse[0] = (e.clientX - rect.left) / rect.width;
      targetMouse[1] = 1 - (e.clientY - rect.top) / rect.height;
    };

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    let start = performance.now();
    const loop = (now: number) => {
      const elapsed = (now - start) / 1000;
      mouse[0] += (targetMouse[0] - mouse[0]) * 0.06;
      mouse[1] += (targetMouse[1] - mouse[1]) * 0.06;
      program.uniforms.uTime.value = elapsed;
      program.uniforms.uMouse.value = mouse;
      renderer?.render({ scene: mesh });
      rafId = window.requestAnimationFrame(loop);
    };
    rafId = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      if (gl.canvas.parentNode === container) {
        container.removeChild(gl.canvas);
      }
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, [reduced]);

  if (reduced) return null;

  return <div ref={containerRef} className="exp-webgl-atmosphere" aria-hidden="true" />;
}
