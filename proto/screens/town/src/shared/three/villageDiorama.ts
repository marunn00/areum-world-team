import * as THREE from "three";
import type { SunPeriod, WeatherCondition } from "@/domain/liveWorld";
import type { CategoryId } from "@/domain/schemas";

export type LandmarkId = "cottage" | "kiosk" | "fountain" | "windmill";

export interface VillageDioramaHandle {
  root: THREE.Group;
  petGroup: THREE.Group;
  binBuddyGroup: THREE.Group;
  walkTargets: THREE.Object3D[];
  landmarkGroups: Record<LandmarkId, THREE.Object3D>;
  setStage: (stage: 1 | 2 | 3 | 4 | 5) => void;
  setLevel: (level: number) => void;
  setBinAppearance: (skin: string, hat: string) => void;
  setPetTarget: (x: number, z: number) => void;
  triggerPetHappy: (kind?: "pet" | "dispose" | "talk") => void;
  triggerBinHappy: () => void;
  triggerLandmark: (id: LandmarkId) => void;
  triggerDisposalCelebrate: (category?: CategoryId) => void;
  setEnvironment: (period: SunPeriod, weather: WeatherCondition, glow: number) => void;
  getPetPos: () => THREE.Vector3;
  update: (elapsed: number, dt: number) => void;
}

export const HILL_CENTER_X = -1.18;
export const HILL_CENTER_Z = -0.92;
export const HILL_TOP_RADIUS = 1.55;
export const HILL_BASE_RADIUS = 1.98;
export const MEADOW_TOP_Y = 0.12;
export const HILL_TOP_Y = 0.45;

export function groundHeightAt(x: number, z: number): number {
  const r = Math.hypot(x - HILL_CENTER_X, z - HILL_CENTER_Z);
  if (r <= HILL_TOP_RADIUS) return HILL_TOP_Y;
  if (r < HILL_BASE_RADIUS) {
    const t = (r - HILL_TOP_RADIUS) / (HILL_BASE_RADIUS - HILL_TOP_RADIUS);
    return HILL_TOP_Y - t * (HILL_TOP_Y - MEADOW_TOP_Y);
  }
  return MEADOW_TOP_Y;
}

export function clampVisibleWalkPoint(x: number, z: number): { x: number; z: number } {
  let nx = Math.max(-2.15, Math.min(2.15, x));
  let nz = Math.max(-0.22, Math.min(2.18, z));
  const r = Math.hypot(nx, nz);
  if (r > 2.45) {
    nx = (nx / r) * 2.45;
    nz = (nz / r) * 2.45;
  }
  // Keep clear of the pond on front-right (1.22, 0.96)
  const pdx = nx - 1.22;
  const pdz = nz - 0.96;
  const pDist = Math.hypot(pdx, pdz);
  if (pDist < 0.92) {
    const ang = pDist > 0.001 ? Math.atan2(pdz, pdx) : Math.PI;
    nx = 1.22 + Math.cos(ang) * 0.96;
    nz = 0.96 + Math.sin(ang) * 0.96;
  }
  // Keep clear of hillside rear & main cottage so characters never hide behind the hill
  const hdx = nx - HILL_CENTER_X;
  const hdz = nz - HILL_CENTER_Z;
  const hDist = Math.hypot(hdx, hdz);
  if (hDist < 2.02) {
    const ang = hDist > 0.001 ? Math.atan2(hdz, hdx) : 0.7;
    nx = HILL_CENTER_X + Math.cos(ang) * 2.04;
    nz = Math.max(-0.18, HILL_CENTER_Z + Math.sin(ang) * 2.04);
  }
  return { x: Math.max(-2.15, Math.min(2.15, nx)), z: Math.max(-0.18, Math.min(2.18, nz)) };
}

function makeGrassTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#7ac776";
  ctx.fillRect(0, 0, 256, 256);
  let seed = 4201;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 1600; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    ctx.fillStyle = rand() > 0.5 ? "rgba(155, 224, 134, 0.32)" : "rgba(62, 140, 74, 0.22)";
    ctx.fillRect(x, y, 3, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function makeRoofTexture(base: string, stripe: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = stripe;
  for (let y = 0; y < 128; y += 16) {
    ctx.fillRect(0, y, 128, 4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createCottage(opts: {
  wallColor: number;
  roofBase: string;
  roofStripe: string;
  scale?: number;
  hasAwning?: boolean;
}): { group: THREE.Group; chimneyTop: THREE.Vector3 } {
  const g = new THREE.Group();
  const s = opts.scale ?? 1;

  // Stone foundation
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(1.16, 0.18, 1.02),
    new THREE.MeshStandardMaterial({ color: 0x9b9284, roughness: 0.9 }),
  );
  base.position.y = 0.09;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  // Warm cream plaster walls
  const walls = new THREE.Mesh(
    new THREE.BoxGeometry(1.06, 0.72, 0.92),
    new THREE.MeshStandardMaterial({ color: opts.wallColor, roughness: 0.78 }),
  );
  walls.position.y = 0.54;
  walls.castShadow = true;
  walls.receiveShadow = true;
  g.add(walls);

  // Pitched prism roof (4-sided pyramid stretched cleanly)
  const roofTex = makeRoofTexture(opts.roofBase, opts.roofStripe);
  const roofGeo = new THREE.ConeGeometry(0.92, 0.62, 4);
  roofGeo.rotateY(Math.PI / 4);
  const roof = new THREE.Mesh(
    roofGeo,
    new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.68 }),
  );
  roof.scale.set(1.04, 1, 0.94);
  roof.position.y = 1.2;
  roof.castShadow = true;
  roof.receiveShadow = true;
  g.add(roof);

  // Chimney
  const chimney = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.42, 0.18),
    new THREE.MeshStandardMaterial({ color: 0xb97b5d, roughness: 0.85 }),
  );
  chimney.position.set(0.32, 1.24, -0.18);
  chimney.castShadow = true;
  g.add(chimney);

  // Door + frame
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.4, 0.05),
    new THREE.MeshStandardMaterial({ color: 0x7c4f2d, roughness: 0.8 }),
  );
  door.position.set(0, 0.38, 0.46);
  g.add(door);

  // Warm sunlit glowing windows
  const winMat = new THREE.MeshStandardMaterial({
    color: 0xfff0b2,
    emissive: 0xffcf6b,
    emissiveIntensity: 0.42,
    roughness: 0.25,
  });
  winMat.userData.isVillageWindow = true;
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x5c422c, roughness: 0.8 });
  for (const wx of [-0.31, 0.31]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.04), frameMat);
    frame.position.set(wx, 0.58, 0.46);
    g.add(frame);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.05), winMat);
    glass.position.set(wx, 0.58, 0.465);
    g.add(glass);
  }

  if (opts.hasAwning) {
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(0.84, 0.07, 0.3),
      new THREE.MeshStandardMaterial({ color: 0x3f9c67, roughness: 0.7 }),
    );
    awning.position.set(0, 0.72, 0.57);
    awning.rotation.x = 0.25;
    awning.castShadow = true;
    g.add(awning);
  }

  g.scale.setScalar(s);
  return { group: g, chimneyTop: new THREE.Vector3(0.32 * s, 1.48 * s, -0.18 * s) };
}

function createLushTree(opts: {
  x: number;
  z: number;
  scale?: number;
  blossom?: boolean;
  pine?: boolean;
}): THREE.Group {
  const g = new THREE.Group();
  const s = opts.scale ?? 1;

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.1, 0.58, 7),
    new THREE.MeshStandardMaterial({ color: 0x7d5334, roughness: 0.9 }),
  );
  trunk.position.y = 0.29;
  trunk.castShadow = true;
  g.add(trunk);

  if (opts.pine) {
    const cols = [0x3c8f57, 0x4ca667, 0x62bd79];
    cols.forEach((col, i) => {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.42 - i * 0.08, 0.48 - i * 0.04, 7),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.78 }),
      );
      cone.position.y = 0.62 + i * 0.26;
      cone.castShadow = true;
      g.add(cone);
    });
  } else {
    const leafColors = opts.blossom
      ? [0xf7a7bd, 0xfcc3d2, 0xf28fab]
      : [0x4ea85c, 0x66be6e, 0x7fd17d];
    const puffs: Array<[number, number, number, number]> = [
      [0, 0.76, 0, 0.34],
      [-0.22, 0.68, 0.12, 0.24],
      [0.22, 0.7, -0.1, 0.25],
      [0.06, 0.96, 0.04, 0.22],
    ];
    puffs.forEach(([px, py, pz, r], idx) => {
      const mesh = new THREE.Mesh(
        new THREE.IcosahedronGeometry(r, 1),
        new THREE.MeshStandardMaterial({
          color: leafColors[idx % leafColors.length],
          roughness: 0.76,
          flatShading: true,
        }),
      );
      mesh.position.set(px, py, pz);
      mesh.castShadow = true;
      g.add(mesh);
    });
  }

  g.position.set(opts.x, 0.12, opts.z);
  g.scale.setScalar(s);
  return g;
}

