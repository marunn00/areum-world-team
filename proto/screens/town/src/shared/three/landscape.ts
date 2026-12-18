import * as THREE from "three";
import type { SunPeriod, WeatherCondition } from "@/domain/liveWorld";

const skies = {
  morning: { zenith: 0x6daedb, horizon: 0xffe2b1, glow: 0xffb656 },
  day: { zenith: 0x378cc4, horizon: 0xcde4e7, glow: 0xffedae },
  sunset: { zenith: 0x585483, horizon: 0xf8ae80, glow: 0xff8849 },
  night: { zenith: 0x0e1836, horizon: 0x334467, glow: 0xadc6ff },
};

export function skyPalette(period: SunPeriod, weather: WeatherCondition) {
  const clear = skies[period];
  const cloudy = weather !== "clear" && weather !== "partly_cloudy";
  const horizon = cloudy ? (period === "night" ? 0x313b50 : 0xb8c7ce) : clear.horizon;
  return { ...clear, horizon, cloudy };
}

export function seededRandom(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

function skySprite(cloud: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = cloud ? 512 : 192;
  canvas.height = 192;
  const ctx = canvas.getContext("2d")!;
  if (cloud) {
    const rand = seededRandom(709);
    for (let i = 0; i < 95; i++) {
      const x = 64 + rand() * 384;
      const y = 129 - Math.sin((x - 64) * Math.PI / 384) * rand() * 70;
      const r = 14 + rand() * 37;
      const brush = ctx.createRadialGradient(x, y, 0, x, y, r);
      const rgb = y > 109 ? "224,234,232" : "255,253,232";
      brush.addColorStop(0, `rgba(${rgb},0.8)`);
      brush.addColorStop(0.69, `rgba(${rgb},0.54)`);
      brush.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = brush;
      ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
  } else {
    const halo = ctx.createRadialGradient(96, 96, 0, 96, 96, 96);
    halo.addColorStop(0.145, "#fffef2");
    halo.addColorStop(0.16, "#fffbeaac");
    halo.addColorStop(0.35, "#fff3bd59");
    halo.addColorStop(1, "#ffe79600");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, 192, 192);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.SpriteMaterial({ map, fog: false, depthWrite: false, toneMapped: false });
}

export function addSky(root: THREE.Group) {
  const vignette = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false,
    vertexShader: `varying vec2 p; void main(){p=position.xy; gl_Position=vec4(p,0.,1.);}`,
    fragmentShader: `varying vec2 p; void main(){
      gl_FragColor=vec4(.06,.14,.21,.16*smoothstep(.24,1.95,dot(p,p)));
    }`,
  }));
  vignette.frustumCulled = false;
  vignette.renderOrder = 100;
  root.add(vignette);
  const uniforms = {
    zenith: { value: new THREE.Color() },
    horizon: { value: new THREE.Color() },
    glow: { value: new THREE.Color() },
    sun: { value: new THREE.Vector3() },
    strength: { value: 0 },
  };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(42, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms,
    vertexShader: `
      varying vec3 direction;
      void main(){
        direction = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec3 direction;
      uniform vec3 zenith, horizon, glow, sun;
      uniform float strength;
      void main(){
        vec3 d = normalize(direction);
        vec3 sky = mix(horizon, zenith, smoothstep(-.17,.035,d.y));
        float light = exp(-6. * distance(d, sun));
        gl_FragColor = vec4(mix(sky,glow,light*strength),1.);
        #include <colorspace_fragment>
      }`,
  }));
  dome.renderOrder = -10;
  const orb = new THREE.Sprite(skySprite(false));
  orb.scale.setScalar(9);
  orb.renderOrder = -1;
  root.add(dome, orb);

  const cloud = skySprite(true);
  const layers = [new THREE.Group(), new THREE.Group()];
  root.add(...layers);
  for (let layer = 0; layer < layers.length; layer++) {
    const radius = 33 - layer * 6;
    for (let i = 0; i < 13; i++) {
      const a = i * Math.PI * 2 / 13 + layer * 0.31;
      const puff = new THREE.Sprite(cloud);
      puff.position.set(radius * Math.cos(a), 2.8 + 1.6 * Math.sin(4 * a) + layer, radius * Math.sin(a));
      puff.scale.set(14 + 3 * Math.cos(a * 7), 4.5 + Math.sin(a * 5), 1);
      puff.renderOrder = -2 + layer;
      layers[layer].add(puff);
    }
  }

  const ridges: THREE.MeshBasicMaterial[] = [];
  for (let layer = 0; layer < 3; layer++) {
    const radius = 23 - layer * 5;
    const geom = new THREE.CylinderGeometry(radius, radius - 3, 1, 256, 3, true);
    const pos = geom.getAttribute("position");
    const colors = [];
    const far = layer === 0;
    for (let i = 0; i < pos.count; i++) {
      const a = Math.atan2(pos.getX(i), pos.getZ(i)) + layer * 1.7;
      const u = pos.getY(i) + 0.5;
      const profile = 0.98 * Math.sin(a * 9) + 0.53 * Math.sin(a * 17) + 0.25 * Math.cos(a * 43) + 0.16 * Math.sin(a * 83);
      const peak = (far ? -0.55 : -0.05) + profile * (1 - layer * 0.29) - layer * 0.42;
      pos.setY(i, THREE.MathUtils.lerp(-6, peak, u));
      const light = 0.76 + 0.12 * Math.sin(21 * a + u) + 0.09 * Math.cos(45 * a);
      colors.push(light, light, light + 0.08);
    }
    geom.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, toneMapped: false });
    root.add(new THREE.Mesh(geom, mat));
    ridges.push(mat);
  }
  const ridgeColors = [0x7092af, 0x638497, 0x60867c];
  return {
    setEnvironment(period: SunPeriod, weather: WeatherCondition) {
      const palette = skyPalette(period, weather);
      const night = period === "night";
      uniforms.horizon.value.setHex(palette.horizon);
      uniforms.zenith.value.setHex(palette.zenith).lerp(uniforms.horizon.value, palette.cloudy ? 0.7 : 0);
      uniforms.glow.value.setHex(palette.glow);
      uniforms.strength.value = palette.cloudy ? 0.12 : 1;
      orb.position.set(-23.4, period === "sunset" ? -1.3 : -0.68, -26.8);
      orb.visible = !palette.cloudy;
      orb.material.color.setHex(night ? 0xb5d1ff : 0xfff6dc);
      uniforms.sun.value.copy(orb.position).normalize();
      cloud.color.setHex(night ? 0x526494 : palette.cloudy ? 0x9baab9 : palette.horizon).lerp(
        new THREE.Color(0xffffff), night || palette.cloudy ? 0 : 0.55,
      );
      cloud.opacity = palette.cloudy ? 0.93 : 0.76;
      ridges.forEach((mat, i) => mat.color.setHex(ridgeColors[i]).multiplyScalar(night ? 0.14 : 1));
    },
    update(time: number) {
      layers[0].rotation.y = time * 0.003;
      layers[1].rotation.y = time * 0.008;
    },
  };
}

