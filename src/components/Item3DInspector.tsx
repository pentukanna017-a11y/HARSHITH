import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Box, ChevronDown, ChevronUp, Layers, RotateCcw } from 'lucide-react';

type InspectorAssetId = 'desk' | 'phone' | 'wallet' | 'bottle' | 'earbuds';
type CameraPreset = 'overview' | 'closeup' | 'top';

const ASSETS: { id: InspectorAssetId; label: string; subtitle: string }[] = [
  { id: 'desk', label: 'Campus Desk', subtitle: 'Central security & handover booth' },
  { id: 'phone', label: 'Smartphone', subtitle: 'Bumper case + screen + camera island' },
  { id: 'wallet', label: 'Bifold Wallet', subtitle: 'Stitched leather + ID & transit cards' },
  { id: 'bottle', label: 'Steel Flask', subtitle: 'Insulated body + cap + carrying loop' },
  { id: 'earbuds', label: 'Earbuds Case', subtitle: 'Charging pod + twin acoustic buds' },
];

function createCanvasSurfaceTexture(baseHex: string, accentHex: string, pattern: 'grain' | 'grid' | 'matte') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 256);
    if (pattern === 'grid') {
      ctx.strokeStyle = accentHex;
      ctx.lineWidth = 1;
      for (let i = 0; i <= 256; i += 32) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, 256);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(256, i);
        ctx.stroke();
      }
    } else if (pattern === 'grain') {
      ctx.fillStyle = accentHex;
      for (let i = 0; i < 650; i += 1) {
        const x = (i * 73) % 256;
        const y = (i * 137) % 256;
        ctx.fillRect(x, y, 2, 1);
      }
    } else {
      ctx.fillStyle = accentHex;
      for (let i = 0; i < 320; i += 1) {
        const x = (i * 53) % 256;
        const y = (i * 97) % 256;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function buildCompositeAsset(id: InspectorAssetId, wireframe: boolean): {
  group: THREE.Group;
  explodeOffsets: Map<THREE.Object3D, THREE.Vector3>;
} {
  const group = new THREE.Group();
  const explodeOffsets = new Map<THREE.Object3D, THREE.Vector3>();

  const register = (mesh: THREE.Object3D, offset: [number, number, number]) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    explodeOffsets.set(mesh, new THREE.Vector3(offset[0], offset[1], offset[2]));
  };

  if (id === 'desk') {
    const woodTex = createCanvasSurfaceTexture('#3b2f2f', '#4e3e3e', 'grain');
    const slateMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.55, metalness: 0.25, wireframe });
    const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.65, metalness: 0.05, wireframe });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: '#93c5fd', transmission: 0.55, roughness: 0.12, transparent: true, opacity: 0.72, wireframe });
    const badgeMat = new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.35, metalness: 0.3, wireframe });
    const glowMat = new THREE.MeshStandardMaterial({ color: '#10b981', emissive: '#059669', emissiveIntensity: 0.8, roughness: 0.3, wireframe });

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, 1.5), slateMat);
    plinth.position.set(0, 0.07, 0);
    register(plinth, [0, -0.35, 0]);

    const frontCounter = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.85, 0.9), woodMat);
    frontCounter.position.set(0, 0.56, 0);
    register(frontCounter, [0, 0, 0]);

    const topSlab = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.1, 1.05), slateMat);
    topSlab.position.set(0, 1.04, 0.02);
    register(topSlab, [0, 0.45, 0]);

    const screenShield = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.62, 0.05), glassMat);
    screenShield.position.set(0, 1.4, 0.28);
    register(screenShield, [0, 0.75, 0.35]);

    const beaconPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.9, 16), slateMat);
    beaconPost.position.set(-0.92, 1.5, -0.25);
    register(beaconPost, [-0.45, 0.4, -0.2]);

    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.32, 0.08), badgeMat);
    signBoard.position.set(-0.62, 1.82, -0.25);
    register(signBoard, [-0.5, 0.85, -0.25]);

    const scannerPad = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.06, 0.35), glowMat);
    scannerPad.position.set(0.55, 1.12, 0.16);
    register(scannerPad, [0.4, 0.6, 0.25]);

    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.45), badgeMat);
    tray.position.set(-0.15, 1.13, 0.05);
    register(tray, [-0.15, 0.55, 0.1]);

    return { group, explodeOffsets };
  }

  if (id === 'phone') {
    const matteTex = createCanvasSurfaceTexture('#1e293b', '#334155', 'matte');
    const bodyMat = new THREE.MeshStandardMaterial({ map: matteTex, roughness: 0.4, metalness: 0.65, wireframe });
    const bumperMat = new THREE.MeshStandardMaterial({ color: '#3b82f6', roughness: 0.45, metalness: 0.15, wireframe });
    const screenMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.12, metalness: 0.2, emissive: '#1d4ed8', emissiveIntensity: 0.25, wireframe });
    const camMat = new THREE.MeshStandardMaterial({ color: '#020617', roughness: 0.2, metalness: 0.85, wireframe });
    const lensMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.08, metalness: 0.9, wireframe });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.84, 0.1), bodyMat);
    chassis.position.set(0, 1.0, 0);
    register(chassis, [0, 0, 0]);

    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.72, 0.02), screenMat);
    screen.position.set(0, 1.0, 0.055);
    register(screen, [0, 0, 0.42]);

    const backPlate = new THREE.Mesh(new THREE.BoxGeometry(0.88, 1.78, 0.03), bumperMat);
    backPlate.position.set(0, 1.0, -0.06);
    register(backPlate, [0, 0, -0.45]);

    const camBump = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.05), camMat);
    camBump.position.set(-0.22, 1.58, -0.09);
    register(camBump, [-0.2, 0.2, -0.7]);

    [-0.1, 0.1].forEach((dy, i) => {
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.04, 24), lensMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(-0.22, 1.58 + dy, -0.12);
      register(lens, [-0.35, 0.25 + i * 0.15, -0.9]);
    });

    const sideBtn = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.28, 0.04), bumperMat);
    sideBtn.position.set(0.47, 1.15, 0);
    register(sideBtn, [0.35, 0, 0]);

    return { group, explodeOffsets };
  }

  if (id === 'wallet') {
    const leatherTex = createCanvasSurfaceTexture('#1c1917', '#292524', 'grain');
    const leatherMat = new THREE.MeshStandardMaterial({ map: leatherTex, roughness: 0.78, metalness: 0.05, wireframe });
    const innerMat = new THREE.MeshStandardMaterial({ color: '#44403c', roughness: 0.65, metalness: 0.05, wireframe });
    const cardBlue = new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.35, metalness: 0.2, wireframe });
    const cardGold = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.3, metalness: 0.55, wireframe });
    const brassMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.25, metalness: 0.85, wireframe });

    const leftWing = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.35, 0.12), leatherMat);
    leftWing.position.set(-0.52, 0.85, 0.14);
    leftWing.rotation.y = 0.24;
    register(leftWing, [-0.35, 0, 0.25]);

    const rightWing = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.35, 0.12), leatherMat);
    rightWing.position.set(0.52, 0.85, 0.14);
    rightWing.rotation.y = -0.24;
    register(rightWing, [0.35, 0, 0.25]);

    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.35, 16), leatherMat);
    spine.position.set(0, 0.85, 0);
    register(spine, [0, 0, -0.2]);

    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.82, 0.04), innerMat);
    pocket.position.set(-0.5, 0.65, 0.22);
    pocket.rotation.y = 0.24;
    register(pocket, [-0.35, -0.1, 0.45]);

    const metroCard = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.48, 0.025), cardBlue);
    metroCard.position.set(-0.48, 1.1, 0.24);
    metroCard.rotation.y = 0.24;
    register(metroCard, [-0.45, 0.45, 0.55]);

    const idBadge = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.5, 0.025), cardGold);
    idBadge.position.set(0.5, 1.05, 0.24);
    idBadge.rotation.y = -0.24;
    register(idBadge, [0.45, 0.45, 0.55]);

    const cornerRivet = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 16), brassMat);
    cornerRivet.rotation.x = Math.PI / 2;
    cornerRivet.position.set(0.95, 0.28, 0.24);
    register(cornerRivet, [0.6, -0.35, 0.5]);

    return { group, explodeOffsets };
  }

  if (id === 'bottle') {
    const paintTex = createCanvasSurfaceTexture('#1d4ed8', '#1e40af', 'matte');
    const bodyMat = new THREE.MeshStandardMaterial({ map: paintTex, roughness: 0.3, metalness: 0.6, wireframe });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.2, metalness: 0.9, wireframe });
    const capMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.5, metalness: 0.2, wireframe });
    const stickerMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.4, metalness: 0.1, wireframe });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.4, 0.12, 32), steelMat);
    base.position.set(0, 0.06, 0);
    register(base, [0, -0.35, 0]);

    const flask = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.45, 32), bodyMat);
    flask.position.set(0, 0.84, 0);
    register(flask, [0, 0, 0]);

    const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, 0.28, 32), bodyMat);
    shoulder.position.set(0, 1.7, 0);
    register(shoulder, [0, 0.3, 0]);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 28), steelMat);
    neck.position.set(0, 1.92, 0);
    register(neck, [0, 0.55, 0]);

    const screwCap = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.24, 28), capMat);
    screwCap.position.set(0, 2.12, 0);
    register(screwCap, [0, 0.9, 0]);

    const loopHandle = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 12, 24), capMat);
    loopHandle.position.set(0, 2.34, 0);
    register(loopHandle, [0, 1.25, 0]);

    const sticker = new THREE.Mesh(new THREE.CylinderGeometry(0.426, 0.426, 0.24, 24, 1, true, -0.45, 0.9), stickerMat);
    sticker.position.set(0, 1.25, 0);
    register(sticker, [0, 0.15, 0.45]);

    return { group, explodeOffsets };
  }

  // earbuds
  const silverMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.25, metalness: 0.85, wireframe });
  const darkInnerMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.3, wireframe });
  const budMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.2, metalness: 0.35, wireframe });
  const ledMat = new THREE.MeshStandardMaterial({ color: '#10b981', emissive: '#10b981', emissiveIntensity: 1.2, wireframe });

  const lowerShell = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.72, 0.56), silverMat);
  lowerShell.position.set(0, 0.42, 0);
  register(lowerShell, [0, -0.25, 0]);

  const cradleInsert = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.18, 0.44), darkInnerMat);
  cradleInsert.position.set(0, 0.78, 0);
  register(cradleInsert, [0, 0.08, 0]);

  const topLid = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.36, 0.56), silverMat);
  topLid.position.set(0, 1.05, -0.28);
  topLid.rotation.x = -0.65;
  register(topLid, [0, 0.75, -0.3]);

  const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 16), darkInnerMat);
  hinge.rotation.z = Math.PI / 2;
  hinge.position.set(0, 0.82, -0.28);
  register(hinge, [0, 0.25, -0.4]);

  [-0.26, 0.26].forEach((dx) => {
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 20), budMat);
    head.position.set(dx, 1.02, 0.04);
    register(head, [dx * 1.4, 0.45, 0.2]);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.34, 16), budMat);
    stem.position.set(dx, 0.82, 0.04);
    register(stem, [dx * 1.4, 0.35, 0.2]);
  });

  const statusLed = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 12), ledMat);
  statusLed.position.set(0, 0.56, 0.29);
  register(statusLed, [0, 0, 0.4]);

  return { group, explodeOffsets };
}