function createFlowerCluster(x: number, z: number, colorHex: number): THREE.Group {
  const g = new THREE.Group();
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x3b8f4d, roughness: 0.85 });
  const petalMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.55 });
  const centerMat = new THREE.MeshStandardMaterial({ color: 0xffe26a, roughness: 0.4 });
  const offsets: Array<[number, number, number]> = [
    [0, 0, 1],
    [0.14, 0.08, 0.85],
    [-0.12, 0.1, 0.9],
    [0.05, -0.13, 0.8],
  ];
  for (const [ox, oz, sc] of offsets) {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.14 * sc, 5), stemMat);
    stem.position.set(ox, 0.07 * sc, oz);
    g.add(stem);
    const bloom = new THREE.Mesh(new THREE.DodecahedronGeometry(0.055 * sc, 0), petalMat);
    bloom.position.set(ox, 0.15 * sc, oz);
    g.add(bloom);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.025 * sc, 6, 6), centerMat);
    dot.position.set(ox, 0.175 * sc, oz);
    g.add(dot);
  }
  g.position.set(x, 0.12, z);
  return g;
}

function createWindmill(): { group: THREE.Group; blades: THREE.Group } {
  const g = new THREE.Group();
  const tower = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.36, 1.35, 8),
    new THREE.MeshStandardMaterial({ color: 0xfbf4e2, roughness: 0.72 }),
  );
  tower.position.y = 0.68;
  tower.castShadow = true;
  tower.receiveShadow = true;
  g.add(tower);

  const cap = new THREE.Mesh(
    new THREE.ConeGeometry(0.27, 0.34, 8),
    new THREE.MeshStandardMaterial({ color: 0x3b8e6b, roughness: 0.65 }),
  );
  cap.position.y = 1.5;
  cap.castShadow = true;
  g.add(cap);

  const blades = new THREE.Group();
  blades.position.set(0, 1.24, 0.25);
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.07, 0.12, 10),
    new THREE.MeshStandardMaterial({ color: 0x5d432c, roughness: 0.7 }),
  );
  hub.rotation.x = Math.PI / 2;
  blades.add(hub);

  const sparMat = new THREE.MeshStandardMaterial({ color: 0x7c5433, roughness: 0.8 });
  const sailMat = new THREE.MeshStandardMaterial({ color: 0xfff8e6, roughness: 0.6, side: THREE.DoubleSide });
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI) / 2;
    const spar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.76, 0.03), sparMat);
    spar.position.y = 0.4;
    arm.add(spar);
    const sail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.015), sailMat);
    sail.position.set(0.09, 0.46, 0.015);
    sail.castShadow = true;
    arm.add(sail);
    blades.add(arm);
  }
  g.add(blades);
  return { group: g, blades };
}

function createGreenhouse(): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 0.22, 0.66),
    new THREE.MeshStandardMaterial({ color: 0x9b7e5f, roughness: 0.85 }),
  );
  base.position.y = 0.11;
  base.castShadow = true;
  g.add(base);

  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(0.86, 0.46, 0.6),
    new THREE.MeshPhysicalMaterial({
      color: 0xdff8f2,
      roughness: 0.12,
      metalness: 0.05,
      transparent: true,
      opacity: 0.58,
    }),
  );
  glass.position.y = 0.44;
  g.add(glass);

  const roof = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.32, 0.86, 10, 1, false, 0, Math.PI),
    new THREE.MeshPhysicalMaterial({
      color: 0xe6fbf6,
      roughness: 0.15,
      transparent: true,
      opacity: 0.54,
    }),
  );
  roof.rotation.z = Math.PI / 2;
  roof.position.y = 0.66;
  g.add(roof);

  // Indoor sprout beds
  const sproutMat = new THREE.MeshStandardMaterial({ color: 0x4dbf68, roughness: 0.7 });
  for (const sx of [-0.22, 0, 0.22]) {
    const plant = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 0), sproutMat);
    plant.position.set(sx, 0.3, 0);
    g.add(plant);
  }
  return g;
}

function createJiguPet3D(): {
  group: THREE.Group;
  body: THREE.Group;
  sphereMat: THREE.MeshStandardMaterial;
  landMat: THREE.MeshStandardMaterial;
  sprout: THREE.Group;
  orbitAura: THREE.Group;
  crown: THREE.Group;
} {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  // Soft shadow disc on ground (polygonOffset prevents coplanar Z-fighting with meadow/cobbles)
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.24, 16),
    new THREE.MeshBasicMaterial({
      color: 0x2b2b3a,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.026;
  group.add(shadow);

  // Ocean sphere
  const sphereMat = new THREE.MeshStandardMaterial({ color: 0x4ba9f0, roughness: 0.42, metalness: 0.05 });
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 16), sphereMat);
  sphere.position.y = 0.26;
  sphere.castShadow = true;
  body.add(sphere);

  // Emerald land patches
  const landMat = new THREE.MeshStandardMaterial({ color: 0x43c674, roughness: 0.6 });
  const patches: Array<[number, number, number, number]> = [
    [-0.1, 0.32, 0.16, 0.11],
    [0.13, 0.24, 0.14, 0.1],
    [0.02, 0.39, -0.14, 0.11],
  ];
  for (const [px, py, pz, r] of patches) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 10), landMat);
    p.position.set(px, py, pz);
    p.scale.set(1.1, 0.85, 0.65);
    body.add(p);
  }

  // Cute ink eyes & rosy cheeks
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x2b2b3a });
  const cheekMat = new THREE.MeshBasicMaterial({ color: 0xf48484 });
  for (const sx of [-0.075, 0.075]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), eyeMat);
    eye.position.set(sx, 0.28, 0.225);
    body.add(eye);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), cheekMat);
    cheek.position.set(sx * 1.45, 0.22, 0.21);
    cheek.scale.set(1.2, 0.7, 0.5);
    body.add(cheek);
  }

  // Little feet
  const footMat = new THREE.MeshStandardMaterial({ color: 0x2b2b3a, roughness: 0.7 });
  for (const fx of [-0.09, 0.09]) {
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), footMat);
    foot.position.set(fx, 0.045, 0.02);
    foot.scale.set(1, 0.65, 1.3);
    body.add(foot);
  }

  // Sprout on head (Lv.3+)
  const sprout = new THREE.Group();
  sprout.position.set(0, 0.49, 0);
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.018, 0.11, 6),
    new THREE.MeshStandardMaterial({ color: 0x288648, roughness: 0.7 }),
  );
  stem.position.y = 0.05;
  sprout.add(stem);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x5ee58a, roughness: 0.5 });
  const l1 = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), leafMat);
  l1.position.set(-0.045, 0.11, 0);
  l1.scale.set(1.3, 0.45, 0.8);
  l1.rotation.z = 0.4;
  const l2 = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), leafMat);
  l2.position.set(0.045, 0.11, 0);
  l2.scale.set(1.3, 0.45, 0.8);
  l2.rotation.z = -0.4;
  sprout.add(l1, l2);
  body.add(sprout);

  // Orbiting blossom & starlight aura (Lv.5+)
  const orbitAura = new THREE.Group();
  orbitAura.position.y = 0.28;
  const auraCols = [0xffd25e, 0x8ef2ad, 0xff9ec2, 0x99e1ff];
  for (let i = 0; i < 4; i++) {
    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.036, 0),
      new THREE.MeshStandardMaterial({
        color: auraCols[i],
        emissive: auraCols[i],
        emissiveIntensity: 0.45,
        roughness: 0.3,
      }),
    );
    const a = (i * Math.PI) / 2;
    orb.position.set(Math.cos(a) * 0.36, Math.sin(i) * 0.06, Math.sin(a) * 0.36);
    orbitAura.add(orb);
  }
  body.add(orbitAura);

  // Star crown (Lv.7+)
  const crown = new THREE.Group();
  crown.position.set(0, 0.55, 0);
  const crownRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.115, 0.02, 6, 16),
    new THREE.MeshStandardMaterial({ color: 0xffd25e, emissive: 0xffb830, emissiveIntensity: 0.48 }),
  );
  crownRing.rotation.x = Math.PI / 2;
  crown.add(crownRing);
  const crownGem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.048, 0),
    new THREE.MeshStandardMaterial({ color: 0xfff5b8, emissive: 0xffd25e, emissiveIntensity: 0.7 }),
  );
  crownGem.position.set(0, 0.055, 0.09);
  crown.add(crownGem);
  body.add(crown);

  return { group, body, sphereMat, landMat, sprout, orbitAura, crown };
}

