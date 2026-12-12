import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface ThreeAmbientCanvasProps {
  colorA: string;
  colorB: string;
  opacity?: number;
  paused?: boolean;
  lowPowerMode?: boolean;
}

export const ThreeAmbientCanvas: React.FC<ThreeAmbientCanvasProps> = ({
  colorA,
  colorB,
  opacity = 0.22,
  paused = false,
  lowPowerMode = false,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const pausedRef = useRef<boolean>(paused);
  pausedRef.current = paused;
  const uniformsRef = useRef<{
    uTime: { value: number };
    uColorA: { value: THREE.Color };
    uColorB: { value: THREE.Color };
    uOpacity: { value: number };
  } | null>(null);

  useEffect(() => {
    if (lowPowerMode) return;
    const el = containerRef.current;
    if (!el) return;

    let renderer: THREE.WebGLRenderer | null = null;
    let frameId = 0;
    let stopped = false;

    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: false,
        powerPreference: 'low-power',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(el.clientWidth || 300, el.clientHeight || 300);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      el.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

      const uniforms = {
        uTime: { value: 0 },
        uColorA: { value: new THREE.Color(colorA) },
        uColorB: { value: new THREE.Color(colorB) },
        uOpacity: { value: opacity },
      };
      uniformsRef.current = uniforms;

      const material = new THREE.ShaderMaterial({
        transparent: true,
        uniforms,
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uColorA;
          uniform vec3 uColorB;
          uniform float uOpacity;
          varying vec2 vUv;

          void main() {
            vec2 p1 = vec2(0.25 + 0.08 * sin(uTime * 0.35), 0.72 + 0.08 * cos(uTime * 0.25));
            vec2 p2 = vec2(0.78 + 0.07 * cos(uTime * 0.3), 0.28 + 0.08 * sin(uTime * 0.4));

            float d1 = smoothstep(0.75, 0.0, distance(vUv, p1));
            float d2 = smoothstep(0.72, 0.0, distance(vUv, p2));

            vec3 col = uColorA * d1 + uColorB * d2;
            float alpha = clamp((d1 + d2) * uOpacity, 0.0, 0.55);
            gl_FragColor = vec4(col, alpha);
          }
        `,
      });

      const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
      scene.add(quad);

      const clock = new THREE.Clock();
      let lastRenderMs = 0;
      const isPaused = () => pausedRef.current || document.hidden;

      const animate = (now: number) => {
        if (stopped || isPaused()) {
          frameId = 0;
          return;
        }
        frameId = requestAnimationFrame(animate);
        // Cap ambient background shader to ~20fps so GPU load stays near 0%
        if (now - lastRenderMs < 50) return;
        lastRenderMs = now;
        uniforms.uTime.value = clock.getElapsedTime();
        renderer?.render(scene, camera);
      };

      const startLoop = () => {
        if (!stopped && !isPaused() && frameId === 0) {
          clock.start();
          frameId = requestAnimationFrame(animate);
        }
      };

      const onVisibilityChange = () => {
        if (isPaused()) {
          if (frameId !== 0) {
            cancelAnimationFrame(frameId);
            frameId = 0;
          }
        } else {
          startLoop();
        }
      };

      document.addEventListener('visibilitychange', onVisibilityChange);
      window.addEventListener('focus', startLoop);
      // Render one initial frame immediately, then animate only when active
      uniforms.uTime.value = clock.getElapsedTime();
      renderer?.render(scene, camera);
      startLoop();

      const ro = new ResizeObserver(() => {
        if (!el || !renderer) return;
        const w = el.clientWidth;
        const h = el.clientHeight;
        if (w > 0 && h > 0) {
          renderer.setSize(w, h);
          renderer.render(scene, camera);
        }
      });
      ro.observe(el);

      return () => {
        stopped = true;
        cancelAnimationFrame(frameId);
        document.removeEventListener('visibilitychange', onVisibilityChange);
        window.removeEventListener('focus', startLoop);
        ro.disconnect();
        quad.geometry.dispose();
        material.dispose();
        if (renderer) {
          renderer.dispose();
          if (renderer.domElement.parentNode === el) {
            el.removeChild(renderer.domElement);
          }
        }
      };
    } catch {
      return undefined;
    }
  }, [lowPowerMode]);

  useEffect(() => {
    if (uniformsRef.current) {
      uniformsRef.current.uColorA.value.set(colorA);
      uniformsRef.current.uColorB.value.set(colorB);
      uniformsRef.current.uOpacity.value = opacity;
    }
  }, [colorA, colorB, opacity]);

  if (lowPowerMode) {
    return null;
  }

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 pointer-events-none overflow-hidden rounded-[inherit]"
      aria-hidden="true"
    />
  );
};