export function Item3DInspector() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [selectedAsset, setSelectedAsset] = useState<InspectorAssetId>('desk');
  const [exploded, setExploded] = useState(false);
  const [wireframe, setWireframe] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const explodedRef = useRef(exploded);
  const autoRotateRef = useRef(autoRotate);
  const presetTargetPos = useRef(new THREE.Vector3(3.1, 2.35, 3.6));
  const presetTargetLook = useRef(new THREE.Vector3(0, 0.95, 0));
  const animatingCameraRef = useRef(false);

  explodedRef.current = exploded;
  autoRotateRef.current = autoRotate;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0B1220');
    scene.fog = new THREE.Fog('#0B1220', 8, 22);

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 360);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 60);
    camera.position.set(3.1, 2.35, 3.6);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    const gl = renderer.getContext();
    const glDebug = gl.getExtension('WEBGL_debug_renderer_info');
    const glRendererName = glDebug ? String(gl.getParameter(glDebug.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftwareGl = /SwiftShader|llvmpipe|Software/i.test(glRendererName);

    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();

    const hemi = new THREE.HemisphereLight('#bae6fd', '#0f172a', 0.65);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#fff7ed', 2.1);
    keyLight.position.set(4.5, 6.2, 4.2);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#38bdf8', 0.9);
    rimLight.position.set(-4, 3, -3.5);
    scene.add(rimLight);

    const stageTex = createCanvasSurfaceTexture('#0f172a', '#1e293b', 'grid');
    stageTex.repeat.set(6, 6);
    const floorMat = new THREE.MeshStandardMaterial({ map: stageTex, roughness: 0.72, metalness: 0.25 });
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.6, 0.08, 48), floorMat);
    floor.position.y = -0.04;
    floor.receiveShadow = true;
    scene.add(floor);

    const ringGeo = new THREE.RingGeometry(1.55, 1.62, 64);
    const ringMat = new THREE.MeshBasicMaterial({ color: '#3b82f6', side: THREE.DoubleSide, transparent: true, opacity: 0.5 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.005;
    scene.add(ring);

    const { group: assetGroup, explodeOffsets } = buildCompositeAsset(selectedAsset, wireframe);
    scene.add(assetGroup);

    const basePositions = new Map<THREE.Object3D, THREE.Vector3>();
    assetGroup.children.forEach((child) => {
      basePositions.set(child, child.position.clone());
    });

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.target.set(0, 0.95, 0);
    controls.minDistance = 1.6;
    controls.maxDistance = 10;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controlsRef.current = controls;

    let rafId = 0;
    let lastTime = performance.now();
    let explodeFactor = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const targetExplode = explodedRef.current ? 1 : 0;
      explodeFactor = THREE.MathUtils.damp(explodeFactor, targetExplode, 7, dt);
      assetGroup.children.forEach((child) => {
        const base = basePositions.get(child);
        const offset = explodeOffsets.get(child);
        if (base && offset) {
          child.position.set(
            base.x + offset.x * explodeFactor,
            base.y + offset.y * explodeFactor,
            base.z + offset.z * explodeFactor
          );
        }
      });

      if (autoRotateRef.current) {
        assetGroup.rotation.y += dt * 0.32;
      }

      if (animatingCameraRef.current) {
        camera.position.lerp(presetTargetPos.current, Math.min(1, dt * 6));
        controls.target.lerp(presetTargetLook.current, Math.min(1, dt * 6));
        if (camera.position.distanceTo(presetTargetPos.current) < 0.03) {
          animatingCameraRef.current = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(container.clientWidth, 240);
      const h = Math.max(container.clientHeight, 300);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      controls.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => {
            if (m && typeof m.dispose === 'function') m.dispose();
          });
        }
      });
      stageTex.dispose();
      envTarget.dispose();
      pmrem.dispose();
      renderer.dispose();
    };
  }, [selectedAsset, wireframe]);

  function applyCameraPreset(preset: CameraPreset) {
    setCameraPreset(preset);
    if (preset === 'overview') {
      presetTargetPos.current.set(3.1, 2.35, 3.6);
      presetTargetLook.current.set(0, 0.95, 0);
    } else if (preset === 'closeup') {
      presetTargetPos.current.set(1.65, 1.35, 2.15);
      presetTargetLook.current.set(0, 1.0, 0);
    } else {
      presetTargetPos.current.set(0.01, 4.4, 0.8);
      presetTargetLook.current.set(0, 0.7, 0);
    }
    animatingCameraRef.current = true;
  }

  const activeMeta = ASSETS.find((a) => a.id === selectedAsset) || ASSETS[0];

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400">
            <Box className="w-3.5 h-3.5" />
            Interactive 3D Twin &amp; Inspection Stage
          </div>
          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white mt-0.5">
            {activeMeta.label} — {activeMeta.subtitle}
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(['overview', 'closeup', 'top'] as CameraPreset[]).map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => applyCameraPreset(preset)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition-colors cursor-pointer ${
                cameraPreset === preset
                  ? 'bg-blue-600 text-white'
                  : 'border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300'
              }`}
            >
              {preset === 'closeup' ? 'Close-Up' : preset === 'top' ? 'Top' : 'Overview'}
            </button>
          ))}
        </div>
      </div>

      {/* Pure Full-Visibility WebGL Canvas (no backdrop-filter overlays) */}
      <div className="relative w-full h-[460px] bg-[#0B1220]">
        <div
          ref={mountRef}
          className="w-full h-full cursor-grab active:cursor-grabbing"
          aria-label="Interactive Three.js 3D campus item inspector"
        />

        {/* Solid Dock Controls (Collapsible) */}
        <div className="absolute bottom-3 left-3 right-3 flex flex-col items-start gap-2 pointer-events-none">
          <div className="pointer-events-auto rounded-xl border border-slate-700 bg-slate-900/95 px-3 py-2 flex flex-wrap items-center justify-between gap-3 w-full">
            <div className="flex flex-wrap items-center gap-1.5">
              {!dockCollapsed &&
                ASSETS.map((asset) => (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => setSelectedAsset(asset.id)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                      selectedAsset === asset.id
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {asset.label}
                  </button>
                ))}
              {dockCollapsed && (
                <span className="text-xs font-semibold text-slate-200 px-1">
                  Inspecting: {activeMeta.label}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!dockCollapsed && (
                <>
                  <button
                    type="button"
                    onClick={() => setExploded((v) => !v)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                      exploded ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    {exploded ? 'Reassemble' : 'Explode Parts'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setWireframe((v) => !v)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                      wireframe ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    Mesh
                  </button>
                  <button
                    type="button"
                    onClick={() => setAutoRotate((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 px-2.5 py-1 text-xs font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {autoRotate ? 'Pause Spin' : 'Turntable'}
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setDockCollapsed((c) => !c)}
                className="rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 p-1.5 cursor-pointer"
                aria-label={dockCollapsed ? 'Expand controls' : 'Collapse controls'}
              >
                {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