const BIN_SKIN_PALETTE: Record<string, { body: number; lid: number }> = {
  green: { body: 0x77d695, lid: 0x3fae66 },
  sky: { body: 0x7cc2f5, lid: 0x3e98e0 },
  sun: { body: 0xffd25e, lid: 0xeaa91f },
  rose: { body: 0xf58890, lid: 0xe0525d },
};

function createBinBuddy3D(): {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  lidMat: THREE.MeshStandardMaterial;
  lid: THREE.Group;
  hats: Record<string, THREE.Group>;
  applyAppearance: (skin: string, hat: string) => void;
} {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.22, 16),
    new THREE.MeshBasicMaterial({
      color: 0x2b2b3a,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.026;
  group.add(shadow);

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x77d695, roughness: 0.45 });
  const lidMat = new THREE.MeshStandardMaterial({ color: 0x3fae66, roughness: 0.42 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.34, 0.24), bodyMat);
  body.position.y = 0.21;
  body.castShadow = true;
  bodyGroup.add(body);

  // Cute belt accent stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.055, 0.25), lidMat);
  stripe.position.y = 0.14;
  bodyGroup.add(stripe);

  // Eyes & cheeks
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x2b2b3a });
  const cheekMat = new THREE.MeshBasicMaterial({ color: 0xff9fb0 });
  for (const ex of [-0.065, 0.065]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), eyeMat);
    eye.position.set(ex, 0.26, 0.125);
    bodyGroup.add(eye);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), cheekMat);
    cheek.position.set(ex * 1.45, 0.215, 0.122);
    cheek.scale.set(1.2, 0.7, 0.5);
    bodyGroup.add(cheek);
  }

  // Feet
  const footMat = new THREE.MeshStandardMaterial({ color: 0x2b2b3a, roughness: 0.7 });
  for (const fx of [-0.08, 0.08]) {
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), footMat);
    foot.position.set(fx, 0.04, 0.02);
    foot.scale.set(1, 0.65, 1.3);
    bodyGroup.add(foot);
  }

  // Hinged lid + handle
  const lid = new THREE.Group();
  lid.position.set(0, 0.38, -0.11);
  const lidPlate = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.065, 0.28), lidMat);
  lidPlate.position.set(0, 0.032, 0.11);
  lidPlate.castShadow = true;
  lid.add(lidPlate);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.035, 0.04), lidMat);
  handle.position.set(0, 0.08, 0.11);
  lid.add(handle);

  // 4 equippable hats mounted on the lid
  const hatMount = new THREE.Group();
  hatMount.position.set(0, 0.085, 0.11);
  lid.add(hatMount);

  const sproutHat = new THREE.Group();
  const sStem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.018, 0.1, 6),
    new THREE.MeshStandardMaterial({ color: 0x2f9e55, roughness: 0.7 }),
  );
  sStem.position.y = 0.05;
  sproutHat.add(sStem);
  const sLeafMat = new THREE.MeshStandardMaterial({ color: 0x5ee58a, roughness: 0.5 });
  for (const dir of [-1, 1]) {
    const lf = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), sLeafMat);
    lf.position.set(dir * 0.045, 0.1, 0);
    lf.scale.set(1.3, 0.45, 0.8);
    lf.rotation.z = -dir * 0.45;
    sproutHat.add(lf);
  }

  const capHat = new THREE.Group();
  const capMat = new THREE.MeshStandardMaterial({ color: 0x3e98e0, roughness: 0.55 });
  const capDome = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), capMat);
  capDome.position.y = 0.01;
  capHat.add(capDome);
  const capVisor = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.022, 0.12), capMat);
  capVisor.position.set(0, 0.02, 0.13);
  capHat.add(capVisor);

  const ribbonHat = new THREE.Group();
  const ribMat = new THREE.MeshStandardMaterial({ color: 0xff7a93, roughness: 0.45 });
  for (const dir of [-1, 1]) {
    const bow = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.11, 6), ribMat);
    bow.position.set(dir * 0.07, 0.05, 0.03);
    bow.rotation.z = dir * (Math.PI / 2);
    ribbonHat.add(bow);
  }
  const ribKnot = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), ribMat);
  ribKnot.position.set(0, 0.05, 0.035);
  ribbonHat.add(ribKnot);

  const crownHat = new THREE.Group();
  const crMat = new THREE.MeshStandardMaterial({ color: 0xffd25e, emissive: 0xffb830, emissiveIntensity: 0.35, roughness: 0.3 });
  const crRing = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.095, 0.085, 8), crMat);
  crRing.position.y = 0.045;
  crownHat.add(crRing);
  const crGem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.032, 0),
    new THREE.MeshStandardMaterial({ color: 0xe0525d, emissive: 0xe0525d, emissiveIntensity: 0.4 }),
  );
  crGem.position.set(0, 0.055, 0.105);
  crownHat.add(crGem);

  const hats: Record<string, THREE.Group> = {
    sprout: sproutHat,
    cap: capHat,
    ribbon: ribbonHat,
    crown: crownHat,
  };
  Object.values(hats).forEach((h) => {
    h.visible = false;
    hatMount.add(h);
  });

  bodyGroup.add(lid);

  const applyAppearance = (skin: string, hat: string) => {
    const pal = BIN_SKIN_PALETTE[skin] ?? BIN_SKIN_PALETTE.green;
    bodyMat.color.setHex(pal.body);
    lidMat.color.setHex(pal.lid);
    for (const [key, mesh] of Object.entries(hats)) {
      mesh.visible = key === hat;
    }
  };
  applyAppearance("green", "none");

  return { group, bodyGroup, bodyMat, lidMat, lid, hats, applyAppearance };
}

function createBinVisitor3D(): {
  group: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  lid: THREE.Group;
} {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x4aa3e8, roughness: 0.48 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.2), bodyMat);
  body.position.y = 0.16;
  body.castShadow = true;
  group.add(body);

  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x2b2b3a });
  for (const ex of [-0.05, 0.05]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), eyeMat);
    eye.position.set(ex, 0.19, 0.105);
    group.add(eye);
  }

  const lid = new THREE.Group();
  lid.position.set(0, 0.31, -0.09);
  const lidPlate = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.05, 0.23), bodyMat);
  lidPlate.position.set(0, 0.025, 0.09);
  lidPlate.castShadow = true;
  lid.add(lidPlate);
  group.add(lid);

  group.visible = false;
  return { group, bodyMat, lid };
}

function createLitterCan3D(x: number, z: number, rotY: number, colorHex: number): THREE.Group {
  const g = new THREE.Group();
  const can = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.14, 8),
    new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.55, metalness: 0.35 }),
  );
  can.rotation.z = Math.PI / 2 - 0.18;
  can.position.y = 0.06;
  can.castShadow = true;
  g.add(can);
  g.position.set(x, 0.12, z);
  g.rotation.y = rotY;
  return g;
}

function createParkBench3D(x: number, z: number, rotY: number): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xa86f3e, roughness: 0.82 });
  const legMat = new THREE.MeshStandardMaterial({ color: 0x3b3a4a, roughness: 0.7 });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.2), woodMat);
  seat.position.y = 0.16;
  seat.castShadow = true;
  g.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.04), woodMat);
  back.position.set(0, 0.28, -0.09);
  back.rotation.x = -0.15;
  back.castShadow = true;
  g.add(back);
  for (const lx of [-0.22, 0.22]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.18), legMat);
    leg.position.set(lx, 0.08, 0);
    g.add(leg);
  }
  g.position.set(x, 0.12, z);
  g.rotation.y = rotY;
  return g;
}

