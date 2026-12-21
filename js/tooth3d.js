import * as THREE from 'three';
import {
  createEnvironment,
  makeLathe,
  fitCameraDistance,
  prefersReducedMotion,
} from './gl-env.js';

/* Molar anatomy profiles — [radius, y], centred around origin */
const CROWN_PROFILE = [
  [0.001, -0.30], [0.34, -0.29], [0.50, -0.20], [0.57, -0.02], [0.62, 0.20],
  [0.64, 0.44], [0.62, 0.64], [0.54, 0.80], [0.40, 0.90], [0.22, 0.94],
  [0.001, 0.90],
];

/* Molar root — thick, blunt, rounded apex with a slight natural curve */
const ROOT_PROFILE = [
  [0.001, -0.82], [0.07, -0.81], [0.13, -0.77], [0.17, -0.68],
  [0.20, -0.50], [0.22, -0.28], [0.24, -0.05], [0.24, 0.10],
  [0.001, 0.18],
];

const PULP_CHAMBER = [
  [0.001, -0.04], [0.14, -0.01], [0.25, 0.16], [0.28, 0.42],
  [0.22, 0.64], [0.12, 0.78], [0.001, 0.84],
];

const PULP_CANAL = [
  [0.001, -0.76], [0.02, -0.70], [0.042, -0.48], [0.055, -0.24],
  [0.06, -0.02], [0.001, 0.06],
];

const LAYER_VIEWS = {
  enamel: { enamel: 0.72, dentin: 0.58, pulp: 0.06, glow: 0.45 },
  dentin: { enamel: 0.14, dentin: 1.00, pulp: 0.22, glow: 0.65 },
  pulp: { enamel: 0.10, dentin: 0.16, pulp: 1.00, glow: 1.25 },
  xray: { enamel: 0.06, dentin: 0.24, pulp: 0.92, glow: 1.05 },
};

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);
const damp = (current, target, lambda, dt) =>
  THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt));

