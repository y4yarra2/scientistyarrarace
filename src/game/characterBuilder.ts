import * as THREE from 'three';
import { CharacterConfig } from '../types/game';

export interface CharacterMeshHandle {
  group: THREE.Group;
  headGroup: THREE.Group;
  rightArmPivot?: THREE.Group;
  dispose: () => void;
}

/**
 * Composite 10+ part procedural 3D Scientist Racer character.
 * Supports standing showcase pose (grounded at y = 0) and seated cockpit pose.
 */
export function buildRacerCharacter(
  character: CharacterConfig,
  seated: boolean,
  isSoftwareGl: boolean
): CharacterMeshHandle {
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

  const suitMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(character.suitColor),
      roughness: 0.62,
      metalness: 0.14,
    })
  );

  const darkTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.78,
      metalness: 0.2,
    })
  );

  const accentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(character.accentColor),
      emissive: new THREE.Color(character.accentColor),
      emissiveIntensity: 0.65,
      roughness: 0.3,
      metalness: 0.45,
    })
  );

  const helmetMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(character.helmetColor),
      metalness: 0.35,
      roughness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    })
  );

  const visorMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(character.visorColor),
      emissive: new THREE.Color(character.visorColor),
      emissiveIntensity: 0.45,
      metalness: 0.85,
      roughness: 0.08,
      clearcoat: 1.0,
    })
  );

  let rightArmPivot: THREE.Group | undefined;

  if (!seated) {
    // Grounded boots (y = 0 at sole bottom)
    const bootGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.14, 0.3));
    [-0.14, 0.14].forEach((x) => {
      const boot = new THREE.Mesh(bootGeo, darkTrimMat);
      boot.position.set(x, 0.07, 0.04);
      boot.castShadow = !isSoftwareGl;
      group.add(boot);
    });

    // Legs
    const legGeo = trackGeo(new THREE.CylinderGeometry(0.1, 0.085, 0.72, 12));
    [-0.14, 0.14].forEach((x) => {
      const leg = new THREE.Mesh(legGeo, suitMat);
      leg.position.set(x, 0.48, 0);
      leg.castShadow = !isSoftwareGl;
      group.add(leg);
    });

    // Belt
    const beltGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.1, 0.28));
    const belt = new THREE.Mesh(beltGeo, darkTrimMat);
    belt.position.set(0, 0.86, 0);
    group.add(belt);
  }

  const torsoBaseY = seated ? 0.0 : 0.88;

  // Torso racing jacket
  const torsoGeo = trackGeo(new THREE.CylinderGeometry(0.26, 0.22, 0.56, 14));
  torsoGeo.scale(1.15, 1, 0.72);
  const torso = new THREE.Mesh(torsoGeo, suitMat);
  torso.position.set(0, torsoBaseY + 0.28, 0);
  torso.castShadow = !isSoftwareGl;
  group.add(torso);

  // Chest science insignia plate & vertical racing stripe
  const stripeGeo = trackGeo(new THREE.BoxGeometry(0.1, 0.48, 0.04));
  const stripe = new THREE.Mesh(stripeGeo, accentMat);
  stripe.position.set(0, torsoBaseY + 0.28, 0.18);
  group.add(stripe);

  const badgeGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.1, 0.04));
  const badge = new THREE.Mesh(badgeGeo, darkTrimMat);
  badge.position.set(0.14, torsoBaseY + 0.38, 0.17);
  group.add(badge);

  // Shoulder pads
  const shoulderGeo = trackGeo(new THREE.SphereGeometry(0.12, 12, 10));
  [-0.31, 0.31].forEach((x) => {
    const pad = new THREE.Mesh(shoulderGeo, accentMat);
    pad.position.set(x, torsoBaseY + 0.48, 0);
    group.add(pad);
  });

  // Arms & gloved hands
  const armGeo = trackGeo(new THREE.CylinderGeometry(0.075, 0.065, 0.48, 10));
  const gloveGeo = trackGeo(new THREE.SphereGeometry(0.08, 10, 10));

  if (seated) {
    // Both arms reaching forward to grip steering wheel
    [-0.31, 0.31].forEach((x) => {
      const armPivot = new THREE.Group();
      armPivot.position.set(x, torsoBaseY + 0.46, 0);
      armPivot.rotation.x = -Math.PI * 0.36;
      armPivot.rotation.z = x < 0 ? -0.15 : 0.15;

      const arm = new THREE.Mesh(armGeo, suitMat);
      arm.position.set(0, -0.22, 0);
      armPivot.add(arm);

      const glove = new THREE.Mesh(gloveGeo, darkTrimMat);
      glove.position.set(0, -0.46, 0);
      armPivot.add(glove);

      group.add(armPivot);
    });
  } else {
    // Left arm relaxed by side
    const leftPivot = new THREE.Group();
    leftPivot.position.set(-0.32, torsoBaseY + 0.46, 0);
    leftPivot.rotation.z = -0.14;
    const leftArm = new THREE.Mesh(armGeo, suitMat);
    leftArm.position.set(0, -0.22, 0);
    const leftGlove = new THREE.Mesh(gloveGeo, darkTrimMat);
    leftGlove.position.set(0, -0.47, 0);
    leftPivot.add(leftArm, leftGlove);
    group.add(leftPivot);

    // Right arm poised for subtle showcase wave
    rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.32, torsoBaseY + 0.46, 0);
    rightArmPivot.rotation.z = 0.28;
    rightArmPivot.rotation.x = -0.35;
    const rightArm = new THREE.Mesh(armGeo, suitMat);
    rightArm.position.set(0, -0.22, 0);
    const rightGlove = new THREE.Mesh(gloveGeo, darkTrimMat);
    rightGlove.position.set(0, -0.47, 0);
    rightArmPivot.add(rightArm, rightGlove);
    group.add(rightArmPivot);
  }

  // Neck collar + Racing Helmet Head Group
  const collarGeo = trackGeo(new THREE.CylinderGeometry(0.13, 0.16, 0.1, 14));
  const collar = new THREE.Mesh(collarGeo, darkTrimMat);
  collar.position.set(0, torsoBaseY + 0.58, 0);
  group.add(collar);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, torsoBaseY + 0.77, 0);

  // Sculpted Racing Helmet shell
  const helmetGeo = trackGeo(new THREE.SphereGeometry(0.24, 20, 16));
  helmetGeo.scale(0.95, 1.02, 1.08);
  const helmet = new THREE.Mesh(helmetGeo, helmetMat);
  helmet.castShadow = !isSoftwareGl;
  headGroup.add(helmet);

  // Helmet racing crest fin
  const crestGeo = trackGeo(new THREE.BoxGeometry(0.05, 0.08, 0.34));
  const crest = new THREE.Mesh(crestGeo, accentMat);
  crest.position.set(0, 0.23, -0.02);
  headGroup.add(crest);

  // Glossy Curved Visor
  const visorGeo = trackGeo(
    new THREE.CylinderGeometry(0.235, 0.235, 0.14, 18, 1, true, -Math.PI * 0.34, Math.PI * 0.68)
  );
  const visor = new THREE.Mesh(visorGeo, visorMat);
  visor.position.set(0, 0.01, 0.03);
  headGroup.add(visor);

  // Twin Comms Ear Pods
  const podGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 12));
  podGeo.rotateZ(Math.PI / 2);
  [-0.23, 0.23].forEach((x) => {
    const pod = new THREE.Mesh(podGeo, accentMat);
    pod.position.set(x, -0.02, -0.01);
    headGroup.add(pod);
  });

  group.add(headGroup);

  return {
    group,
    headGroup,
    rightArmPivot,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