export function makeGrassTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#bfe4b7";
  ctx.fillRect(0, 0, 256, 256);
  const rand = seededRandom(4201);
  for (let i = 0; i < 180; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 6 + rand() * 32;
    const brush = ctx.createRadialGradient(x, y, 0, x, y, r);
    brush.addColorStop(0, rand() > 0.5 ? "#fff5bca0" : "#46827988");
    brush.addColorStop(1, "#ffffff00");
    ctx.fillStyle = brush;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const clearings = [
  [-1.15, -0.88, 0.91], [0.32, -1.08, 0.74], [-1.72, 0.56, 0.69],
  [-0.52, 1.32, 0.47], [1.88, -0.58, 0.45], [1.22, 0.96, 0.84],
  [-0.08, 0.25, 0.56], [0.21, 0.92, 0.69], [-0.63, 0.48, 0.34],
];

export function bladeSites(seed: number) {
  const rand = seededRandom(seed);
  const sites = [];
  for (let i = 0; i < 8500; i++) {
    const x = (rand() - 0.5) * 6.6;
    const z = (rand() - 0.5) * 6.6;
    let margin = 3.3 - Math.hypot(x, z);
    if (margin <= 0) continue;
    for (const [cx, cz, r] of clearings) margin = Math.min(margin, Math.hypot(x - cx, z - cz) - r);
    if (z > -1.35 && z < 0.88) margin = Math.min(margin, Math.abs(x - 1.18 - (z + 0.22) * 0.266) - 0.35);
    if (Math.abs(z - 0.38) < 0.39 && Math.abs(x - 1.12) < 0.63) continue;
    if (margin < rand() * 0.32) continue;
    const tuft = Math.sin(x * 6) * Math.cos(z * 7) > 0.87;
    sites.push({ x, z, height: (0.078 + rand() * 0.102) * (tuft ? 1.7 : 1), angle: rand() * Math.PI });
  }
  return sites;
}

export function addGrass(root: THREE.Group, heightAt: (x: number, z: number) => number) {
  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.Float32BufferAttribute([
    -0.018, 0, 0, 0.018, 0, 0, -0.01, 0.56, 0, 0.012, 0.56, 0, 0.01, 1, 0,
  ], 3));
  geom.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
  const time = { value: 0 };
  const tint = { value: new THREE.Color() };
  const material = new THREE.ShaderMaterial({
    uniforms: { time, tint },
    side: THREE.DoubleSide,
    vertexShader: `
      uniform float time;
      varying vec3 grass;
      void main(){
        vec3 p = (instanceMatrix * vec4(position,1.)).xyz;
        float gust = .5 + .5*sin(2.4*p.x + 1.6*p.z - 1.7*time);
        float wave = sin(5.*p.x + 2.*p.z - 3.*time);
        p.x += position.y*position.y*(.035 + .035*gust + .028*wave*gust);
        grass = mix(vec3(.16,.34,.055),vec3(.79,.95,.26),position.y)
          * (.86 + .14*gust + .1*sin(8.*p.z));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
      }`,
    fragmentShader: `
      varying vec3 grass;
      uniform vec3 tint;
      void main(){
        gl_FragColor = vec4(grass*tint,1.);
        #include <colorspace_fragment>
      }`,
  });
  const sites = bladeSites(2077);
  const blades = new THREE.InstancedMesh(geom, material, sites.length);
  const blooms = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.029),
    new THREE.MeshStandardMaterial({ roughness: 0.86 }),
    Math.ceil(sites.length / 93),
  );
  const transform = new THREE.Matrix4();
  const size = new THREE.Vector3();
  sites.forEach(({ x, z, height, angle }, i) => {
    transform.makeRotationY(angle).scale(size.set(1, height, 1)).setPosition(x, heightAt(x, z) - 0.015, z);
    blades.setMatrixAt(i, transform);
    if (i % 93 === 0) {
      transform.makeScale(1, 0.72, 1).setPosition(x + 0.03, heightAt(x, z) + height * 0.8, z);
      blooms.setMatrixAt(i / 93, transform);
      blooms.setColorAt(i / 93, new THREE.Color(i % 2 ? 0xffe67a : 0xfffdea));
    }
  });
  root.add(blades, blooms);
  return { time, tint };
}
