import * as THREE from 'three';

export interface TrackSample {
  point: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
}

export interface RaceTrackData {
  group: THREE.Group;
  curve: THREE.CatmullRomCurve3;
  totalLength: number;
  roadHalfWidth: number;
  sampleAt: (t: number, out: TrackSample) => void;
  dispose: () => void;
}

const SAMPLE_COUNT = 1200;

function createAsphaltTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Deep slate-charcoal asphalt base
  ctx.fillStyle = '#1d2433';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt aggregate speckles
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 26 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${v}, ${v + 6}, ${v + 16})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Outer glowing edge lines
  ctx.fillStyle = '#06b6d4';
  ctx.fillRect(14, 0, 10, 512);
  ctx.fillRect(488, 0, 10, 512);

  // Inner subtle shoulder stripes
  ctx.fillStyle = 'rgba(248, 250, 252, 0.25)';
  ctx.fillRect(34, 0, 4, 512);
  ctx.fillRect(474, 0, 4, 512);

  // Center & lane dashed markings (4 lanes feel)
  ctx.fillStyle = '#f8fafc';
  for (let y = 0; y < 512; y += 64) {
    ctx.fillRect(252, y + 8, 8, 36);
  }
  ctx.fillStyle = 'rgba(248, 250, 252, 0.42)';
  for (let y = 0; y < 512; y += 64) {
    ctx.fillRect(140, y + 12, 4, 28);
    ctx.fillRect(368, y + 12, 4, 28);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 110);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createCurbTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(0, 0, 128, 64);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 64, 128, 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 240);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createCheckerTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const size = 16;
  for (let y = 0; y < 64; y += size) {
    for (let x = 0; x < 256; x += size) {
      const even = ((x / size) + (y / size)) % 2 === 0;
      ctx.fillStyle = even ? '#f8fafc' : '#0f172a';
      ctx.fillRect(x, y, size, size);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createBoostPadTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(6, 182, 212, 0.12)';
  ctx.fillRect(0, 0, 128, 256);

  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 10;
  for (let i = 0; i < 3; i++) {
    const y = 55 + i * 70;
    ctx.beginPath();
    ctx.moveTo(22, y + 36);
    ctx.lineTo(64, y);
    ctx.lineTo(106, y + 36);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createGroundGridTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0c1322';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.05)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(128, 0);
  ctx.lineTo(128, 256);
  ctx.moveTo(0, 128);
  ctx.lineTo(256, 128);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(90, 90);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function buildRaceTrack(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean
): RaceTrackData {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const roadHalfWidth = 11.5;

  // Smooth, exciting closed futuristic circuit with straights, sweeping turns, chicane, and gentle elevation
  const controlPoints = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, 130),      // Start/Finish straight
    new THREE.Vector3(28, 2.5, 235),   // Sweeping turn 1 climb
    new THREE.Vector3(125, 6.0, 275),  // High ridge straight
    new THREE.Vector3(225, 3.0, 225),  // Fast right sweeper
    new THREE.Vector3(250, 0.0, 115),  // Downhill technical bend
    new THREE.Vector3(190, 0.5, 35),   // Chicane entry
    new THREE.Vector3(245, 2.0, -75),  // Chicane exit
    new THREE.Vector3(200, 4.5, -195), // Back hairpin approach
    new THREE.Vector3(90, 1.5, -225),  // Sweeping return
    new THREE.Vector3(-10, 0.0, -155), // Final corner onto main straight
  ];

  const curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.5);
  const totalLength = curve.getLength();

  // Precompute lookup table for fast O(1) frame sampling during the race
  const points: THREE.Vector3[] = [];
  const tangents: THREE.Vector3[] = [];
  const rights: THREE.Vector3[] = [];
  const ups: THREE.Vector3[] = [];
  const worldUp = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i <= SAMPLE_COUNT; i++) {
    const t = i / SAMPLE_COUNT;
    const pt = curve.getPointAt(t % 1);
    const tan = curve.getTangentAt(t % 1).normalize();
    const right = new THREE.Vector3().crossVectors(tan, worldUp).normalize();
    const up = new THREE.Vector3().crossVectors(right, tan).normalize();
    points.push(pt);
    tangents.push(tan);
    rights.push(right);
    ups.push(up);
  }

  const sampleAt = (t: number, out: TrackSample) => {
    const wrapped = ((t % 1) + 1) % 1;
    const fIdx = wrapped * SAMPLE_COUNT;
    const i0 = Math.floor(fIdx) % SAMPLE_COUNT;
    const i1 = (i0 + 1) % SAMPLE_COUNT;
    const alpha = fIdx - Math.floor(fIdx);

    out.point.lerpVectors(points[i0], points[i1], alpha);
    out.tangent.lerpVectors(tangents[i0], tangents[i1], alpha).normalize();
    out.right.lerpVectors(rights[i0], rights[i1], alpha).normalize();
    out.up.lerpVectors(ups[i0], ups[i1], alpha).normalize();
  };

  // Build Road Ribbon + Side Curbs + Glowing Barrier Rails
  const buildRibbonGeometry = (
    innerOffset: number,
    outerOffset: number,
    yOffset: number
  ): THREE.BufferGeometry => {
    const segs = 420;
    const positions = new Float32Array((segs + 1) * 2 * 3);
    const normals = new Float32Array((segs + 1) * 2 * 3);
    const uvs = new Float32Array((segs + 1) * 2 * 2);
    const indices: number[] = [];

    const tmpSample: TrackSample = {
      point: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
    };

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      sampleAt(t, tmpSample);

      const pLeft = tmpSample.point
        .clone()
        .addScaledVector(tmpSample.right, innerOffset)
        .addScaledVector(tmpSample.up, yOffset);
      const pRight = tmpSample.point
        .clone()
        .addScaledVector(tmpSample.right, outerOffset)
        .addScaledVector(tmpSample.up, yOffset);

      const vIdx = i * 2;
      positions[vIdx * 3] = pLeft.x;
      positions[vIdx * 3 + 1] = pLeft.y;
      positions[vIdx * 3 + 2] = pLeft.z;

      positions[(vIdx + 1) * 3] = pRight.x;
      positions[(vIdx + 1) * 3 + 1] = pRight.y;
      positions[(vIdx + 1) * 3 + 2] = pRight.z;

      normals[vIdx * 3] = tmpSample.up.x;
      normals[vIdx * 3 + 1] = tmpSample.up.y;
      normals[vIdx * 3 + 2] = tmpSample.up.z;

      normals[(vIdx + 1) * 3] = tmpSample.up.x;
      normals[(vIdx + 1) * 3 + 1] = tmpSample.up.y;
      normals[(vIdx + 1) * 3 + 2] = tmpSample.up.z;

      uvs[vIdx * 2] = 0;
      uvs[vIdx * 2 + 1] = t;
      uvs[(vIdx + 1) * 2] = 1;
      uvs[(vIdx + 1) * 2 + 1] = t;

      if (i < segs) {
        const a = vIdx;
        const b = vIdx + 1;
        const c = vIdx + 2;
        const d = vIdx + 3;
        indices.push(a, c, b);
        indices.push(b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geometries.push(geo);
    return geo;
  };

  // Main Asphalt Road (elevated slightly to avoid coplanar ground Z-fighting)
  const asphaltTex = createAsphaltTexture(maxAniso);
  textures.push(asphaltTex);
  const roadGeo = buildRibbonGeometry(-roadHalfWidth, roadHalfWidth, 0.08);
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    roughness: 0.72,
    metalness: 0.12,
  });
  materials.push(roadMat);
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  // Road support deck beneath the elevated track
  const deckGeo = buildRibbonGeometry(-roadHalfWidth - 2.2, roadHalfWidth + 2.2, -0.35);
  const deckMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.85,
    metalness: 0.3,
  });
  materials.push(deckMat);
  group.add(new THREE.Mesh(deckGeo, deckMat));

  // Red & White Futuristic Curbs
  const curbTex = createCurbTexture(maxAniso);
  textures.push(curbTex);
  const curbMat = new THREE.MeshStandardMaterial({
    map: curbTex,
    roughness: 0.55,
    metalness: 0.1,
  });
  materials.push(curbMat);

  const leftCurbGeo = buildRibbonGeometry(-roadHalfWidth - 1.5, -roadHalfWidth, 0.11);
  const rightCurbGeo = buildRibbonGeometry(roadHalfWidth, roadHalfWidth + 1.5, 0.11);
  group.add(new THREE.Mesh(leftCurbGeo, curbMat));
  group.add(new THREE.Mesh(rightCurbGeo, curbMat));

  // Glowing side safety rails (TubeGeometry along offset edges)
  const buildRailTube = (offset: number, colorHex: number) => {
    const railPts: THREE.Vector3[] = [];
    const tmp: TrackSample = {
      point: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
    };
    const count = 160;
    for (let i = 0; i < count; i++) {
      sampleAt(i / count, tmp);
      railPts.push(
        tmp.point
          .clone()
          .addScaledVector(tmp.right, offset)
          .addScaledVector(tmp.up, 0.75)
      );
    }
    const railCurve = new THREE.CatmullRomCurve3(railPts, true);
    const tubeGeo = new THREE.TubeGeometry(railCurve, 280, 0.14, 6, true);
    geometries.push(tubeGeo);
    const tubeMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 1.2,
      roughness: 0.3,
      metalness: 0.5,
    });
    materials.push(tubeMat);
    group.add(new THREE.Mesh(tubeGeo, tubeMat));
  };
  buildRailTube(-roadHalfWidth - 1.5, 0x06b6d4);
  buildRailTube(roadHalfWidth + 1.5, 0xf59e0b);

  // Ground Plane extending past horizon (matched with scene fog)
  const gridTex = createGroundGridTexture(maxAniso);
  textures.push(gridTex);
  const groundGeo = new THREE.PlaneGeometry(1800, 1800);
  groundGeo.rotateX(-Math.PI / 2);
  geometries.push(groundGeo);
  const groundMat = new THREE.MeshStandardMaterial({
    map: gridTex,
    roughness: 0.92,
    metalness: 0.1,
  });
  materials.push(groundMat);
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.position.set(110, -0.5, 30);
  groundMesh.receiveShadow = true;
  group.add(groundMesh);

  // Start / Finish Line Decal + Gantry Arch
  const startSample: TrackSample = {
    point: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
  };
  sampleAt(0.015, startSample);

  const checkerTex = createCheckerTexture(maxAniso);
  textures.push(checkerTex);

  const finishLineGeo = new THREE.PlaneGeometry(roadHalfWidth * 2, 4.2);
  finishLineGeo.rotateX(-Math.PI / 2);
  geometries.push(finishLineGeo);
  const finishLineMat = new THREE.MeshStandardMaterial({
    map: checkerTex,
    roughness: 0.5,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  materials.push(finishLineMat);
  const finishLineMesh = new THREE.Mesh(finishLineGeo, finishLineMat);
  finishLineMesh.position.copy(startSample.point).addScaledVector(startSample.up, 0.11);
  finishLineMesh.lookAt(startSample.point.clone().add(startSample.tangent));
  group.add(finishLineMesh);

  // Start Gantry Arch
  const gantryGroup = new THREE.Group();
  gantryGroup.position.copy(startSample.point);
  const gantryLook = startSample.point.clone().add(startSample.tangent);
  gantryGroup.lookAt(gantryLook);

  const pillarGeo = new THREE.BoxGeometry(1.1, 9.5, 1.4);
  geometries.push(pillarGeo);
  const gantryMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.8,
    roughness: 0.25,
  });
  materials.push(gantryMetalMat);

  [-roadHalfWidth - 1.8, roadHalfWidth + 1.8].forEach((xOffset) => {
    const pillar = new THREE.Mesh(pillarGeo, gantryMetalMat);
    pillar.position.set(xOffset, 4.75, 0);
    pillar.castShadow = !isSoftwareGl;
    gantryGroup.add(pillar);
  });

  const crossbarGeo = new THREE.BoxGeometry(roadHalfWidth * 2 + 4.8, 2.2, 1.6);
  geometries.push(crossbarGeo);
  const crossbar = new THREE.Mesh(crossbarGeo, gantryMetalMat);
  crossbar.position.set(0, 9.2, 0);
  gantryGroup.add(crossbar);

  const bannerGeo = new THREE.PlaneGeometry(roadHalfWidth * 2 + 2.4, 1.7);
  geometries.push(bannerGeo);
  const bannerMat = new THREE.MeshStandardMaterial({
    map: checkerTex,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.35,
    side: THREE.DoubleSide,
  });
  materials.push(bannerMat);
  const bannerFront = new THREE.Mesh(bannerGeo, bannerMat);
  bannerFront.position.set(0, 9.2, 0.85);
  const bannerBack = new THREE.Mesh(bannerGeo, bannerMat);
  bannerBack.position.set(0, 9.2, -0.85);
  gantryGroup.add(bannerFront, bannerBack);
  group.add(gantryGroup);

  // Boost Chevron Pads on Track
  const boostTex = createBoostPadTexture(maxAniso);
  textures.push(boostTex);
  const boostGeo = new THREE.PlaneGeometry(5.2, 11);
  boostGeo.rotateX(-Math.PI / 2);
  geometries.push(boostGeo);
  const boostMat = new THREE.MeshBasicMaterial({
    map: boostTex,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  materials.push(boostMat);

  const boostTValues = [0.16, 0.38, 0.62, 0.84];
  boostTValues.forEach((bt, idx) => {
    sampleAt(bt, startSample);
    const pad = new THREE.Mesh(boostGeo, boostMat);
    const lateral = idx % 2 === 0 ? -3.5 : 3.5;
    pad.position
      .copy(startSample.point)
      .addScaledVector(startSample.right, lateral)
      .addScaledVector(startSample.up, 0.13);
    pad.lookAt(
      pad.position.clone().add(startSample.tangent)
    );
    group.add(pad);
  });

  // Futuristic Holographic Energy Arches along the circuit
  const archGeo = new THREE.TorusGeometry(roadHalfWidth + 2.4, 0.32, 10, 32, Math.PI);
  geometries.push(archGeo);
  const archMat = new THREE.MeshStandardMaterial({
    color: 0x06b6d4,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.4,
    roughness: 0.2,
    metalness: 0.6,
  });
  materials.push(archMat);

  [0.24, 0.5, 0.74, 0.92].forEach((at) => {
    sampleAt(at, startSample);
    const arch = new THREE.Mesh(archGeo, archMat);
    arch.position.copy(startSample.point).addScaledVector(startSample.up, 0.2);
    const mLook = new THREE.Matrix4().lookAt(
      startSample.point,
      startSample.point.clone().add(startSample.tangent),
      startSample.up
    );
    arch.quaternion.setFromRotationMatrix(mLook);
    group.add(arch);
  });

  // Instanced Trackside Light Pylons (performance-optimized via InstancedMesh)
  const pylonCount = 96;
  const pylonPostGeo = new THREE.BoxGeometry(0.28, 3.6, 0.28);
  geometries.push(pylonPostGeo);
  const pylonPostMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.8,
    roughness: 0.3,
  });
  materials.push(pylonPostMat);
  const pylonInstanced = new THREE.InstancedMesh(
    pylonPostGeo,
    pylonPostMat,
    pylonCount
  );

  const lampGeo = new THREE.BoxGeometry(0.45, 0.4, 0.45);
  geometries.push(lampGeo);
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 2.0,
  });
  materials.push(lampMat);
  const lampInstanced = new THREE.InstancedMesh(lampGeo, lampMat, pylonCount);

  const dummy = new THREE.Object3D();
  for (let i = 0; i < pylonCount; i++) {
    const t = (i / pylonCount) % 1;
    const side = i % 2 === 0 ? -1 : 1;
    sampleAt(t, startSample);
    const basePos = startSample.point
      .clone()
      .addScaledVector(startSample.right, side * (roadHalfWidth + 2.3));
    dummy.position.set(basePos.x, basePos.y + 1.8, basePos.z);
    dummy.lookAt(
      basePos.x + startSample.tangent.x,
      basePos.y + 1.8 + startSample.tangent.y,
      basePos.z + startSample.tangent.z
    );
    dummy.updateMatrix();
    pylonInstanced.setMatrixAt(i, dummy.matrix);

    dummy.position.set(basePos.x, basePos.y + 3.7, basePos.z);
    dummy.updateMatrix();
    lampInstanced.setMatrixAt(i, dummy.matrix);
  }
  pylonInstanced.instanceMatrix.needsUpdate = true;
  lampInstanced.instanceMatrix.needsUpdate = true;
  pylonInstanced.computeBoundingSphere();
  lampInstanced.computeBoundingSphere();
  group.add(pylonInstanced, lampInstanced);

  // Scenery: Science Campus Geodesic Domes & Crystal Ridge Formations (Instanced)
  const domeGeo = new THREE.IcosahedronGeometry(14, 1);
  geometries.push(domeGeo);
  const domeMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.65,
    roughness: 0.25,
    flatShading: true,
  });
  materials.push(domeMat);

  const domePositions = [
    new THREE.Vector3(-48, -0.5, 85),
    new THREE.Vector3(110, -0.5, 130),
    new THREE.Vector3(115, -0.5, -75),
    new THREE.Vector3(295, -0.5, 50),
    new THREE.Vector3(-55, -0.5, -90),
  ];
  domePositions.forEach((dp, i) => {
    const dome = new THREE.Mesh(domeGeo, domeMat);
    dome.position.copy(dp);
    dome.scale.setScalar(0.85 + (i % 3) * 0.35);
    group.add(dome);

    const ringGeo = new THREE.TorusGeometry(15.5, 0.45, 8, 28);
    ringGeo.rotateX(Math.PI / 2);
    geometries.push(ringGeo);
    const ringMesh = new THREE.Mesh(ringGeo, archMat);
    ringMesh.position.set(dp.x, 3.2, dp.z);
    ringMesh.scale.setScalar(0.85 + (i % 3) * 0.35);
    group.add(ringMesh);
  });

  // Natural Perimeter Crystal / Mountain Outcrops (InstancedMesh with per-instance color/scale)
  const rockCount = 64;
  const rockGeo = new THREE.ConeGeometry(9, 28, 6);
  geometries.push(rockGeo);
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.82,
    metalness: 0.15,
    flatShading: true,
  });
  materials.push(rockMat);
  const rockInstanced = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  const palette = [
    new THREE.Color(0x1e293b),
    new THREE.Color(0x0f172a),
    new THREE.Color(0x164e63),
    new THREE.Color(0x312e81),
  ];

  for (let i = 0; i < rockCount; i++) {
    const angle = (i / rockCount) * Math.PI * 2;
    const radius = 330 + (i % 5) * 38;
    const cx = 110 + Math.cos(angle) * radius;
    const cz = 20 + Math.sin(angle) * radius;
    dummy.position.set(cx, 8 + (i % 4) * 4, cz);
    dummy.rotation.set(0, angle * 1.7, 0);
    const s = 0.85 + (i % 4) * 0.35;
    dummy.scale.set(s * 1.4, s * 1.5, s * 1.4);
    dummy.updateMatrix();
    rockInstanced.setMatrixAt(i, dummy.matrix);
    rockInstanced.setColorAt(i, palette[i % palette.length]);
  }
  rockInstanced.instanceMatrix.needsUpdate = true;
  if (rockInstanced.instanceColor) rockInstanced.instanceColor.needsUpdate = true;
  rockInstanced.computeBoundingSphere();
  group.add(rockInstanced);

  return {
    group,
    curve,
    totalLength,
    roadHalfWidth,
    sampleAt,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