function makeSkyDomeTexture(topHex: string, midHex: string, horizonHex: string, groundHex: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 16;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, topHex);
  grad.addColorStop(0.38, midHex);
  grad.addColorStop(0.54, horizonHex);
  grad.addColorStop(0.66, groundHex);
  grad.addColorStop(1.0, groundHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildRadiantVillageDiorama(initialStage: 1 | 2 | 3 | 4 | 5 = 1): VillageDioramaHandle {
  const root = new THREE.Group();
  const grassTex = makeGrassTexture();

  // 0. Unified 360° Panoramic Sky Dome + Grounded Rolling Valley + Distant Mountain Ring
  // (No detached HTML wallpaper — camera orbits one seamless 3D+2.5D world!)
  const skyTextures: Record<SunPeriod, THREE.CanvasTexture> = {
    morning: makeSkyDomeTexture("#69bce8", "#bce6f9", "#ffe7c2", "#a5cfa0"),
    day: makeSkyDomeTexture("#4bb6f0", "#a6e2fa", "#e2f6ec", "#8ac985"),
    sunset: makeSkyDomeTexture("#3d4587", "#b86b8e", "#f7a46e", "#6d7463"),
    night: makeSkyDomeTexture("#0c1328", "#1c2b52", "#2d406b", "#1c2a2e"),
  };
  const skyDomeMat = new THREE.MeshBasicMaterial({
    map: skyTextures.day,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(34, 24, 16), skyDomeMat);
  root.add(skyDome);

  // Sun / Moon glowing orb inside the 3D sky dome
  const sunOrbMat = new THREE.MeshBasicMaterial({ color: 0xfff3b8, fog: false });
  const sunOrb = new THREE.Mesh(new THREE.SphereGeometry(1.15, 16, 12), sunOrbMat);
  sunOrb.position.set(-12, 13, -18);
  root.add(sunOrb);

  // Continuous grounded valley floor extending seamlessly to the horizon
  const valleyTex = makeGrassTexture();
  valleyTex.repeat.set(14, 14);
  const valleyMat = new THREE.MeshStandardMaterial({
    map: valleyTex,
    color: 0x7bc779,
    roughness: 0.92,
  });
  const valleyFloor = new THREE.Mesh(new THREE.CircleGeometry(28, 40), valleyMat);
  valleyFloor.rotation.x = -Math.PI / 2;
  valleyFloor.position.y = -0.14;
  valleyFloor.receiveShadow = true;
  root.add(valleyFloor);

  // Surrounding rolling 2.5D/3D panorama hills & distant mountain silhouettes (grounded on valleyFloor)
  const midHillMat = new THREE.MeshStandardMaterial({ color: 0x6db973, roughness: 0.9, flatShading: true });
  const farMtnMat = new THREE.MeshStandardMaterial({ color: 0x6e9eb5, roughness: 0.95, flatShading: true });
  const midHillSpecs: Array<[number, number, number, number, number]> = [
    [-7.8, -6.5, 4.6, 1.9, 1],
    [0.5, -9.2, 5.8, 2.3, 1],
    [8.2, -6.2, 4.8, 2.0, 1],
    [10.2, 1.8, 4.4, 1.6, 1],
    [-9.8, 2.4, 4.5, 1.7, 1],
    [-6.2, 8.8, 4.8, 1.5, 1],
    [6.4, 8.6, 4.6, 1.4, 1],
  ];
  for (const [hx, hz, rad, height] of midHillSpecs) {
    const mound = new THREE.Mesh(new THREE.SphereGeometry(rad, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), midHillMat);
    mound.scale.set(1.25, height / rad, 1.0);
    mound.position.set(hx, -0.16, hz);
    mound.receiveShadow = true;
    root.add(mound);
  }

  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.18;
    const dist = 17.5 + (i % 3) * 2.2;
    const h = 3.4 + (i % 4) * 1.15;
    const r = 3.6 + (i % 3) * 1.1;
    const peak = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), farMtnMat);
    peak.position.set(Math.cos(a) * dist, h * 0.44 - 0.18, Math.sin(a) * dist);
    peak.rotation.y = i * 0.8;
    root.add(peak);
  }

  // Distant pine clusters & cozy perimeter cottages anchoring the playable valley into the landscape
  const distantTreeCoords: Array<[number, number, number, boolean]> = [
    [-5.6, -3.4, 1.15, true],
    [-4.8, -4.5, 0.92, false],
    [5.2, -4.2, 1.1, true],
    [6.1, -2.5, 0.95, false],
    [-5.9, 2.6, 1.05, true],
    [5.8, 3.2, 1.0, true],
    [0.2, -6.1, 1.2, true],
    [-2.8, -5.8, 0.96, false],
    [3.1, -5.6, 1.04, true],
  ];
  for (const [tx, tz, sc, isPine] of distantTreeCoords) {
    const dt = createLushTree({ x: tx, z: tz, scale: sc, pine: isPine });
    dt.position.y = -0.14;
    root.add(dt);
  }

  // Distant continuation of the brook flowing off into the rolling hills (strictly outside central meadow)
  const farStreamMat = new THREE.MeshStandardMaterial({
    color: 0x5cc5db,
    roughness: 0.2,
    metalness: 0.12,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const farStream = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 9.2), farStreamMat);
  farStream.rotation.x = -Math.PI / 2;
  farStream.rotation.z = -0.26;
  farStream.position.set(2.8, -0.09, -8.2);
  root.add(farStream);

  // 1. Grounded gently-raised central village meadow terrace (strictly separated Y heights: zero Z-fighting)
  const meadowBevel = new THREE.Mesh(
    new THREE.CylinderGeometry(3.42, 4.18, 0.24, 36),
    new THREE.MeshStandardMaterial({ color: 0x72b66c, roughness: 0.9 }),
  );
  meadowBevel.position.y = -0.04; // top = 0.08
  meadowBevel.receiveShadow = true;
  root.add(meadowBevel);

  const meadowTop = new THREE.Mesh(
    new THREE.CylinderGeometry(3.32, 3.42, 0.08, 36),
    new THREE.MeshStandardMaterial({ map: grassTex, color: 0x8fd482, roughness: 0.85 }),
  );
  meadowTop.position.y = 0.08; // top = 0.12 (MEADOW_TOP_Y), 0.04 clear above meadowBevel
  meadowTop.receiveShadow = true;
  root.add(meadowTop);

  // Elevated hillside terrace on the back-left
  const hill = new THREE.Mesh(
    new THREE.CylinderGeometry(HILL_TOP_RADIUS, HILL_BASE_RADIUS, 0.34, 24),
    new THREE.MeshStandardMaterial({ map: grassTex, color: 0x7fd078, roughness: 0.86 }),
  );
  hill.position.set(HILL_CENTER_X, 0.28, HILL_CENTER_Z); // top = 0.45 (HILL_TOP_Y)
  hill.receiveShadow = true;
  root.add(hill);

  // 2. Shimmering curved stream + pond (polygonOffset + distinct heights prevent coplanar flicker)
  const streamMat = new THREE.MeshStandardMaterial({
    color: 0x5cc5db,
    roughness: 0.16,
    metalness: 0.15,
    emissive: 0x1b667a,
    emissiveIntensity: 0.16,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const pond = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.72, 0.03, 24), streamMat);
  pond.position.set(1.22, 0.127, 0.96); // top = 0.142
  pond.receiveShadow = true;
  root.add(pond);

  const streamA = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.024, 2.05), streamMat);
  streamA.position.set(1.18, 0.124, -0.22); // top = 0.136 (below pond top)
  streamA.rotation.y = 0.26;
  root.add(streamA);

  // Warm sandstone stepping stones (non-glaring color, strictly clear of stream & hill)
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xd4c7ae,
    roughness: 0.9,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const cobbleCoords: Array<[number, number, number]> = [
    [0.0, 0.42, 0.28],
    [0.36, 0.64, 0.22],
    [-0.36, 0.62, 0.24],
    [0.04, 1.04, 0.25],
    [0.44, 1.18, 0.21],
    [-0.22, 0.12, 0.21],
    [-0.68, 0.4, 0.2],
  ];
  for (const [cx, cz, r] of cobbleCoords) {
    const tile = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.04, 0.022, 10), stoneMat);
    tile.position.set(cx, 0.127, cz); // top = 0.138
    tile.receiveShadow = true;
    root.add(tile);
  }

  // 3. 8-Level visual groups (100% parity with pixel game TOWN_8_STAGES!)
  const levelGroups: Record<number, THREE.Group> = {
    1: new THREE.Group(),
    2: new THREE.Group(),
    3: new THREE.Group(),
    4: new THREE.Group(),
    5: new THREE.Group(),
    6: new THREE.Group(),
    7: new THREE.Group(),
    8: new THREE.Group(),
  };
  Object.values(levelGroups).forEach((lg) => root.add(lg));

  // --- LV.1 (회색 동네: starter cottage + eco kiosk + 5 litter cans that clear as levels rise) ---
  const mainCottage = createCottage({
    wallColor: 0xfff5de,
    roofBase: "#d96d4f",
    roofStripe: "#b95339",
    scale: 1.05,
  });
  mainCottage.group.position.set(-1.15, HILL_TOP_Y, -0.88);
  mainCottage.group.rotation.y = 0.42;
  levelGroups[1].add(mainCottage.group);

  const swayTrees: THREE.Group[] = [];
  const t1 = createLushTree({ x: -2.25, z: 0.18, scale: 0.92 });
  swayTrees.push(t1);
  levelGroups[1].add(t1);

  const kiosk = new THREE.Group();
  const kioskPostMat = new THREE.MeshStandardMaterial({ color: 0x8b5d38, roughness: 0.85 });
  for (const [px, pz] of [[-0.26, -0.16], [0.26, -0.16], [-0.26, 0.16], [0.26, 0.16]]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.05), kioskPostMat);
    post.position.set(px, 0.21, pz);
    kiosk.add(post);
  }
  const kioskRoof = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.07, 0.46),
    new THREE.MeshStandardMaterial({ color: 0x3b9663, roughness: 0.7 }),
  );
  kioskRoof.position.y = 0.44;
  kioskRoof.castShadow = true;
  kiosk.add(kioskRoof);
  [0x4aa3e8, 0xf2b632, 0x4cbf72].forEach((col, idx) => {
    const miniBin = new THREE.Mesh(
      new THREE.BoxGeometry(0.13, 0.2, 0.13),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.6 }),
    );
    miniBin.position.set(-0.16 + idx * 0.16, 0.1, 0);
    kiosk.add(miniBin);
  });
  kiosk.position.set(-0.52, 0.12, 1.32);
  kiosk.rotation.y = 0.35;
  levelGroups[1].add(kiosk);

  // 5 litter cans matching pixel game LITTER_LEFT {1:5, 2:4, 3:3, 4:1, 5+:0}
  const litterCans: THREE.Group[] = [
    createLitterCan3D(-0.18, 1.15, 0.4, 0xd46a6a),
    createLitterCan3D(0.76, 1.35, 1.2, 0x6ea8d8),
    createLitterCan3D(-1.32, 0.92, 2.1, 0x9aa4ad),
    createLitterCan3D(1.55, 0.52, 0.8, 0xd8a852),
    createLitterCan3D(0.28, -0.35, 1.8, 0x7cb88c),
  ];
  litterCans.forEach((lc) => root.add(lc));

  // --- LV.2 (첫 정리: first color blooms + starter pine) ---
  const s2Pine = createLushTree({ x: -2.05, z: -1.35, scale: 0.85, pine: true });
  swayTrees.push(s2Pine);
  levelGroups[2].add(s2Pine);
  levelGroups[2].add(createFlowerCluster(-0.18, 0.98, 0xf27970));

  // --- LV.3 (새싹 동네: arched wooden bridge + lush trees + Jigu sprout) ---
  const bridge = new THREE.Group();
  const plankMat = new THREE.MeshStandardMaterial({ color: 0xa67346, roughness: 0.85 });
  for (let i = -3; i <= 3; i++) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.46), plankMat);
    const archY = Math.cos((i / 3.4) * (Math.PI / 2)) * 0.12;
    plank.position.set(i * 0.15, 0.16 + archY, 0);
    plank.castShadow = true;
    bridge.add(plank);
  }
  bridge.position.set(1.12, 0.02, 0.38);
  bridge.rotation.y = 0.25;
  levelGroups[3].add(bridge);

  const s3Trees = [
    createLushTree({ x: 0.28, z: -1.75, scale: 1.08 }),
    createLushTree({ x: 2.25, z: 0.25, scale: 0.92 }),
  ];
  s3Trees.forEach((t) => {
    swayTrees.push(t);
    levelGroups[3].add(t);
  });

  // --- LV.4 (초록 골목: wildflowers + butterflies) ---
  const s4Flowers: Array<[number, number, number]> = [
    [0.54, 1.44, 0xf7cf52],
    [-1.45, 0.86, 0xb88be6],
    [1.82, 1.42, 0xf27970],
  ];
  s4Flowers.forEach(([fx, fz, col]) => levelGroups[4].add(createFlowerCluster(fx, fz, col)));

  const butterflies: Array<{ group: THREE.Group; radius: number; speed: number; phase: number; yBase: number }> = [];
  const bfColors = [0xffd25e, 0xff8fab, 0x8be2ff];
  for (let i = 0; i < 5; i++) {
    const bg = new THREE.Group();
    const wingMat = new THREE.MeshStandardMaterial({ color: bfColors[i % bfColors.length], roughness: 0.4, side: THREE.DoubleSide });
    const lw = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.07), wingMat);
    lw.position.x = -0.045;
    const rw = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.07), wingMat);
    rw.position.x = 0.045;
    bg.add(lw, rw);
    levelGroups[4].add(bg);
    butterflies.push({ group: bg, radius: 0.9 + i * 0.36, speed: 0.7 + i * 0.16, phase: i * 1.4, yBase: 0.72 + (i % 3) * 0.22 });
  }

  // --- LV.5 (깨끗한 거리: zero litter, market cottage, fountain, park bench, Jigu petal aura) ---
  const marketCottage = createCottage({
    wallColor: 0xfef0d4,
    roofBase: "#47936e",
    roofStripe: "#357656",
    scale: 0.88,
    hasAwning: true,
  });
  marketCottage.group.position.set(0.32, 0.12, -1.08);
  marketCottage.group.rotation.y = -0.35;
  levelGroups[5].add(marketCottage.group);

  const fountain = new THREE.Group();
  const basin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.38, 0.32, 0.18, 14),
    new THREE.MeshStandardMaterial({ color: 0xd9d2c5, roughness: 0.82 }),
  );
  basin.position.y = 0.09;
  basin.castShadow = true;
  fountain.add(basin);
  const fWater = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.06, 14), streamMat);
  fWater.position.y = 0.16;
  fountain.add(fWater);
  const spire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.1, 0.34, 10),
    new THREE.MeshStandardMaterial({ color: 0xc9c0b1, roughness: 0.8 }),
  );
  spire.position.y = 0.28;
  fountain.add(spire);
  fountain.position.set(-0.08, 0.12, 0.25);
  levelGroups[5].add(fountain);
  levelGroups[5].add(createParkBench3D(0.55, 0.98, -0.4));

  // --- LV.6 (쉼터 동네: solar greenhouse + cherry blossom trees) ---
  const greenhouse = createGreenhouse();
  greenhouse.position.set(-1.72, 0.12, 0.56);
  greenhouse.rotation.y = 0.52;
  levelGroups[6].add(greenhouse);

  const blossomA = createLushTree({ x: -1.68, z: 1.24, scale: 1.05, blossom: true });
  const blossomB = createLushTree({ x: 1.88, z: -1.25, scale: 0.96, blossom: true });
  swayTrees.push(blossomA, blossomB);
  levelGroups[6].add(blossomA, blossomB);

  // --- LV.7 (작은 숲: eco-windmill + lantern posts + soaring 3D birds + Jigu star crown) ---
  const windmill = createWindmill();
  windmill.group.position.set(1.88, 0.12, -0.58);
  windmill.group.rotation.y = -0.55;
  levelGroups[7].add(windmill.group);

  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xffe694,
    emissive: 0xffc84d,
    emissiveIntensity: 0.75,
  });
  for (const [lx, lz] of [[-0.55, 0.46], [0.46, 0.66], [0.76, -0.56]]) {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.025, 0.52, 6),
      new THREE.MeshStandardMaterial({ color: 0x3b3a4a, roughness: 0.7 }),
    );
    pole.position.set(lx, 0.38, lz);
    levelGroups[7].add(pole);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), lampMat);
    bulb.position.set(lx, 0.66, lz);
    levelGroups[7].add(bulb);
  }

  const birds: Array<{ group: THREE.Group; radius: number; speed: number; phase: number; yBase: number }> = [];
  const birdMat = new THREE.MeshStandardMaterial({ color: 0xfffdf8, roughness: 0.5, side: THREE.DoubleSide });
  for (let i = 0; i < 3; i++) {
    const bg = new THREE.Group();
    const lw = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.07), birdMat);
    lw.position.x = -0.09;
    const rw = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.07), birdMat);
    rw.position.x = 0.09;
    bg.add(lw, rw);
    levelGroups[7].add(bg);
    birds.push({ group: bg, radius: 1.85 + i * 0.45, speed: 0.55 + i * 0.14, phase: i * 2.1, yBase: 2.05 + i * 0.28 });
  }

  // --- LV.8 (지구가 웃는 동네: pastel rainbow arc + full blossom sanctuary + radiant golden sparkles) ---
  const s8Trees = [
    createLushTree({ x: -0.52, z: -2.28, scale: 1.15, blossom: true }),
    createLushTree({ x: 1.25, z: -2.05, scale: 0.95, pine: true }),
    createLushTree({ x: 2.38, z: 1.18, scale: 0.92, blossom: true }),
  ];
  s8Trees.forEach((t) => {
    swayTrees.push(t);
    levelGroups[8].add(t);
  });

  const rainbowColors = [0xff8a80, 0xffd180, 0xffff8d, 0xa7ffeb, 0x82b1ff];
  rainbowColors.forEach((col, i) => {
    const arc = new THREE.Mesh(
      new THREE.TorusGeometry(2.15 - i * 0.08, 0.038, 8, 36, Math.PI),
      new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.16,
        roughness: 0.35,
        transparent: true,
        opacity: 0.72,
      }),
    );
    arc.position.set(0.35, 0.24, -0.45);
    arc.rotation.y = -0.35;
    levelGroups[8].add(arc);
  });

  const sanctuarySparkles: Array<{ mesh: THREE.Mesh; bx: number; bz: number; phase: number }> = [];
  const sparkleMat = new THREE.MeshStandardMaterial({ color: 0xffe478, emissive: 0xffcf40, emissiveIntensity: 0.75 });
  for (let i = 0; i < 10; i++) {
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), sparkleMat);
    const a = (i / 10) * Math.PI * 2;
    const rad = 1.15 + (i % 3) * 0.55;
    const bx = Math.cos(a) * rad;
    const bz = Math.sin(a) * rad;
    m.position.set(bx, 0.95 + (i % 4) * 0.28, bz);
    levelGroups[8].add(m);
    sanctuarySparkles.push({ mesh: m, bx, bz, phase: i * 0.75 });
  }

  // Floating clouds (always present, drift slowly)
  const clouds: Array<{ mesh: THREE.Group; baseX: number; speed: number }> = [];
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xfffdf8, roughness: 0.9, flatShading: true });
  [
    { x: -1.8, y: 2.55, z: -1.6, s: 0.82, sp: 0.14 },
    { x: 1.7, y: 2.85, z: -0.8, s: 0.68, sp: 0.1 },
    { x: 0.1, y: 2.68, z: 1.8, s: 0.62, sp: 0.12 },
  ].forEach((cf) => {
    const cg = new THREE.Group();
    [
      [0, 0, 0, 0.35],
      [-0.28, -0.04, 0.04, 0.26],
      [0.28, -0.05, -0.03, 0.25],
    ].forEach(([cx, cy, cz, r]) => {
      const p = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), cloudMat);
      p.position.set(cx, cy, cz);
      cg.add(p);
    });
    cg.position.set(cf.x, cf.y, cf.z);
    cg.scale.setScalar(cf.s);
    root.add(cg);
    clouds.push({ mesh: cg, baseX: cf.x, speed: cf.sp });
  });

  // Chimney smoke puffs
  const smokeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.55,
    roughness: 0.95,
  });
  const smokePuffs: Array<{ mesh: THREE.Mesh; phase: number }> = [];
  for (let i = 0; i < 4; i++) {
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.08, 0), smokeMat);
    root.add(puff);
    smokePuffs.push({ mesh: puff, phase: i * 0.25 });
  }

  // 3D 지구이 펫 에이전트 (단일 자율 펫 · 터치 이동 · 쓰다듬기 점프 · 4단 진화)
  const jigu = createJiguPet3D();
  jigu.group.position.set(-0.08, MEADOW_TOP_Y, 1.02);
  jigu.group.userData.isJiguPet = true;
  root.add(jigu.group);

  // 3D 꾸미기 통 친구 캐릭터 (사용자 skin + hat 실시간 반영, 지구이와 함께 마당 산책)
  const binBuddy = createBinBuddy3D();
  binBuddy.group.position.set(0.62, MEADOW_TOP_Y, 1.18);
  binBuddy.group.userData.isBinBuddy = true;
  root.add(binBuddy.group);

  // 3D 축하 수거함 방문객 
  const binVisitor = createBinVisitor3D();
  root.add(binVisitor.group);
  let visitorTimer = 0;

  // 3D 기쁨 파티클 버스트 (하트/별/나뭇잎/물방울)
  const burstGroup = new THREE.Group();
  root.add(burstGroup);
  const bursts: Array<{
    mesh: THREE.Mesh;
    mat: THREE.MeshStandardMaterial;
    vx: number;
    vy: number;
    vz: number;
    life: number;
    maxLife: number;
  }> = [];
  for (let i = 0; i < 10; i++) {
    const mat = new THREE.MeshStandardMaterial({ color: 0xff6b7a, emissive: 0xff4d6d, emissiveIntensity: 0.4 });
    const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), mat);
    mesh.visible = false;
    burstGroup.add(mesh);
    bursts.push({ mesh, mat, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1 });
  }

  const spawnBurstAt = (origin: THREE.Vector3, colors: number[], yOffset = 0.45) => {
    bursts.forEach((b, idx) => {
      const a = (idx / bursts.length) * Math.PI * 2;
      const col = colors[idx % colors.length];
      b.mat.color.setHex(col);
      b.mat.emissive.setHex(col);
      b.mesh.position.set(origin.x, origin.y + yOffset, origin.z);
      b.vx = Math.cos(a) * (0.55 + (idx % 3) * 0.25);
      b.vy = 1.2 + (idx % 4) * 0.25;
      b.vz = Math.sin(a) * (0.55 + (idx % 3) * 0.25);
      b.life = 1.15;
      b.maxLife = 1.15;
      b.mesh.visible = true;
    });
  };

  const spawnBurst = (kind: "pet" | "dispose" | "talk") => {
    const colors =
      kind === "pet"
        ? [0xff6b7a, 0xff9ec2, 0xffe478]
        : kind === "dispose"
          ? [0xffd25e, 0x5ee58a, 0x6dc7ff]
          : [0x5ee58a, 0xffe478];
    spawnBurstAt(jigu.group.position, colors, 0.45);
  };

  let petTarget = new THREE.Vector2(-0.08, 1.02);
  let petIdleTimer = 2.4;
  let petHappyTimer = 0;

  let binTarget = new THREE.Vector2(0.62, 1.18);
  let binIdleTimer = 3.1;
  let binHappyTimer = 0;

  let windmillBoostTimer = 0;
  let kioskBounceTimer = 0;
  let cottagePulseTimer = 0;

  // 3D Weather particles (raindrops / snowflakes) + night fireflies
  const fxGroup = new THREE.Group();
  root.add(fxGroup);
  const rainMat = new THREE.MeshBasicMaterial({ color: 0x8fd6ff, transparent: true, opacity: 0.72 });
  const snowMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.88 });
  const fireflyMat = new THREE.MeshBasicMaterial({ color: 0xffe478 });

  const drops: Array<{ mesh: THREE.Mesh; speed: number; phase: number }> = [];
  for (let i = 0; i < 42; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.22, 0.025), rainMat);
    m.position.set((Math.random() - 0.5) * 5.6, 0.4 + Math.random() * 3.2, (Math.random() - 0.5) * 5.2);
    m.visible = false;
    fxGroup.add(m);
    drops.push({ mesh: m, speed: 4.5 + Math.random() * 2.2, phase: Math.random() * 6 });
  }

  const fireflies: Array<{ mesh: THREE.Mesh; bx: number; bz: number; phase: number }> = [];
  for (let i = 0; i < 12; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), fireflyMat);
    const bx = (Math.random() - 0.5) * 4.2;
    const bz = (Math.random() - 0.5) * 4.0;
    m.position.set(bx, 0.45 + Math.random() * 0.8, bz);
    m.visible = false;
    fxGroup.add(m);
    fireflies.push({ mesh: m, bx, bz, phase: i * 0.8 });
  }

  let envPeriod: SunPeriod = "day";
  let envWeather: WeatherCondition = "clear";

  const setEnvironment = (period: SunPeriod, weather: WeatherCondition, glow: number) => {
    envPeriod = period;
    envWeather = weather;
    skyDomeMat.map = skyTextures[period];
    skyDomeMat.needsUpdate = true;
    sunOrbMat.color.setHex(period === "night" ? 0xfff2c2 : period === "sunset" ? 0xffb36b : 0xfff5c8);
    sunOrb.position.set(
      period === "morning" ? -14 : period === "sunset" ? 14 : -8,
      period === "sunset" ? 6.5 : period === "night" ? 13 : 14.5,
      -18,
    );
    const isRain = weather === "rain" || weather === "heavy_rain" || weather === "drizzle" || weather === "thunder";
    const isSnow = weather === "snow";
    for (const d of drops) {
      d.mesh.visible = isRain || isSnow;
      d.mesh.material = isSnow ? snowMat : rainMat;
      d.mesh.scale.set(isSnow ? 1.8 : 1, isSnow ? 0.22 : 1, isSnow ? 1.8 : 1);
    }
    for (const ff of fireflies) {
      ff.mesh.visible = currentLevel >= 3 && (period === "night" || glow > 0.6);
    }
    const winIntensity = period === "night" ? 1.35 : period === "sunset" ? 0.85 : 0.35;
    root.traverse((obj) => {
      const mat = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (mat && mat.userData?.isVillageWindow) {
        mat.emissiveIntensity = winIntensity;
      }
    });
    lampMat.emissiveIntensity = period === "night" ? 1.5 : period === "sunset" ? 1.0 : 0.45;
  };

  const LITTER_BY_LEVEL: Record<number, number> = { 1: 5, 2: 4, 3: 3, 4: 1 };
  const MEADOW_PALETTE_8 = [
    0x9ba690, // Lv.1 회색 동네
    0x96be8a, // Lv.2 첫 정리
    0x88cc82, // Lv.3 새싹 동네
    0x7ed47d, // Lv.4 초록 골목
    0x71d678, // Lv.5 깨끗한 거리
    0x68d774, // Lv.6 쉼터 동네
    0x60d872, // Lv.7 작은 숲
    0x56dc72, // Lv.8 지구가 웃는 동네
  ];

  let currentLevel = 1;
  const setLevel = (level: number) => {
    const lv = Math.max(1, Math.min(8, Math.round(level)));
    currentLevel = lv;
    for (let i = 1; i <= 8; i++) {
      levelGroups[i].visible = i <= lv;
    }
    const litterCount = LITTER_BY_LEVEL[lv] ?? 0;
    litterCans.forEach((lc, idx) => {
      lc.visible = idx < litterCount;
    });
    const meadowMat = meadowTop.material as THREE.MeshStandardMaterial;
    const colHex = MEADOW_PALETTE_8[lv - 1];
    meadowMat.color.setHex(colHex);
    valleyMat.color.setHex(colHex);
    midHillMat.color.setHex(lv === 1 ? 0x899482 : lv <= 3 ? 0x78b275 : 0x5eb46c);
    farMtnMat.color.setHex(lv === 1 ? 0x8d959b : 0x6ea0b8);
    // Lv.1 회색 지구이 → Lv.2+ 선명한 푸른 지구이
    jigu.sphereMat.color.setHex(lv === 1 ? 0x8ea4b5 : 0x4ba9f0);
    jigu.landMat.color.setHex(lv === 1 ? 0x87998c : 0x43c674);
    jigu.sprout.visible = lv >= 3;
    jigu.orbitAura.visible = lv >= 5;
    jigu.crown.visible = lv >= 7;
    for (const ff of fireflies) {
      ff.mesh.visible = lv >= 3 && envPeriod === "night";
    }
  };

  const STAGE5_TO_LEVEL8: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 1, 2: 3, 3: 5, 4: 7, 5: 8 };
  const setStage = (stage: 1 | 2 | 3 | 4 | 5) => {
    setLevel(STAGE5_TO_LEVEL8[stage]);
  };
  setStage(initialStage);

  const setPetTarget = (x: number, z: number) => {
    const clamped = clampVisibleWalkPoint(x, z);
    petTarget.set(clamped.x, clamped.z);
  };

  const setBinAppearance = (skin: string, hat: string) => {
    binBuddy.applyAppearance(skin, hat);
  };

  const triggerPetHappy = (kind: "pet" | "dispose" | "talk" = "pet") => {
    petHappyTimer = 1.45;
    spawnBurst(kind);
  };

  const triggerBinHappy = () => {
    binHappyTimer = 1.5;
    spawnBurstAt(binBuddy.group.position, [0x77d695, 0xffd25e, 0x8cc8f2], 0.5);
  };

  const triggerLandmark = (id: LandmarkId) => {
    if (id === "windmill") {
      windmillBoostTimer = 3.2;
      spawnBurstAt(windmill.group.position, [0x99e1ff, 0xffe478, 0xffffff], 1.25);
    } else if (id === "fountain") {
      spawnBurstAt(fountain.position, [0x5cc5db, 0xa8f0ff, 0xffffff], 0.5);
    } else if (id === "kiosk") {
      kioskBounceTimer = 1.3;
      spawnBurstAt(kiosk.position, [0x4aa3e8, 0xf2b632, 0x4cbf72], 0.52);
    } else if (id === "cottage") {
      cottagePulseTimer = 2.0;
      spawnBurstAt(mainCottage.group.position, [0xffe08a, 0xffb36b, 0xfff5d6], 1.1);
    }
  };

  const BIN_COLORS: Partial<Record<CategoryId, number>> = {
    pet: 0x3b9ae8,
    can: 0xe26262,
    paper: 0xf0b53e,
    carton: 0x46b879,
    glass: 0x38b2ac,
    plastic: 0x52c47d,
    vinyl: 0x9b72cf,
    styro: 0xe68a5c,
    special: 0xe05d94,
    general: 0x7b8794,
  };

  const triggerDisposalCelebrate = (category: CategoryId = "pet") => {
    triggerPetHappy("dispose");
    binHappyTimer = 2.2;
    binVisitor.bodyMat.color.setHex(BIN_COLORS[category] ?? 0x3b9ae8);
    const p = jigu.group.position;
    const clamped = clampVisibleWalkPoint(p.x + 0.56, p.z + 0.14);
    const vy = groundHeightAt(clamped.x, clamped.z);
    binVisitor.group.position.set(clamped.x, vy, clamped.z);
    binVisitor.group.lookAt(p.x, vy + 0.15, p.z);
    binVisitor.group.visible = true;
    visitorTimer = 4.5;
  };

  const getPetPos = () => jigu.group.position.clone();

  const smokeOrigin = mainCottage.group.position.clone().add(mainCottage.chimneyTop);

  const update = (elapsed: number, dt: number) => {
    // Windmill blades spin gracefully (Lv.7+) + interactive boost on tap
    if (windmillBoostTimer > 0) windmillBoostTimer = Math.max(0, windmillBoostTimer - dt);
    if (levelGroups[7].visible) {
      const spinSpeed = windmillBoostTimer > 0 ? 4.8 : 1.15;
      windmill.blades.rotation.z -= dt * spinSpeed;
      for (const bd of birds) {
        const a = elapsed * bd.speed + bd.phase;
        bd.group.position.set(
          Math.cos(a) * bd.radius,
          bd.yBase + Math.sin(elapsed * 2.1 + bd.phase) * 0.18,
          Math.sin(a) * bd.radius,
        );
        bd.group.rotation.y = -a;
        const flap = Math.sin(elapsed * 10 + bd.phase) * 0.52;
        bd.group.children[0].rotation.z = flap;
        bd.group.children[1].rotation.z = -flap;
      }
    }

    // Kiosk interactive bounce
    if (kioskBounceTimer > 0) {
      kioskBounceTimer = Math.max(0, kioskBounceTimer - dt);
      kiosk.position.y = MEADOW_TOP_Y + Math.abs(Math.sin(kioskBounceTimer * Math.PI * 3)) * 0.11;
    } else {
      kiosk.position.y = MEADOW_TOP_Y;
    }

    // Cottage interactive warm window glow pulse
    if (cottagePulseTimer > 0) {
      cottagePulseTimer = Math.max(0, cottagePulseTimer - dt);
      const pulse = 0.65 + Math.abs(Math.sin(cottagePulseTimer * Math.PI * 2.5)) * 1.1;
      mainCottage.group.traverse((obj) => {
        const mat = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (mat && mat.userData?.isVillageWindow) {
          mat.emissiveIntensity = pulse;
        }
      });
    }

    // Gentle tree breeze
    // 바람 세기가 천천히 일렁이는 돌풍 계수 (0.55~1.45)
    const gust = 1 + 0.45 * Math.sin(elapsed * 0.37) * Math.sin(elapsed * 0.11 + 1.3);
    for (let i = 0; i < swayTrees.length; i++) {
      swayTrees[i].rotation.z = Math.sin(elapsed * 1.4 + i * 0.9) * 0.032 * gust;
      swayTrees[i].rotation.x = Math.sin(elapsed * 0.9 + i * 1.7) * 0.012 * gust;
    }

    // Clouds bob and drift softly
    for (let i = 0; i < clouds.length; i++) {
      const cl = clouds[i];
      cl.mesh.position.x = cl.baseX + Math.sin(elapsed * cl.speed * 0.6 + i * 2) * 1.5;
      cl.mesh.position.y += Math.sin(elapsed * 0.9 + i) * 0.0008;
    }

    // Chimney smoke rise (Lv.2+)
    for (const sp of smokePuffs) {
      const t = (elapsed * 0.38 + sp.phase) % 1;
      sp.mesh.position.set(
        smokeOrigin.x + Math.sin(t * 5) * 0.07,
        smokeOrigin.y + t * 0.78,
        smokeOrigin.z - t * 0.14,
      );
      const sc = 0.55 + t * 1.25;
      sp.mesh.scale.setScalar(sc);
      sp.mesh.visible = currentLevel >= 2;
    }

    // Butterflies flutter in Lv.4+
    if (levelGroups[4].visible) {
      for (const bf of butterflies) {
        const a = elapsed * bf.speed + bf.phase;
        bf.group.position.set(
          Math.cos(a) * bf.radius,
          bf.yBase + Math.sin(elapsed * 3.4 + bf.phase) * 0.14,
          Math.sin(a) * bf.radius,
        );
        bf.group.rotation.y = -a;
        const flap = Math.sin(elapsed * 16 + bf.phase) * 0.65;
        bf.group.children[0].rotation.y = flap;
        bf.group.children[1].rotation.y = -flap;
      }
    }

    // Lv.8 sanctuary golden sparkles bob & spin
    if (levelGroups[8].visible) {
      for (const sp of sanctuarySparkles) {
        sp.mesh.position.y = 0.95 + Math.sin(elapsed * 2.3 + sp.phase) * 0.24;
        sp.mesh.rotation.y = elapsed * 2.2 + sp.phase;
      }
    }

    // Orbiting aura on Jigu (Lv.5+)
    if (jigu.orbitAura.visible) {
      jigu.orbitAura.rotation.y = elapsed * 2.2;
    }

    // 3D 지구이 펫 자율 산책 + 터치 이동 + 기쁨 점프 (항상 언덕 앞 가시 광장 유지)
    const dx = petTarget.x - jigu.group.position.x;
    const dz = petTarget.y - jigu.group.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.06) {
      const step = Math.min(dist, dt * 1.15);
      jigu.group.position.x += (dx / dist) * step;
      jigu.group.position.z += (dz / dist) * step;
      jigu.group.rotation.y = Math.atan2(dx, dz);
      jigu.body.position.y = Math.abs(Math.sin(elapsed * 10)) * 0.09;
    } else {
      jigu.body.position.y = Math.sin(elapsed * 2.8) * 0.02;
      petIdleTimer -= dt;
      if (petIdleTimer <= 0) {
        petIdleTimer = 2.6 + Math.random() * 2.2;
        const rx = -1.1 + Math.random() * 2.1;
        const rz = 0.25 + Math.random() * 1.6;
        setPetTarget(rx, rz);
      }
    }
    const targetGroundY = groundHeightAt(jigu.group.position.x, jigu.group.position.z);
    jigu.group.position.y += (targetGroundY - jigu.group.position.y) * Math.min(1, dt * 12);

    if (petHappyTimer > 0) {
      petHappyTimer = Math.max(0, petHappyTimer - dt);
      const jump = Math.abs(Math.sin(petHappyTimer * Math.PI * 2.5)) * 0.32;
      jigu.body.position.y = jump;
      jigu.body.rotation.y += dt * 7;
    } else {
      jigu.body.rotation.y *= 0.88;
    }

    // 3D 꾸미기 통 친구 자율 산책 + 뚜껑 바운스
    const bdx = binTarget.x - binBuddy.group.position.x;
    const bdz = binTarget.y - binBuddy.group.position.z;
    const bDist = Math.hypot(bdx, bdz);
    if (bDist > 0.06) {
      const bStep = Math.min(bDist, dt * 0.92);
      binBuddy.group.position.x += (bdx / bDist) * bStep;
      binBuddy.group.position.z += (bdz / bDist) * bStep;
      binBuddy.group.rotation.y = Math.atan2(bdx, bdz);
      binBuddy.bodyGroup.position.y = Math.abs(Math.sin(elapsed * 8.5)) * 0.07;
      binBuddy.lid.rotation.x = -Math.abs(Math.sin(elapsed * 8.5)) * 0.22;
    } else {
      binBuddy.bodyGroup.position.y = Math.sin(elapsed * 2.4 + 1.2) * 0.018;
      binBuddy.lid.rotation.x *= 0.85;
      binIdleTimer -= dt;
      if (binIdleTimer <= 0) {
        binIdleTimer = 3.0 + Math.random() * 2.5;
        const side = Math.random() > 0.5 ? 0.65 : -0.65;
        const c = clampVisibleWalkPoint(jigu.group.position.x + side, jigu.group.position.z + (Math.random() - 0.5) * 0.7);
        binTarget.set(c.x, c.z);
      }
    }
    const binGroundY = groundHeightAt(binBuddy.group.position.x, binBuddy.group.position.z);
    binBuddy.group.position.y += (binGroundY - binBuddy.group.position.y) * Math.min(1, dt * 12);

    if (binHappyTimer > 0) {
      binHappyTimer = Math.max(0, binHappyTimer - dt);
      binBuddy.bodyGroup.position.y = Math.abs(Math.sin(binHappyTimer * Math.PI * 3)) * 0.26;
      binBuddy.lid.rotation.x = -Math.abs(Math.sin(binHappyTimer * Math.PI * 5)) * 0.75;
    }

    // 3D Celebrating Bin Buddy Visitor animation
    if (visitorTimer > 0) {
      visitorTimer = Math.max(0, visitorTimer - dt);
      binVisitor.lid.rotation.x = -Math.abs(Math.sin(elapsed * 11)) * 0.72;
      const vGround = groundHeightAt(binVisitor.group.position.x, binVisitor.group.position.z);
      binVisitor.group.position.y = vGround + Math.abs(Math.sin(elapsed * 7)) * 0.09;
      if (visitorTimer <= 0) {
        binVisitor.group.visible = false;
      }
    }

    // 3D burst particles update
    for (const b of bursts) {
      if (b.life <= 0) continue;
      b.life -= dt;
      if (b.life <= 0) {
        b.mesh.visible = false;
        continue;
      }
      b.mesh.position.x += b.vx * dt;
      b.mesh.position.y += b.vy * dt;
      b.mesh.position.z += b.vz * dt;
      b.vy -= 2.4 * dt;
      b.mesh.rotation.y += dt * 6;
      const sc = Math.max(0.05, b.life / b.maxLife);
      b.mesh.scale.setScalar(sc);
    }

    // 3D Weather particles update
    if (envWeather === "snow") {
      for (const d of drops) {
        d.mesh.position.y -= dt * (d.speed * 0.25);
        d.mesh.position.x += Math.sin(elapsed * 1.8 + d.phase) * dt * 0.25;
        if (d.mesh.position.y < 0.1) d.mesh.position.y = 3.4;
      }
    } else if (envWeather === "rain" || envWeather === "heavy_rain" || envWeather === "drizzle" || envWeather === "thunder") {
      for (const d of drops) {
        d.mesh.position.y -= dt * d.speed;
        if (d.mesh.position.y < 0.1) d.mesh.position.y = 3.4;
      }
    }

    if (envPeriod === "night" && currentLevel >= 3) {
      for (const ff of fireflies) {
        ff.mesh.position.y = 0.45 + Math.sin(elapsed * 2.2 + ff.phase) * 0.18;
        ff.mesh.position.x = ff.bx + Math.cos(elapsed * 0.9 + ff.phase) * 0.25;
      }
    }
  };

  return {
    root,
    petGroup: jigu.group,
    binBuddyGroup: binBuddy.group,
    walkTargets: [meadowTop, hill],
    landmarkGroups: {
      cottage: mainCottage.group,
      kiosk,
      fountain,
      windmill: windmill.group,
    },
    setStage,
    setLevel,
    setBinAppearance,
    setPetTarget,
    triggerPetHappy,
    triggerBinHappy,
    triggerLandmark,
    triggerDisposalCelebrate,
    setEnvironment,
    getPetPos,
    update,
  };
}
