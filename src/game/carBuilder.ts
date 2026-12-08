import * as THREE from 'three';
import { CarConfig, CharacterConfig } from '../types/game';
import { buildRacerCharacter, CharacterMeshHandle } from './characterBuilder';

export interface CarMeshHandle {
  group: THREE.Group;
  wheels: THREE.Group[];
  frontWheelPivots: THREE.Group[];
  nitroFlames: THREE.Mesh[];
  tailLightMat: THREE.MeshStandardMaterial;
  accentStripMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 12, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.35)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let sharedShadowTex: THREE.CanvasTexture | null = null;

function createNameplateSprite(
  label: string,
  accentColor: string
): { sprite: THREE.Sprite; texture: THREE.CanvasTexture; material: THREE.SpriteMaterial } {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
  ctx.beginPath();
  ctx.roundRect(8, 10, 240, 44, 10);
  ctx.fill();

  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.slice(0, 16), 128, 33);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.position.set(0, 2.25, 0);
  sprite.scale.set(3.2, 0.8, 1);
  return { sprite, texture, material };
}

export function buildSportsCar(
  config: CarConfig,
  isSoftwareGl: boolean,
  driver?: CharacterConfig,
  nameplateLabel?: string
): CarMeshHandle {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Materials with distinct PBR roughness/metalness contrast
  const bodyPaintMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(config.primaryColor),
      metalness: 0.72,
      roughness: 0.24,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    })
  );

  const carbonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x161b26,
      metalness: 0.22,
      roughness: 0.76,
    })
  );

  const canopyMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      metalness: 0.1,
      roughness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      depthWrite: false,
      opacity: isSoftwareGl ? 0.34 : 0.36,
    })
  );

  const chromeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(config.rimColor),
      metalness: 0.92,
      roughness: 0.16,
    })
  );

  const tireMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x14161a,
      metalness: 0.05,
      roughness: 0.88,
    })
  );

  const accentStripMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(config.accentColor),
      emissive: new THREE.Color(config.accentColor),
      emissiveIntensity: 1.35,
      roughness: 0.25,
      metalness: 0.3,
    })
  );

  const headlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xe0f7ff,
      emissiveIntensity: 2.2,
      roughness: 0.1,
    })
  );

  const tailLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff2233,
      emissive: 0xff1122,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    })
  );

  // 1. Contact shadow grounded just above y=0
  if (!sharedShadowTex) {
    sharedShadowTex = createContactShadowTexture();
  }
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: sharedShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.6,
    })
  );
  const shadowGeo = trackGeo(new THREE.PlaneGeometry(3.1, 5.4));
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.025;
  group.add(shadowPlane);

  // 2. Sculpted side-profile extruded main chassis (aligned along +Z forward)
  const chassisShape = new THREE.Shape();
  // Side profile in (z, y): +z is front, -z is rear
  chassisShape.moveTo(-2.15, 0.34);
  chassisShape.lineTo(2.15, 0.32); // lower sill
  chassisShape.lineTo(2.26, 0.48); // sharp nose
  chassisShape.lineTo(1.72, 0.68); // hood slope
  chassisShape.lineTo(0.88, 0.76); // base of windshield
  chassisShape.lineTo(0.2, 0.78); // cockpit beltline
  chassisShape.lineTo(-0.92, 0.82); // rear headrest deck
  chassisShape.lineTo(-1.85, 0.85); // fastback deck
  chassisShape.lineTo(-2.22, 0.78); // rear tail edge
  chassisShape.lineTo(-2.15, 0.34);

  const chassisGeo = trackGeo(
    new THREE.ExtrudeGeometry(chassisShape, {
      depth: 1.86,
      bevelEnabled: true,
      bevelThickness: 0.1,
      bevelSize: 0.08,
      bevelSegments: 3,
      curveSegments: 12,
    })
  );
  // Rotate so shape's X becomes +Z (forward) and extrusion depth becomes X (centered)
  chassisGeo.rotateY(-Math.PI / 2);
  chassisGeo.translate(0.93, 0, 0);
  chassisGeo.computeVertexNormals();

  const chassisMesh = new THREE.Mesh(chassisGeo, bodyPaintMat);
  chassisMesh.castShadow = !isSoftwareGl;
  chassisMesh.receiveShadow = true;
  group.add(chassisMesh);

  // 3. Lower carbon aero floor & front splitter + side skirts
  const underbodyGeo = trackGeo(new THREE.BoxGeometry(2.16, 0.12, 4.56));
  const underbody = new THREE.Mesh(underbodyGeo, carbonMat);
  underbody.position.set(0, 0.28, 0.04);
  underbody.castShadow = !isSoftwareGl;
  group.add(underbody);

  // 4. Glass cockpit canopy + seated 3D driver
  let driverHandle: CharacterMeshHandle | null = null;
  if (driver) {
    driverHandle = buildRacerCharacter(driver, true, isSoftwareGl);
    driverHandle.group.position.set(0, 0.48, -0.18);
    driverHandle.group.scale.setScalar(0.86);
    group.add(driverHandle.group);
  }

  const canopyShape = new THREE.Shape();
  canopyShape.moveTo(-1.35, 0.76);
  canopyShape.lineTo(0.92, 0.76);
  canopyShape.lineTo(0.22, 1.32);
  canopyShape.lineTo(-0.82, 1.3);
  canopyShape.lineTo(-1.35, 0.76);

  const canopyGeo = trackGeo(
    new THREE.ExtrudeGeometry(canopyShape, {
      depth: 1.38,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 2,
    })
  );
  canopyGeo.rotateY(-Math.PI / 2);
  canopyGeo.translate(0.69, 0, 0);
  const canopyMesh = new THREE.Mesh(canopyGeo, canopyMat);
  canopyMesh.renderOrder = 2;
  group.add(canopyMesh);

  // 5. Rear carbon spoiler wing + twin pylons
  const wingGeo = trackGeo(new THREE.BoxGeometry(2.14, 0.07, 0.44));
  const wingMesh = new THREE.Mesh(wingGeo, carbonMat);
  wingMesh.position.set(0, 1.24, -1.96);
  wingMesh.rotation.x = 0.14;
  wingMesh.castShadow = !isSoftwareGl;
  group.add(wingMesh);

  const pylonGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.42, 0.26));
  [-0.58, 0.58].forEach((xPos) => {
    const pylon = new THREE.Mesh(pylonGeo, carbonMat);
    pylon.position.set(xPos, 1.01, -1.92);
    group.add(pylon);
  });

  // Wing endplates with glowing accent
  const endplateGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.24, 0.5));
  [-1.08, 1.08].forEach((xPos) => {
    const ep = new THREE.Mesh(endplateGeo, bodyPaintMat);
    ep.position.set(xPos, 1.22, -1.96);
    group.add(ep);
  });

  // 6. Glowing side energy trim strips
  const sideStripGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.07, 2.55));
  [-1.08, 1.08].forEach((xPos) => {
    const strip = new THREE.Mesh(sideStripGeo, accentStripMat);
    strip.position.set(xPos, 0.36, 0.05);
    group.add(strip);
  });

  // 7. Front LED headlights
  const headlightGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.09, 0.12));
  [-0.68, 0.68].forEach((xPos) => {
    const hl = new THREE.Mesh(headlightGeo, headlightMat);
    hl.position.set(xPos, 0.54, 2.24);
    hl.rotation.y = xPos < 0 ? 0.18 : -0.18;
    group.add(hl);
  });

  // 8. Rear full-width LED tail light bar
  const tailGeo = trackGeo(new THREE.BoxGeometry(1.76, 0.1, 0.08));
  const tailBar = new THREE.Mesh(tailGeo, tailLightMat);
  tailBar.position.set(0, 0.68, -2.26);
  group.add(tailBar);

  // 9. Twin exhaust nozzles + animated nitro flame cones
  const exhaustGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 0.22, 16));
  exhaustGeo.rotateX(Math.PI / 2);

  const flameGeo = trackGeo(new THREE.ConeGeometry(0.14, 1.15, 14));
  flameGeo.rotateX(-Math.PI / 2);
  flameGeo.translate(0, 0, -0.575);

  const flameMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  const nitroFlames: THREE.Mesh[] = [];
  [-0.44, 0.44].forEach((xPos) => {
    const nozzle = new THREE.Mesh(exhaustGeo, chromeMat);
    nozzle.position.set(xPos, 0.36, -2.26);
    group.add(nozzle);

    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(xPos, 0.36, -2.32);
    flame.scale.set(0.01, 0.01, 0.01);
    flame.visible = false;
    group.add(flame);
    nitroFlames.push(flame);
  });

  // 10. Four multi-part rotating wheels (bottom sits exactly at y = 0)
  const wheelRadius = 0.38;
  const wheelWidth = 0.28;
  const tireGeo = trackGeo(
    new THREE.CylinderGeometry(wheelRadius, wheelRadius, wheelWidth, 24)
  );
  tireGeo.rotateZ(Math.PI / 2);

  const rimGeo = trackGeo(
    new THREE.CylinderGeometry(wheelRadius * 0.64, wheelRadius * 0.64, wheelWidth + 0.02, 16)
  );
  rimGeo.rotateZ(Math.PI / 2);

  const spokeGeo = trackGeo(new THREE.BoxGeometry(wheelWidth + 0.03, 0.42, 0.07));
  const hubGeo = trackGeo(
    new THREE.CylinderGeometry(0.09, 0.09, wheelWidth + 0.04, 12)
  );
  hubGeo.rotateZ(Math.PI / 2);

  const wheelPositions: Array<{ x: number; z: number; front: boolean }> = [
    { x: -1.04, z: 1.38, front: true },
    { x: 1.04, z: 1.38, front: true },
    { x: -1.04, z: -1.36, front: false },
    { x: 1.04, z: -1.36, front: false },
  ];

  const wheels: THREE.Group[] = [];
  const frontWheelPivots: THREE.Group[] = [];

  wheelPositions.forEach((wp) => {
    const steerPivot = new THREE.Group();
    steerPivot.position.set(wp.x, wheelRadius, wp.z);

    const spinGroup = new THREE.Group();

    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = !isSoftwareGl;
    spinGroup.add(tire);

    const rim = new THREE.Mesh(rimGeo, carbonMat);
    spinGroup.add(rim);

    const spokeA = new THREE.Mesh(spokeGeo, chromeMat);
    const spokeB = new THREE.Mesh(spokeGeo, chromeMat);
    spokeB.rotation.x = Math.PI / 3;
    const spokeC = new THREE.Mesh(spokeGeo, chromeMat);
    spokeC.rotation.x = -Math.PI / 3;
    spinGroup.add(spokeA, spokeB, spokeC);

    const hub = new THREE.Mesh(hubGeo, accentStripMat);
    spinGroup.add(hub);

    steerPivot.add(spinGroup);
    group.add(steerPivot);

    wheels.push(spinGroup);
    if (wp.front) {
      frontWheelPivots.push(steerPivot);
    }
  });

  let nameplateTex: THREE.CanvasTexture | null = null;
  if (nameplateLabel) {
    const np = createNameplateSprite(nameplateLabel, driver?.accentColor ?? config.accentColor);
    nameplateTex = np.texture;
    materials.push(np.material);
    group.add(np.sprite);
  }

  return {
    group,
    wheels,
    frontWheelPivots,
    nitroFlames,
    tailLightMat,
    accentStripMat,
    dispose: () => {
      driverHandle?.dispose();
      nameplateTex?.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