export function initToothExplorer(canvas, stage) {
  const api = { setLayer() {}, getLayer: () => 'enamel' };
  if (!canvas || !stage) return api;

  const loaderEl = stage.querySelector('#tooth-loader');
  const pctEl = stage.querySelector('#tooth-load-pct');
  const fallbackEl = stage.querySelector('#tooth-fallback');

  const useFallback = () => {
    stage.classList.add('is-fallback');
    if (loaderEl) loaderEl.style.display = 'none';
    if (fallbackEl) fallbackEl.hidden = false;
  };

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
  } catch (err) {
    useFallback();
    return api;
  }

  try {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    scene.environment = createEnvironment(renderer, {
      top: '#0b2f55',
      mid: '#071a2e',
      bottom: '#020a12',
      highlight: 'rgba(255, 255, 255, .95)',
      rim: 'rgba(118, 185, 0, .65)',
    });

    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);

    /* ---------- Lights ---------- */
    const key = new THREE.DirectionalLight(0xffffff, 2.7);
    key.position.set(2.6, 4.2, 4.2);
    scene.add(key);

    const fill = new THREE.DirectionalLight(0x9fd0ff, 1.1);
    fill.position.set(-3.2, 1.2, 3);
    scene.add(fill);

    const blueRim = new THREE.PointLight(0x1f6feb, 22, 16, 2);
    blueRim.position.set(-2.5, 0.6, -2.2);
    scene.add(blueRim);

    const greenRim = new THREE.PointLight(0x76b900, 22, 16, 2);
    greenRim.position.set(2.3, 0.4, -2.4);
    scene.add(greenRim);

    /* ---------- Materials (render order: pulp → dentin → enamel) ---------- */
    const enamelMat = new THREE.MeshPhysicalMaterial({
      color: 0xf6faff,
      roughness: 0.14,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.05,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const dentinMat = new THREE.MeshStandardMaterial({
      color: 0xead9bb,
      roughness: 0.62,
      metalness: 0,
      envMapIntensity: 0.45,
      transparent: true,
      opacity: 0.3,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const pulpMat = new THREE.MeshStandardMaterial({
      color: 0x5b8f00,
      emissive: 0x76b900,
      emissiveIntensity: 0.5,
      roughness: 0.4,
      metalness: 0,
      transparent: true,
      opacity: 0.1,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    /* ---------- Geometry ---------- */
    const crownGeo = makeLathe(CROWN_PROFILE, 72, 96);
    const rootGeo = makeLathe(ROOT_PROFILE, 40, 48);

    /* Subtle molar cusps: four soft lobes across the occlusal surface */
    const crownPos = crownGeo.attributes.position;
    const smoothstep = (a, b, x) => {
      const t = clamp((x - a) / (b - a), 0, 1);
      return t * t * (3 - 2 * t);
    };
    for (let i = 0; i < crownPos.count; i += 1) {
      const x = crownPos.getX(i);
      const y = crownPos.getY(i);
      const z = crownPos.getZ(i);
      const radius = Math.hypot(x, z);
      if (radius < 0.002) continue;
      const weight = smoothstep(0.28, 0.86, y) * (1 - 0.55 * smoothstep(0.88, 0.94, y));
      const cusps = 1 + 0.065 * Math.cos(4 * Math.atan2(z, x)) * weight;
      crownPos.setX(i, x * cusps);
      crownPos.setZ(i, z * cusps);
    }
    crownGeo.computeVertexNormals();
    const chamberGeo = makeLathe(PULP_CHAMBER, 40, 48);
    const canalGeo = makeLathe(PULP_CANAL, 24, 32);

    const tooth = new THREE.Group();
    scene.add(tooth);

    const rootTransforms = [
      { x: -0.32, y: -0.23, rz: 0.07, k: 0.86, bend: 0.07 },
      { x: 0.0, y: -0.31, rz: 0, k: 1.0, bend: 0 },
      { x: 0.32, y: -0.23, rz: -0.07, k: 0.86, bend: -0.07 },
    ];

    const makeShell = (mat, renderOrder, inset, rootScale, withRoots) => {
      const group = new THREE.Group();
      const crown = new THREE.Mesh(crownGeo, mat);
      crown.scale.setScalar(inset);
      crown.position.y = (1 - inset) * 0.1;
      crown.renderOrder = renderOrder;
      group.add(crown);
      if (withRoots) {
        rootTransforms.forEach(({ x, y, rz, k, bend }) => {
          const root = new THREE.Mesh(rootGeo.clone(), mat);
          const pos = root.geometry.attributes.position;
          for (let i = 0; i < pos.count; i++) {
            const yy = pos.getY(i);
            const t = clamp((-yy) / 0.82, 0, 1);
            pos.setX(i, pos.getX(i) + bend * t * t);
            pos.setZ(i, pos.getZ(i) + 0.025 * t * t);
          }
          root.geometry.computeVertexNormals();
          root.position.set(x * inset, y, 0);
          root.rotation.z = rz;
          root.scale.setScalar(inset * rootScale * k);
          root.renderOrder = renderOrder;
          group.add(root);
        });
      }
      return group;
    };

    // Enamel covers the crown only; dentin forms the crown and all three roots.
    tooth.add(makeShell(enamelMat, 3, 1, 1, false));
    tooth.add(makeShell(dentinMat, 2, 0.90, 0.95, true));

    const pulpGroup = new THREE.Group();
    const chamber = new THREE.Mesh(chamberGeo, pulpMat);
    chamber.renderOrder = 1;
    pulpGroup.add(chamber);
    rootTransforms.forEach(({ x, y, rz, k, bend }) => {
      const canal = new THREE.Mesh(canalGeo.clone(), pulpMat);
      const pos = canal.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const yy = pos.getY(i);
        const t = clamp((-yy) / 0.76, 0, 1);
        pos.setX(i, pos.getX(i) + bend * 0.6 * t * t);
        pos.setZ(i, pos.getZ(i) + 0.02 * t * t);
      }
      canal.geometry.computeVertexNormals();
      canal.position.set(x * 0.78, y, 0);
      canal.rotation.z = rz;
      canal.scale.setScalar(0.72 * k);
      canal.renderOrder = 1;
      pulpGroup.add(canal);
    });
    tooth.add(pulpGroup);

    /* ---------- Base halo rings ---------- */
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x1f6feb,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.007, 8, 120), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -1.04;
    scene.add(ring);

    const ringMat2 = new THREE.MeshBasicMaterial({
      color: 0x76b900,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.005, 6, 120), ringMat2);
    ring2.rotation.x = Math.PI / 2;
    ring2.position.y = -1.04;
    scene.add(ring2);

    const scanMat = new THREE.MeshBasicMaterial({
      color: 0x76b900,
      transparent: true,
      opacity: 0.25,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const scanRing = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.006, 8, 120), scanMat);
    scanRing.rotation.x = Math.PI / 2;
    scanRing.position.y = 0;
    scene.add(scanRing);

    /* ---------- Floating dust ---------- */
    const COUNT = 42;
    const dustPositions = new Float32Array(COUNT * 3);
    const dustColors = new Float32Array(COUNT * 3);
    const cGreen = new THREE.Color('#76b900');
    const cBlue = new THREE.Color('#4a9bff');
    const cWhite = new THREE.Color('#ffffff');
    for (let i = 0; i < COUNT; i += 1) {
      const radius = 1.5 + Math.random() * 1.2;
      const angle = Math.random() * Math.PI * 2;
      dustPositions[i * 3] = Math.cos(angle) * radius;
      dustPositions[i * 3 + 1] = (Math.random() - 0.5) * 3;
      dustPositions[i * 3 + 2] = Math.sin(angle) * radius;
      const mix = cGreen.clone().lerp(cBlue, Math.random());
      if (Math.random() < 0.4) mix.lerp(cWhite, 0.75);
      dustColors[i * 3] = mix.r;
      dustColors[i * 3 + 1] = mix.g;
      dustColors[i * 3 + 2] = mix.b;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    dustGeo.setAttribute('color', new THREE.BufferAttribute(dustColors, 3));
    const dustMat = new THREE.PointsMaterial({
      size: 0.024,
      vertexColors: true,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const dust = new THREE.Points(dustGeo, dustMat);
    scene.add(dust);

    /* ---------- State & interaction ---------- */
    const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reduceMotion = prefersReducedMotion();
    reduceQuery.addEventListener?.('change', (event) => { reduceMotion = event.matches; });

    let activeLayer = 'enamel';
    const current = { enamel: 0.72, dentin: 0.58, pulp: 0.06, glow: 0.45 };

    let visible = true;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let spin = 0;
    let targetYaw = 0.22;
    let targetTilt = 0;
    let currentYaw = targetYaw;
    let currentTilt = 0;
    let pointerX = 0;
    let pointerY = 0;
    let smoothPointerX = 0;
    let smoothPointerY = 0;
    let elapsed = 0;

    const updatePointer = (event) => {
      const rect = canvas.getBoundingClientRect();
      pointerX = clamp(((event.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
      pointerY = clamp(((event.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
    };

    canvas.addEventListener('pointerdown', (event) => {
      dragging = true;
      spin = 0;
      lastX = event.clientX;
      lastY = event.clientY;
      stage.classList.add('has-dragged');
      try { canvas.setPointerCapture(event.pointerId); } catch (_) { /* noop */ }
    });

    canvas.addEventListener('pointermove', (event) => {
      updatePointer(event);
      if (!dragging) return;
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;
      targetYaw += dx * 0.0085;
      targetTilt = clamp(targetTilt + dy * 0.004, -0.55, 0.55);
      spin = dx * 0.0085;
    });

    const endDrag = (event) => {
      if (!dragging) return;
      dragging = false;
      try {
        if (event && event.pointerId !== undefined && canvas.hasPointerCapture(event.pointerId)) {
          canvas.releasePointerCapture(event.pointerId);
        }
      } catch (_) { /* noop */ }
    };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('pointerleave', () => {
      pointerX = 0;
      pointerY = 0;
    });

    /* ---------- Resize / camera framing ---------- */
    const resize = () => {
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      if (!w || !h) return;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, w < 620 ? 1.55 : 1.8));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      const dist = fitCameraDistance(camera, 1.15, camera.aspect, 1.08);
      camera.position.set(0, dist * 0.13, dist * 0.98);
      camera.lookAt(0, -0.04, 0);
      camera.updateProjectionMatrix();
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(stage);
    resize();

    const intersectionObserver = new IntersectionObserver(
      (entries) => { visible = entries[0].isIntersecting; },
      { threshold: 0.01 }
    );
    intersectionObserver.observe(stage);

    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      useFallback();
    });

    api.setLayer = (name) => {
      if (LAYER_VIEWS[name]) activeLayer = name;
    };
    api.getLayer = () => activeLayer;

    /* ---------- Render loop ---------- */
    let lastTime = performance.now();
    let firstFrame = true;

    const tick = (now) => {
      requestAnimationFrame(tick);
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      if (!visible || document.hidden) return;

      elapsed += dt;
      smoothPointerX = damp(smoothPointerX, pointerX, 3, dt);
      smoothPointerY = damp(smoothPointerY, pointerY, 3, dt);

      if (!dragging) {
        if (!reduceMotion) targetYaw += 0.12 * dt;
        if (Math.abs(spin) > 0.0002) {
          targetYaw += spin;
          spin *= Math.pow(0.9, dt * 60);
        }
      }

      currentYaw = damp(currentYaw, targetYaw, 5.5, dt);
      currentTilt = damp(currentTilt, targetTilt, 6, dt);

      tooth.rotation.y = currentYaw + smoothPointerX * 0.14;
      tooth.rotation.x = currentTilt + smoothPointerY * 0.06;
      tooth.position.y = 0.04 + (reduceMotion ? 0 : Math.sin(elapsed * 0.8) * 0.03);

      const view = LAYER_VIEWS[activeLayer] || LAYER_VIEWS.enamel;
      current.enamel = damp(current.enamel, view.enamel, 4.5, dt);
      current.dentin = damp(current.dentin, view.dentin, 4.5, dt);
      current.pulp = damp(current.pulp, view.pulp, 4.5, dt);
      current.glow = damp(current.glow, view.glow, 4.5, dt);

      enamelMat.opacity = current.enamel;
      dentinMat.opacity = current.dentin;
      pulpMat.opacity = current.pulp;
      pulpMat.emissiveIntensity = current.glow;
      pulpGroup.visible = current.pulp > 0.02;
      stage.classList.toggle('is-xray', activeLayer === 'xray');

      if (!reduceMotion) {
        ringMat.opacity = 0.32 + (Math.sin(elapsed * 1.2) * 0.5 + 0.5) * 0.24;
        ring.scale.setScalar(1 + Math.sin(elapsed * 1.2) * 0.015);
        ring2.rotation.z = elapsed * 0.12;
        scanRing.position.y = -0.92 + (Math.sin(elapsed * 0.55) * 0.5 + 0.5) * 1.78;
        scanMat.opacity = 0.14 + (Math.sin(elapsed * 1.1) * 0.5 + 0.5) * 0.16;
        dust.rotation.y = elapsed * 0.06;
        dust.position.y = Math.sin(elapsed * 0.5) * 0.06;
      }

      renderer.render(scene, camera);

      if (firstFrame) {
        firstFrame = false;
        if (pctEl) pctEl.textContent = '100%';
        requestAnimationFrame(() => stage.classList.add('is-ready'));
        window.setTimeout(() => {
          if (loaderEl) loaderEl.style.display = 'none';
        }, 400);
      }
    };

    requestAnimationFrame(tick);
  } catch (err) {
    useFallback();
  }

  return api;
}
