import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  createEnvironment,
  fitCameraDistance,
  prefersReducedMotion,
} from './gl-env.js';

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);
const damp = (current, target, lambda, dt) =>
  THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt));

const VIEWS = {
  'three-quarter': { yaw: 0.55, pitch: 0.04 },
  front: { yaw: 0, pitch: 0.02 },
  profile: { yaw: Math.PI / 2, pitch: 0.02 },
  xray: { yaw: 0, pitch: 0.02 },
};

export function initSkull(canvas, stage) {
  const api = { setView() {}, setBlueprint() {}, getView: () => 'three-quarter' };
  if (!canvas || !stage) return api;

  const loaderEl = stage.querySelector('#skull-loader');
  const pctEl = stage.querySelector('#skull-load-pct');
  const fallbackEl = stage.querySelector('#skull-fallback');
  const labelEls = Array.from(stage.querySelectorAll('.skull-label'));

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
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.9));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    scene.environment = createEnvironment(renderer, {
      top: '#173a63',
      mid: '#0a2139',
      bottom: '#04101d',
      highlight: 'rgba(195, 222, 255, .72)',
      rim: 'rgba(118, 185, 0, .35)',
    });

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    camera.position.set(0, 0.1, 3.5);
    const lookTarget = new THREE.Vector3(0, 0.02, 0);
    const desiredLookTarget = new THREE.Vector3(0, 0.02, 0);
    const desiredCameraPos = new THREE.Vector3(0, 0.06, 3.5);

    /* ---------- Lights ---------- */
    const hemi = new THREE.HemisphereLight(0xd6e6ff, 0x07131f, 0.8);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff8ee, 2.55);
    key.position.set(3.5, 5, 5.5);
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x4a9bff, 2.7);
    rim.position.set(-4.5, 1.4, -3.6);
    scene.add(rim);

    const greenLight = new THREE.PointLight(0x76b900, 2.2, 4.4, 2);
    greenLight.position.set(0, -1.08, 0.95);
    scene.add(greenLight);

    const fill = new THREE.PointLight(0xc2d8ff, 5, 8, 2);
    fill.position.set(0, 0.55, 2.6);
    scene.add(fill);

    /* ---------- Groups & blueprint base ---------- */
    const root = new THREE.Group();
    root.position.y = 0.06;
    scene.add(root);

    const modelGroup = new THREE.Group();
    root.add(modelGroup);

    const baseGroup = new THREE.Group();
    baseGroup.position.y = -1.08;
    root.add(baseGroup);

    const lineBlue = new THREE.LineBasicMaterial({
      color: 0x2e7bd6,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const lineGreen = new THREE.LineBasicMaterial({
      color: 0x76b900,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    });

    [0.92, 1.08, 1.22].forEach((radius, index) => {
      const points = [];
      for (let i = 0; i <= 128; i += 1) {
        const angle = (i / 128) * Math.PI * 2;
        points.push(new THREE.Vector3(
          Math.cos(angle) * radius,
          0,
          Math.sin(angle) * radius
        ));
      }
      const geometry = new THREE.BufferGeometry().setFromPoints(points);
      baseGroup.add(new THREE.Line(geometry, index === 1 ? lineGreen : lineBlue));
    });

    const tickPositions = [];
    for (let i = 0; i < 48; i += 1) {
      const angle = (i / 48) * Math.PI * 2;
      const r1 = i % 4 === 0 ? 1.24 : 1.29;
      tickPositions.push(
        Math.cos(angle) * r1, 0, Math.sin(angle) * r1,
        Math.cos(angle) * 1.34, 0, Math.sin(angle) * 1.34
      );
    }
    const tickGeometry = new THREE.BufferGeometry();
    tickGeometry.setAttribute('position', new THREE.Float32BufferAttribute(tickPositions, 3));
    baseGroup.add(new THREE.LineSegments(tickGeometry, new THREE.LineBasicMaterial({
      color: 0x3b8cff,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    })));

    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(1.36, 64),
      new THREE.MeshBasicMaterial({
        color: 0x0b3a66,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = -0.01;
    baseGroup.add(disc);

    /* ---------- Scan ring ---------- */
    const scanMat = new THREE.MeshBasicMaterial({
      color: 0x76b900,
      transparent: true,
      opacity: 0.3,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const scanRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.92, 0.006, 8, 128),
      scanMat
    );
    scanRing.rotation.x = Math.PI / 2;
    scanRing.position.y = -0.4;
    root.add(scanRing);

    /* ---------- Floating particles ---------- */
    const COUNT = 64;
    const positions = new Float32Array(COUNT * 3);
    const colors = new Float32Array(COUNT * 3);
    const cGreen = new THREE.Color('#76b900');
    const cBlue = new THREE.Color('#4a9bff');
    const cWhite = new THREE.Color('#ffffff');
    for (let i = 0; i < COUNT; i += 1) {
      const radius = 1.25 + Math.random() * 0.85;
      const angle = Math.random() * Math.PI * 2;
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 2.3;
      positions[i * 3 + 2] = Math.sin(angle) * radius;
      const mix = cGreen.clone().lerp(cBlue, Math.random());
      if (Math.random() < 0.35) mix.lerp(cWhite, 0.7);
      colors[i * 3] = mix.r;
      colors[i * 3 + 1] = mix.g;
      colors[i * 3 + 2] = mix.b;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    particleGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const particles = new THREE.Points(particleGeo, new THREE.PointsMaterial({
      size: 0.014,
      vertexColors: true,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
      sizeAttenuation: true,
    }));
    root.add(particles);

    /* ---------- State ---------- */
    const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reduceMotion = prefersReducedMotion();
    reduceQuery.addEventListener?.('change', (event) => { reduceMotion = event.matches; });

    let mesh = null;
    let wire = null;
    let material = null;
    let baseMap = null;
    let normalMap = null;
    let roughnessMap = null;
    let metalnessMap = null;

    let currentView = 'three-quarter';
    let blueprintOn = false;
    let loaded = false;
    let visible = true;

    let targetYaw = VIEWS['three-quarter'].yaw;
    let targetPitch = VIEWS['three-quarter'].pitch;
    let currentYaw = targetYaw;
    let currentPitch = targetPitch;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let spin = 0;
    let lastInteraction = performance.now();
    let elapsed = 0;
    let introZoom = true;
    let zoomToTeeth = false;
    let introDelay = 0.9;
    const wholeBodyTarget = new THREE.Vector3(0, 0.02, 0);
    const teethTarget = new THREE.Vector3(0, -0.46, 0.16);
    let fitDistance = 3.5;

    const labelPoints = {
      cranium: new THREE.Vector3(0.0, 0.56, 0.42),
      maxilla: new THREE.Vector3(0.0, -0.34, 0.70),
      mandible: new THREE.Vector3(0.0, -0.80, 0.54),
      enamel: new THREE.Vector3(0.0, -0.55, 0.82),
    };

    const applyMaterial = () => {
      if (!material) return;
      const mode = blueprintOn ? 'blueprint' : (currentView === 'xray' ? 'xray' : 'anatomy');
      stage.classList.toggle('is-xray', mode === 'xray');
      stage.classList.toggle('is-blueprint', mode === 'blueprint');

      if (mode === 'anatomy') {
        material.map = baseMap;
        material.normalMap = normalMap;
        material.roughnessMap = roughnessMap;
        material.metalnessMap = metalnessMap;
        material.color.set('#ffffff');
        material.emissive.set('#06121f');
        material.emissiveIntensity = 0.14;
        material.roughness = 0.55;
        material.metalness = 0.05;
        material.transparent = false;
        material.opacity = 1;
        material.depthWrite = true;
        material.side = THREE.FrontSide;
        if (wire) {
          wire.material.color.set(0x4aa3ff);
          wire.material.opacity = 0.1;
        }
      } else if (mode === 'blueprint') {
        material.map = null;
        material.normalMap = null;
        material.roughnessMap = null;
        material.metalnessMap = null;
        material.color.set('#081a2e');
        material.emissive.set('#1f6feb');
        material.emissiveIntensity = 0.55;
        material.roughness = 0.4;
        material.metalness = 0.2;
        material.transparent = false;
        material.opacity = 1;
        material.depthWrite = true;
        material.side = THREE.FrontSide;
        if (wire) {
          wire.material.color.set(0x66c2ff);
          wire.material.opacity = 0.42;
        }
      } else {
        material.map = null;
        material.normalMap = null;
        material.roughnessMap = null;
        material.metalnessMap = null;
        material.color.set('#8fd6ff');
        material.emissive.set('#1f6feb');
        material.emissiveIntensity = 0.85;
        material.roughness = 0.3;
        material.metalness = 0.05;
        material.transparent = true;
        material.opacity = 0.2;
        material.depthWrite = false;
        material.side = THREE.DoubleSide;
        if (wire) {
          wire.material.color.set(0x66c2ff);
          wire.material.opacity = 0.5;
        }
      }

      material.needsUpdate = true;
      if (wire) wire.material.needsUpdate = true;
    };

    /* ---------- Load model ---------- */
    const gltfLoader = new GLTFLoader();
    gltfLoader.load(
      'assets/models/skull.glb',
      (gltf) => {
        const model = gltf.scene;
        model.traverse((object) => {
          if (!object.isMesh) return;
          mesh = object;
          material = object.material;
          material.envMapIntensity = 0.72;
          material.roughness = 0.55;
          material.metalness = 0.05;
          material.color.set('#ffffff');
          material.emissive = new THREE.Color('#0b2a4a');
          material.emissiveIntensity = 0.14;
          baseMap = material.map;
          normalMap = material.normalMap;
          roughnessMap = material.roughnessMap;
          metalnessMap = material.metalnessMap;
          object.frustumCulled = true;

          const wireGeometry = new THREE.WireframeGeometry(object.geometry);
          wire = new THREE.LineSegments(wireGeometry, new THREE.LineBasicMaterial({
            color: 0x4aa3ff,
            transparent: true,
            opacity: 0.1,
            depthWrite: false,
          }));
          object.add(wire);
        });

        if (!mesh) {
          useFallback();
          return;
        }

        modelGroup.add(model);

        const box = new THREE.Box3().setFromObject(model);
        const center = box.getCenter(new THREE.Vector3());
        model.position.sub(center);

        applyMaterial();
        loaded = true;
        stage.classList.add('is-ready');
        if (pctEl) pctEl.textContent = '100%';
        window.setTimeout(() => {
          if (loaderEl) loaderEl.style.display = 'none';
        }, 500);
        resize();
        introZoom = true;
        zoomToTeeth = false;
        introDelay = reduceMotion ? 0 : 0.9;
        updateCameraGoal();
        dispatchZoom();
        if (reduceMotion) {
          introZoom = false;
          zoomToTeeth = true;
          updateCameraGoal();
          dispatchZoom();
        }
      },
      (event) => {
        if (pctEl && event.total) {
          pctEl.textContent = `${Math.min(99, Math.round((event.loaded / event.total) * 100))}%`;
        }
      },
      () => {
        useFallback();
      }
    );

    /* ---------- Interaction ---------- */
    const updatePointer = (event) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: clamp(((event.clientX - rect.left) / rect.width) * 2 - 1, -1, 1),
        y: clamp(((event.clientY - rect.top) / rect.height) * 2 - 1, -1, 1),
      };
    };
    let pointerX = 0;
    let pointerY = 0;
    let smoothPointerX = 0;
    let smoothPointerY = 0;

    canvas.addEventListener('pointerdown', (event) => {
      dragging = true;
      spin = 0;
      lastX = event.clientX;
      lastY = event.clientY;
      lastInteraction = performance.now();
      stage.classList.add('has-dragged');
      try { canvas.setPointerCapture(event.pointerId); } catch (_) { /* noop */ }
    });

    canvas.addEventListener('pointermove', (event) => {
      const p = updatePointer(event);
      pointerX = p.x;
      pointerY = p.y;
      if (!dragging) return;
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;
      targetYaw += dx * 0.007;
      targetPitch = clamp(targetPitch + dy * 0.004, -0.6, 0.6);
      spin = dx * 0.007;
      lastInteraction = performance.now();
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

    /* ---------- Resize ---------- */
    const applyCamera = () => {
      camera.position.copy(desiredCameraPos);
      camera.lookAt(lookTarget);
      camera.updateProjectionMatrix();
    };

    const getZoomedDistance = () => fitDistance * (window.innerWidth < 760 ? 0.72 : 0.62);

    const dispatchZoom = () => {
      stage.dispatchEvent(new CustomEvent('skullzoom', { detail: { zoomed: zoomToTeeth } }));
    };

    const updateCameraGoal = () => {
      desiredLookTarget.copy(zoomToTeeth ? teethTarget : wholeBodyTarget);
      const distance = zoomToTeeth ? getZoomedDistance() : fitDistance;
      desiredCameraPos.set(0, zoomToTeeth ? -0.08 : 0.06, distance);
    };

    const resize = () => {
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      if (!w || !h) return;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, w < 620 ? 1.6 : 1.9));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      fitDistance = fitCameraDistance(camera, 1.06, camera.aspect, 1.28);
      updateCameraGoal();
      if (!loaded) {
        lookTarget.copy(wholeBodyTarget);
        camera.position.set(0, 0.06, fitDistance);
        camera.lookAt(lookTarget);
      }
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

    const setZoom = (on) => {
      zoomToTeeth = Boolean(on);
      introZoom = false;
      updateCameraGoal();
      lastInteraction = performance.now();
      dispatchZoom();
    };

    stage.addEventListener('toggle-zoom', () => setZoom(!zoomToTeeth));
    stage.addEventListener('set-zoom', (event) => setZoom(Boolean(event.detail && event.detail.zoomed)));
    canvas.addEventListener('wheel', (event) => {
      if (!loaded || !event.ctrlKey) return;
      event.preventDefault();
      if (event.deltaY > 0) setZoom(false);
      if (event.deltaY < 0) setZoom(true);
    }, { passive: false });

    /* ---------- Public API ---------- */
    api.setView = (name) => {
      if (!VIEWS[name]) return;
      currentView = name;
      blueprintOn = false;
      const view = VIEWS[name];
      targetYaw = view.yaw;
      targetPitch = view.pitch;
      spin = 0;
      lastInteraction = performance.now();
      applyMaterial();
    };

    api.setBlueprint = (on) => {
      blueprintOn = Boolean(on);
      lastInteraction = performance.now();
      applyMaterial();
    };

    api.getView = () => currentView;

    /* ---------- Labels ---------- */
    const projected = new THREE.Vector3();
    const worldPoint = new THREE.Vector3();
    const frontNormal = new THREE.Vector3();
    const toCamera = new THREE.Vector3();

    const updateLabels = () => {
      if (!loaded || window.innerWidth < 760) {
        labelEls.forEach((el) => el.classList.remove('is-visible'));
        return;
      }
      const width = stage.clientWidth;
      const height = stage.clientHeight;
      frontNormal.set(0, 0, 1).transformDirection(modelGroup.matrixWorld);

      labelEls.forEach((el) => {
        const point = labelPoints[el.dataset.label];
        if (!point) {
          el.classList.remove('is-visible');
          return;
        }
        worldPoint.copy(point).applyMatrix4(modelGroup.matrixWorld);
        toCamera.copy(camera.position).sub(worldPoint).normalize();
        if (frontNormal.dot(toCamera) < 0.08) {
          el.classList.remove('is-visible');
          return;
        }
        projected.copy(point).applyMatrix4(modelGroup.matrixWorld).project(camera);
        if (projected.z > 1 || projected.z < -1) {
          el.classList.remove('is-visible');
          return;
        }
        const x = (projected.x * 0.5 + 0.5) * width;
        const y = (-projected.y * 0.5 + 0.5) * height;
        if (x < 10 || x > width - 92 || y < 44 || y > height - 78) {
          el.classList.remove('is-visible');
          return;
        }
        el.style.transform = `translate(${x}px, ${y}px) translate(0, -50%)`;
        el.classList.add('is-visible');
      });
    };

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

      if (introZoom && loaded) {
        introDelay -= dt;
        if (introDelay <= 0) {
          introZoom = false;
          zoomToTeeth = true;
          updateCameraGoal();
          dispatchZoom();
        }
      }

      if (!dragging) {
        if (!reduceMotion && !zoomToTeeth && !introZoom && now - lastInteraction > 3800) {
          targetYaw += 0.075 * dt;
        }
        if (Math.abs(spin) > 0.0002) {
          targetYaw += spin;
          spin *= Math.pow(0.9, dt * 60);
        }
      }

      currentYaw = damp(currentYaw, targetYaw, 5.2, dt);
      currentPitch = damp(currentPitch, targetPitch, 6, dt);

      modelGroup.rotation.y = currentYaw + smoothPointerX * 0.08;
      modelGroup.rotation.x = currentPitch + smoothPointerY * 0.04;

      lookTarget.lerp(desiredLookTarget, 1 - Math.exp(-2.8 * dt));
      desiredCameraPos.y = (zoomToTeeth ? -0.08 : 0.06);
      desiredCameraPos.z = zoomToTeeth ? getZoomedDistance() : fitDistance;
      camera.position.lerp(desiredCameraPos, 1 - Math.exp(-2.6 * dt));
      camera.lookAt(lookTarget);

      if (!reduceMotion) {
        scanRing.position.y = -0.86 + (Math.sin(elapsed * 0.62) * 0.5 + 0.5) * 1.55;
        scanMat.opacity = 0.2 + (Math.sin(elapsed * 1.2) * 0.5 + 0.5) * 0.16;
        scanRing.scale.setScalar(1 + Math.sin(elapsed * 1.2) * 0.012);
        particles.rotation.y = elapsed * 0.045;
        particles.position.y = Math.sin(elapsed * 0.5) * 0.04;
        baseGroup.rotation.y = Math.sin(elapsed * 0.15) * 0.02;
      }

      updateLabels();
      renderer.render(scene, camera);

      if (firstFrame) {
        firstFrame = false;
        requestAnimationFrame(() => stage.classList.add('is-ready'));
      }
    };

    requestAnimationFrame(tick);
  } catch (err) {
    useFallback();
  }

  return api;
}
