import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const trashcan = `${import.meta.env.BASE_URL}models/furniture/trashcan.glb`;

const SQUASH_Y=.8, STRETCH_Y=1.12, BOUNCE_MS=300;
const ink=0x394157;
const ramp=new T.DataTexture(new Uint8Array([48,159,255]),3,1,T.RedFormat);
ramp.needsUpdate=true;

export function toon(color) {
  return new T.MeshToonMaterial({color,gradientMap:ramp});
}

export function outline(mesh,scale=1.06) {
  const edge=new T.Mesh(mesh.geometry,new T.MeshBasicMaterial({color:ink,side:T.BackSide}));
  edge.scale.setScalar(scale);
  edge.raycast=()=>{};
  mesh.add(edge);
  return mesh;
}

export function group(parent,x=0,y=0,z=0,size=1) {
  const g=new T.Group();
  g.position.set(x,y,z);
  g.scale.setScalar(size);
  parent.add(g);
  return g;
}

export function part(parent,geo,color,x,y,z) {
  const m=new T.Mesh(geo,color.isMaterial ? color : toon(color));
  m.position.set(x,y,z);
  parent.add(m);
  return m;
}

export async function load(url,palette) {
  const manager=new T.LoadingManager();
  if (palette) manager.setURLModifier(path=>path.endsWith('Textures/colormap.png') ? palette : path);
  const gltf=await new GLTFLoader(manager).loadAsync(url);
  return gltf.scene;
}

export function dispose(root) {
  const resources=new Set();
  root.traverse(o=>{
    if (o.geometry) resources.add(o.geometry);
    if (o.material) {
      resources.add(o.material);
      if (o.material.map) resources.add(o.material.map);
    }
  });
  resources.forEach(r=>r.dispose());
  root.removeFromParent();
}

function faceAtlas() {
  const canvas=document.createElement('canvas');
  canvas.width=64; canvas.height=16;
  const g=canvas.getContext('2d');
  for (let i=0;i<4;i++) {
    const bend=i===1?1:i===2?-1:0;
    const blink=i===3;
    g.fillStyle='#2b2b3a';
    if (blink) {
      g.fillRect(3,8,4,1);
      g.fillRect(10,8,4,1);
    } else {
      for (const x of [4,11]) {
        g.fillRect(x,7,1,bend ? 1 : 2);
        if (bend) for (const dx of [-1,1]) g.fillRect(x+dx,7+bend,1,1);
      }
    }
    g.fillRect(7,bend<0 ? 10 : 11,2,1);
    if (bend && !blink) for (const x of [6,9]) g.fillRect(x,bend<0 ? 11 : 10,1,1);
    g.fillStyle='#f58479';
    if (!blink) for (const x of [2,12]) g.fillRect(x,10,2,1);
    g.translate(16,0);
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.magFilter=map.minFilter=T.NearestFilter;
  map.generateMipmaps=false;
  map.repeat.x=1/4;
  return map;
}

export function face(g,y,z,width) {
  const map=faceAtlas();
  const plane=part(g,new T.PlaneGeometry(width,width),
    new T.MeshBasicMaterial({map,alphaTest:.5}),0,y,z);
  plane.rotation.x=-.1;
  return state=>{map.offset.x=({idle:0,happy:1,sad:2,blink:3})[state]/4;};
}

let template;
export function bin(parent,color) {
  template ??= load(trashcan);
  const g=group(parent);
  const setFace=face(g,.74,.58,1);
  const ready=template.then(source=>{
    if (!g.parent) return;
    const model=source.clone();
    const bounds=new T.Box3().setFromObject(model);
    const size=bounds.getSize(new T.Vector3());
    model.scale.set(1.1/size.x,1.36/size.y,1.04/size.z);
    model.position.copy(bounds.getCenter(new T.Vector3())).multiply(model.scale).negate();
    model.position.y=-bounds.min.y*model.scale.y;
    const meshes=[];
    model.traverse(o=>{if(o.isMesh)meshes.push(o);});
    for (const mesh of meshes) {
      mesh.geometry=mesh.geometry.clone();
      mesh.material=toon(new T.Color(color).multiplyScalar(mesh.material.name==='metalDark'?.58:1));
      outline(mesh,1.045);
    }
    g.add(model);
  });
  return {g,setFace,ready};
}

export function bounce(actor,holdMs,draw) {
  const size=actor.scale.x;
  const start=performance.now();
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let raf;
  function step(now) {
    const u=reduced.matches ? 1 : T.MathUtils.clamp((now-start-holdMs)/BOUNCE_MS,0,1);
    const y=u<.5 ? T.MathUtils.lerp(SQUASH_Y,STRETCH_Y,u*2) : T.MathUtils.lerp(STRETCH_Y,1,u*2-1);
    actor.scale.set(size/Math.sqrt(y),size*y,size);
    draw();
    if (u<1) raf=requestAnimationFrame(step);
  }
  step(start);
  return ()=>{cancelAnimationFrame(raf);actor.scale.setScalar(size);};
}
