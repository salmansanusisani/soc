import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  createEnvironment,
  makeLathe,
  fitCameraDistance,
  prefersReducedMotion,
} from './gl-env.js';

const LAYER_VIEWS = {
  enamel: { enamel: 1.00, dentin: 0.00, pulp: 0.00, glow: 0.30 },
  dentin: { enamel: 0.10, dentin: 1.00, pulp: 0.00, glow: 0.40 },
  pulp: { enamel: 0.10, dentin: 0.08, pulp: 1.00, glow: 1.00 },
  xray: { enamel: 0.05, dentin: 0.05, pulp: 0.90, glow: 0.85 },
};

const PULP_CHAMBER = [
  [0.001, -0.02], [0.16, 0.02], [0.27, 0.18], [0.30, 0.44],
  [0.25, 0.70], [0.14, 0.88], [0.001, 0.94],
];

const PULP_CANAL = [
  [0.001, -0.80], [0.022, -0.74], [0.045, -0.52], [0.058, -0.26],
  [0.065, -0.02], [0.001, 0.10],
];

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
    renderer.toneMappingExposure = 1.0;
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    scene.environment = createEnvironment(renderer, {
      top: '#c7e9fa',
      mid: '#62add8',
      bottom: '#2f7da9',
      highlight: 'rgba(255, 255, 255, .95)',
      rim: 'rgba(118, 185, 0, .3)',
    });

    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);

    const key = new THREE.DirectionalLight(0xffffff, 2.25);
    key.position.set(-2.4, 4.2, 5.0);
    scene.add(key);

    const fill = new THREE.DirectionalLight(0xffffff, 0.55);
    fill.position.set(3.4, 1.0, 3.2);
    scene.add(fill);

    const blueRim = new THREE.PointLight(0x2f8fd8, 8, 16, 2);
    blueRim.position.set(2.4, 0.6, -2.2);
    scene.add(blueRim);

    const greenRim = new THREE.PointLight(0x76b900, 2, 16, 2);
    greenRim.position.set(-2.3, 0.4, -2.4);
    scene.add(greenRim);

    const tooth = new THREE.Group();
    scene.add(tooth);

    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x0b3552,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.95, 64), shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(1, 0.42, 1);
    shadow.position.set(0, -1.2, 0);
    scene.add(shadow);

    const pulpMat = new THREE.MeshStandardMaterial({
      color: 0xc9695f,
      emissive: 0x7f2b2b,
      emissiveIntensity: 0.3,
      roughness: 0.42,
      metalness: 0,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const dentinMat = new THREE.MeshStandardMaterial({
      color: 0xe6c89a,
      roughness: 0.62,
      metalness: 0,
      envMapIntensity: 0.45,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    let outerMat = null;
    let dentinMesh = null;
    let pulpGroup = null;

    const buildPulp = (model) => {
      const chamberGeo = makeLathe(PULP_CHAMBER, 32, 40);
      const canalGeo = makeLathe(PULP_CANAL, 20, 28);
      const group = new THREE.Group();
      const chamber = new THREE.Mesh(chamberGeo, pulpMat);
      chamber.renderOrder = 1;
      group.add(chamber);

      const canalPositions = [
        { x: -0.2, y: -0.12, rz: 0.03, k: 0.9 },
        { x: 0.0, y: -0.18, rz: 0, k: 1.0 },
        { x: 0.2, y: -0.12, rz: -0.03, k: 0.9 },
      ];
      canalPositions.forEach(({ x, y, rz, k }) => {
        const canal = new THREE.Mesh(canalGeo, pulpMat);
        canal.position.set(x, y, 0);
        canal.rotation.z = rz;
        canal.scale.setScalar(0.72 * k);
        canal.renderOrder = 1;
        group.add(canal);
      });

      group.scale.set(0.92, 1.12, 0.92);
      group.position.y = 0.06;
      group.visible = false;
      model.add(group);
      return group;
    };

    let modelReady = false;
    const loader = new GLTFLoader();
    loader.load(
      'assets/models/tooth.glb',
      (gltf) => {
        const source = gltf.scene;
        const box = new THREE.Box3().setFromObject(source);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const scale = 2.45 / (size.y || 1);

        let sourceMesh = null;
        source.traverse((obj) => {
          if (obj.isMesh && !sourceMesh) sourceMesh = obj;
        });
        if (!sourceMesh) {
          useFallback();
          return;
        }

        outerMat = sourceMesh.material.clone();
        outerMat.transparent = true;
        outerMat.opacity = 1;
        outerMat.depthWrite = true;
        outerMat.envMapIntensity = 0.65;
        outerMat.side = THREE.FrontSide;
        sourceMesh.material = outerMat;
        sourceMesh.renderOrder = 3;
        sourceMesh.frustumCulled = false;

        dentinMesh = sourceMesh.clone();
        dentinMesh.material = dentinMat;
        dentinMesh.scale.multiplyScalar(0.955);
        dentinMesh.renderOrder = 2;
        dentinMesh.visible = false;
        sourceMesh.parent.add(dentinMesh);

        const inner = new THREE.Group();
        inner.add(source);
        inner.position.copy(center).negate();

        const model = new THREE.Group();
        model.add(inner);
        model.scale.setScalar(scale);
        tooth.add(model);

        pulpGroup = buildPulp(model);

        modelReady = true;
        if (pctEl) pctEl.textContent = '100%';
        requestAnimationFrame(() => stage.classList.add('is-ready'));
        window.setTimeout(() => {
          if (loaderEl) loaderEl.style.display = 'none';
        }, 400);
      },
      (event) => {
        if (!pctEl || !event.total) return;
        const pct = Math.max(8, Math.min(99, Math.round((event.loaded / event.total) * 100)));
        pctEl.textContent = `${pct}%`;
      },
      () => useFallback()
    );

    /* ---------- State & interaction ---------- */
    const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reduceMotion = prefersReducedMotion();
    reduceQuery.addEventListener?.('change', (event) => { reduceMotion = event.matches; });

    let activeLayer = 'enamel';
    const current = { enamel: 1, dentin: 0, pulp: 0, glow: 0.3 };

    let visible = true;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let spin = 0;
    let targetYaw = 0;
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
      const dist = fitCameraDistance(camera, 1.5, camera.aspect, 1.04);
      camera.position.set(0, dist * 0.06, dist * 0.99);
      camera.lookAt(0, 0.02, 0);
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

    const tick = (now) => {
      requestAnimationFrame(tick);
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      if (!visible || document.hidden) return;

      elapsed += dt;
      smoothPointerX = damp(smoothPointerX, pointerX, 3, dt);
      smoothPointerY = damp(smoothPointerY, pointerY, 3, dt);

      if (!dragging) {
        if (!reduceMotion) targetYaw += 0.03 * dt;
        if (Math.abs(spin) > 0.0002) {
          targetYaw += spin;
          spin *= Math.pow(0.9, dt * 60);
        }
      }

      currentYaw = damp(currentYaw, targetYaw, 5.5, dt);
      currentTilt = damp(currentTilt, targetTilt, 6, dt);

      tooth.rotation.y = currentYaw + smoothPointerX * 0.14;
      tooth.rotation.x = currentTilt + smoothPointerY * 0.06;
      tooth.position.y = 0.04 + (reduceMotion ? 0 : Math.sin(elapsed * 0.8) * 0.015);

      const view = LAYER_VIEWS[activeLayer] || LAYER_VIEWS.enamel;
      current.enamel = damp(current.enamel, view.enamel, 5, dt);
      current.dentin = damp(current.dentin, view.dentin, 5, dt);
      current.pulp = damp(current.pulp, view.pulp, 5, dt);
      current.glow = damp(current.glow, view.glow, 5, dt);

      if (modelReady && outerMat) {
        outerMat.opacity = current.enamel;
        outerMat.depthWrite = current.enamel > 0.9;

        dentinMat.opacity = current.dentin;
        dentinMat.depthWrite = current.dentin > 0.9;
        if (dentinMesh) dentinMesh.visible = current.dentin > 0.02;

        pulpMat.opacity = current.pulp;
        pulpMat.emissiveIntensity = current.glow;
        if (pulpGroup) pulpGroup.visible = current.pulp > 0.02;
      }
      stage.classList.toggle('is-xray', activeLayer === 'xray');

      renderer.render(scene, camera);
    };

    requestAnimationFrame(tick);
  } catch (err) {
    useFallback();
  }

  return api;
}
