import * as THREE from 'three';

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Builds a soft studio-style equirectangular environment map on a canvas and
 * converts it with PMREM so MeshPhysicalMaterial gets believable reflections.
 */
export function createEnvironment(renderer, opts = {}) {
  const base = opts.mid || '#0f2438';
  const highlight = opts.highlight || 'rgba(255,255,255,.92)';
  const rim = opts.rim || 'rgba(118,185,0,.45)';

  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = highlight;
  roundRect(ctx, 36, 30, 170, 46, 22);
  ctx.fill();
  roundRect(ctx, 296, 54, 136, 34, 16);
  ctx.fill();

  ctx.fillStyle = 'rgba(255,255,255,.28)';
  roundRect(ctx, 120, 96, 90, 22, 10);
  ctx.fill();

  ctx.fillStyle = rim;
  roundRect(ctx, 360, 168, 150, 70, 34);
  ctx.fill();
  roundRect(ctx, 20, 190, 90, 46, 22);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromEquirectangular(tex);
  tex.dispose();
  pmrem.dispose();

  return rt.texture;
}

export function fitCameraDistance(camera, radius, aspect, margin = 1.08) {
  const half = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const distV = radius / half;
  const distH = radius / (half * Math.max(aspect, 0.2));
  return Math.max(distV, distH) * margin;
}

export function smoothProfile(points, samples = 64) {
  const pts = points.map(([x, y]) => new THREE.Vector2(Math.max(0.001, x), y));
  const curve = new THREE.SplineCurve(pts);
  return curve.getPoints(samples).map((p) => new THREE.Vector2(Math.max(0.001, p.x), p.y));
}

export function makeLathe(points, segments = 56, samples = 64) {
  const geo = new THREE.LatheGeometry(smoothProfile(points, samples), segments);
  geo.computeVertexNormals();
  return geo;
}

export const prefersReducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;
