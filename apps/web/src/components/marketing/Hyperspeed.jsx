'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import './Hyperspeed.css';

const MAX_COLORS = 8;

function paletteColor(value, context) {
  context.fillStyle = '#000000';
  context.fillStyle = value;
  const hex = String(context.fillStyle);
  if (/^#[0-9a-f]{6}$/i.test(hex)) {
    const number = parseInt(hex.slice(1), 16);
    return new THREE.Color(((number >> 16) & 255) / 255, ((number >> 8) & 255) / 255, (number & 255) / 255);
  }
  return new THREE.Color(value);
}

export default function Hyperspeed({
  curve = 'winding',
  curvature = 1,
  speed = 1,
  boost = 3,
  fov = 90,
  boostFov = 130,
  lanes = 3,
  roadWidth = 10,
  medianWidth = 2,
  density = 40,
  trailLength = 1,
  lightSize = 1,
  poles = 20,
  poleHeight = 1,
  dust = 100,
  glow = 0.6,
  reflections = 0.5,
  roadOpacity = 0.1,
  steer = 0.35,
  tailColors = ['#2778ff', '#3e67c9', '#1a4e9c'],
  headColors = ['#55d7ff', '#75a9ff', '#0f86a8'],
  poleColors = ['#55d7ff'],
  roadColor = '#07111f',
  lineColor = '#3a73b8',
  background = 'transparent',
  interactive = true,
  boosting = false,
  onBoostStart = undefined,
  onBoostEnd = undefined,
  className = '',
  style = undefined,
}) {
  const containerRef = useRef(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'low-power' });
    } catch {
      container.dataset.webglFallback = 'true';
      return undefined;
    }

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const mobile = window.matchMedia('(max-width: 768px)').matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1 : 1.5));
    renderer.setSize(container.clientWidth, container.clientHeight, false);
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.domElement.setAttribute('aria-hidden', 'true');
    renderer.domElement.style.pointerEvents = 'none';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    if (background !== 'transparent') scene.background = new THREE.Color(background);
    const camera = new THREE.PerspectiveCamera(reducedMotion ? fov : fov, 1, 0.1, 180);
    camera.position.set(0, 5.2, 8);

    const safeDensity = Math.min(MAX_COLORS, density) === density ? Math.min(160, Math.max(0, density)) : 40;
    const carCount = mobile ? Math.round(safeDensity * 0.28) : Math.round(safeDensity * 0.7);
    const poleCount = mobile ? Math.round(Math.min(80, poles) * 0.35) : Math.min(80, poles);
    const dustCount = mobile ? Math.min(100, dust) : Math.min(1500, dust);

    const roadGeometry = new THREE.PlaneGeometry(roadWidth * 2 + medianWidth, 180, 1, 90);
    roadGeometry.rotateX(-Math.PI / 2);
    roadGeometry.translate(0, -0.02, -82);
    const roadMaterial = new THREE.MeshBasicMaterial({
      color: new THREE.Color(roadColor),
      transparent: roadOpacity < 1,
      opacity: Math.max(0.05, roadOpacity),
      depthWrite: roadOpacity >= 0.5,
    });
    const road = new THREE.Mesh(roadGeometry, roadMaterial);
    scene.add(road);

    const laneGroup = new THREE.Group();
    const lineMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color(lineColor), transparent: true, opacity: 0.5 });
    for (let lane = 1; lane < lanes * 2; lane += 1) {
      const x = -roadWidth + (lane * roadWidth * 2) / (lanes * 2);
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.018, 150), lineMaterial);
      line.position.set(x, 0.03, -72);
      laneGroup.add(line);
    }
    scene.add(laneGroup);

    const colorContext = document.createElement('canvas').getContext('2d');
    const tail = (tailColors.length ? tailColors : ['#2778ff']).map((color) => colorContext ? paletteColor(color, colorContext) : new THREE.Color(color));
    const head = (headColors.length ? headColors : ['#55d7ff']).map((color) => colorContext ? paletteColor(color, colorContext) : new THREE.Color(color));
    const polesPalette = (poleColors.length ? poleColors : ['#55d7ff']).map((color) => colorContext ? paletteColor(color, colorContext) : new THREE.Color(color));

    const streakGeometry = new THREE.BoxGeometry(0.045 * lightSize, 0.045 * lightSize, 5 * trailLength);
    const streakMaterials = [];
    const streaks = [];
    for (let index = 0; index < carCount; index += 1) {
      const onLeft = index % 2 === 0;
      const palette = onLeft ? tail : head;
      const material = new THREE.MeshBasicMaterial({
        color: palette[index % palette.length],
        transparent: true,
        opacity: glow > 0 ? Math.min(1, 0.75 + glow * 0.25) : 0.85,
      });
      streakMaterials.push(material);
      const streak = new THREE.Mesh(streakGeometry, material);
      const side = onLeft ? -1 : 1;
      const laneIndex = index % Math.max(1, lanes * 2);
      streak.position.set(side * (roadWidth / Math.max(1, lanes * 2)) * (laneIndex + 0.5), 0.18, -index * (150 / Math.max(1, carCount)));
      streaks.push(streak);
      scene.add(streak);
    }

    const poleGeometry = new THREE.CylinderGeometry(0.025 * poleHeight, 0.025 * poleHeight, 3 * poleHeight, 5);
    const poleMaterials = [];
    const poleMeshes = [];
    for (let index = 0; index < poleCount; index += 1) {
      for (const side of [-1, 1]) {
        const material = new THREE.MeshBasicMaterial({ color: polesPalette[index % polesPalette.length], transparent: true, opacity: 0.7 * reflections });
        poleMaterials.push(material);
        const pole = new THREE.Mesh(poleGeometry, material);
        pole.position.set(side * (roadWidth + 1.2), 1.5 * poleHeight, -index * (150 / Math.max(1, poleCount)));
        poleMeshes.push(pole);
        scene.add(pole);
      }
    }

    const dustPositions = new Float32Array(dustCount * 6);
    for (let index = 0; index < dustCount; index += 1) {
      const offset = index * 6;
      dustPositions[offset] = (Math.random() - 0.5) * roadWidth * 4;
      dustPositions[offset + 1] = 0.5 + Math.random() * 8;
      dustPositions[offset + 2] = -Math.random() * 150;
      dustPositions[offset + 3] = dustPositions[offset];
      dustPositions[offset + 4] = dustPositions[offset + 1];
      dustPositions[offset + 5] = dustPositions[offset + 2] - (reducedMotion ? 0 : 2);
    }
    const dustGeometry = new THREE.BufferGeometry();
    dustGeometry.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    const dustMaterial = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.12 });
    const dustLines = new THREE.LineSegments(dustGeometry, dustMaterial);
    scene.add(dustLines);

    const resize = () => {
      const width = Math.max(1, container.clientWidth);
      const height = Math.max(1, container.clientHeight);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1 : 1.5));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };

    let visible = true;
    let held = false;
    let boostAmount = 0;
    let pointerX = 0;
    let pointerY = 0;
    let animationFrame = 0;
    let previous = performance.now();

    const intersectionObserver = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? false;
      if (visible && !reducedMotion) animationFrame ||= window.requestAnimationFrame(render);
    }, { rootMargin: '200px' });
    intersectionObserver.observe(container);

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);

    const setHeld = (nextHeld) => {
      if (!interactive || held === nextHeld) return;
      held = nextHeld;
      if (held) onBoostStart?.();
      else onBoostEnd?.();
    };
    const pointerDown = (event) => { if (event.pointerType !== 'mouse' || event.button === 0) setHeld(true); };
    const pointerMove = (event) => {
      if (!interactive) return;
      const rect = container.getBoundingClientRect();
      pointerX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
      pointerY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
    };
    const pointerUp = () => setHeld(false);

    container.addEventListener('pointerdown', pointerDown);
    container.addEventListener('pointermove', pointerMove);
    container.addEventListener('pointerleave', pointerUp);
    window.addEventListener('pointerup', pointerUp);

    resize();

    function render(now = performance.now()) {
      animationFrame = 0;
      if (!visible) return;
      const dt = Math.min(0.05, (now - previous) / 1000);
      previous = now;
      const targetBoost = (held || boosting) ? 1 : 0;
      boostAmount += (targetBoost - boostAmount) * (1 - Math.exp(-dt * 4));

      const pace = reducedMotion ? 0 : speed * (1 + (boost - 1) * boostAmount);
      camera.position.x += (pointerX * steer * roadWidth * 0.12 - camera.position.x) * 0.05;
      camera.position.y += (5.2 - pointerY * steer * 1.2 - camera.position.y) * 0.05;
      camera.fov += ((reducedMotion ? fov : fov + (boostFov - fov) * boostAmount) - camera.fov) * 0.08;
      camera.updateProjectionMatrix();

      for (let index = 0; index < streaks.length; index += 1) {
        const streak = streaks[index];
        streak.position.z += pace * (index % 2 === 0 ? 7 : 9) * dt;
        if (streak.position.z > 18) streak.position.z -= 150;
        if (curve === 'winding') streak.position.x += Math.sin(now * 0.0002 + index) * curvature * 0.002;
      }
      for (let index = 0; index < poleMeshes.length; index += 1) {
        const pole = poleMeshes[index];
        pole.position.z += pace * 12 * dt;
        if (pole.position.z > 18) pole.position.z -= 150;
      }
      dustLines.position.z += reducedMotion ? 0 : pace * 18 * dt;
      if (dustLines.position.z > 150) dustLines.position.z -= 150;

      renderer.render(scene, camera);
      if (!reducedMotion && visible) animationFrame = window.requestAnimationFrame(render);
    }

    if (reducedMotion) renderer.render(scene, camera);
    else animationFrame = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(animationFrame);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      container.removeEventListener('pointerdown', pointerDown);
      container.removeEventListener('pointermove', pointerMove);
      container.removeEventListener('pointerleave', pointerUp);
      window.removeEventListener('pointerup', pointerUp);
      streaks.forEach((mesh) => scene.remove(mesh));
      poleMeshes.forEach((mesh) => scene.remove(mesh));
      streakGeometry.dispose();
      poleGeometry.dispose();
      dustGeometry.dispose();
      roadGeometry.dispose();
      lineMaterial.dispose();
      roadMaterial.dispose();
      dustMaterial.dispose();
      streakMaterials.forEach((material) => material.dispose());
      poleMaterials.forEach((material) => material.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [boost, boosting, curve, curvature, density, dust, fov, boostFov, glow, headColors, interactive, lanes, lineColor, medianWidth, onBoostEnd, onBoostStart, poles, poleHeight, reflections, roadColor, roadOpacity, roadWidth, speed, steer, tailColors, poleColors, trailLength, lightSize, background]);

  return <div ref={containerRef} className={`hyperspeed${className ? ` ${className}` : ''}`} style={style} />;
}

export { Hyperspeed };