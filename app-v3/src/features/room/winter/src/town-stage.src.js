import * as T from 'three';
import {group,bin,load,dispose,outline,face} from './friends.js';
import {
  advanceClock,ambientOf,applyStage,cameraEye,CAM_POLAR_STEP,clampCamera,CLUMP_SEC,commandActor,commandGround,commandProp,
  createWorld,DRAG_INTENT_PX,dragIntent,FLAKE_FALL,FLAKE_FALL_VAR,FLICKER_AMP,FOOT_LIFE_SEC,FOOT_SLOTS,GLOW_PULSE,GUST_AMP,
  homeCamera,LIGHT_DRIFT_SEC,ORBIT_POLAR_PER_PX,ORBIT_YAW_PER_PX,
  poseOf,SMOKE_SEC,SPARKLE_HZ,stepInertia,stepWorld,TREE_SWAY_RAD,WHEEL_PX_PER_STEP,zoomCamera,yawCamera,DOUBLE_TAP_MS,
} from './life.js';

const SMOKE_COUNT = 5;
const SPARK_COUNT = 10;

const modelUrl = (path) => `${import.meta.env.BASE_URL}models/${path}`;
const palette = modelUrl('holiday/Textures/colormap.png');
const petPalette = modelUrl('cube-pets/Textures/colormap.png');
const penguin = modelUrl('cube-pets/animal-penguin.glb');
const treeA = modelUrl('holiday/tree-snow-a.glb');
const treeB = modelUrl('holiday/tree-snow-b.glb');
const bench = modelUrl('holiday/bench.glb');
const snowman = modelUrl('holiday/snowman-hat.glb');
const snow = modelUrl('holiday/snow-flat-large.glb');
const flake = modelUrl('holiday/snowflake-a.glb');
const lamp = modelUrl('holiday/lantern.glb');
const glass = modelUrl('furniture/lampSquareFloor.glb');
const roof = modelUrl('holiday/cabin-roof-snow.glb');
const wall = modelUrl('holiday/cabin-window-a.glb');
const door = modelUrl('holiday/cabin-door-rotate.glb');
const lintel = modelUrl('holiday/cabin-doorway-center.glb');
const gable = modelUrl('holiday/cabin-wall-roof-center.glb');

function winterMaterial(map,tint,lamp) {
  return new T.ShaderMaterial({
    uniforms:{atlas:{value:map},hasMap:{value:!!map},tint:{value:new T.Color(tint)},lamp:{value:lamp},light:{value:0}},
    vertexShader:`
      varying vec2 tex;
      varying float shade, haze;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        tex=uv;
        float n=dot(normalize(normalMatrix*normal),normalize(vec3(-.4,.8,.5)));
        shade=n>.55 ? 1. : n>.05 ? .79 : .56;
        haze=.86*smoothstep(17.5,26.,-p.z);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec2 tex;
      varying float shade, haze;
      uniform sampler2D atlas;
      uniform vec3 tint;
      uniform bool hasMap,lamp;
      uniform float light;
      void main(){
        vec3 c=hasMap ? texture2D(atlas,tex).rgb : vec3(1.);
        if(c.g>c.r*1.6 && c.g>c.b) c=mix(c,vec3(.05,.23,.26),.78);
        vec3 result=mix(c*tint*shade,vec3(.52,.63,.76),haze);
        if(lamp && c.r>.9 && c.b<.22) result=mix(vec3(.14,.22,.31),vec3(1.,.59,.115),light);
        if(!hasMap && light>0.) result=vec3(1.,.63,.13);
        gl_FragColor=vec4(result,1.);
        #include <colorspace_fragment>
      }`
  });
}

function viewport(canvas) {
  const context=canvas.getContext('webgl2',{alpha:true,antialias:true});
  if (!context) throw new Error('WebGL2');
  const renderer=new T.WebGLRenderer({canvas,context,alpha:true,antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  const scene=new T.Scene();
  const camera=new T.OrthographicCamera(-5,5,5,-5,.1,80);
  const key=new T.DirectionalLight(0xfff4e1,1.75);
  key.position.set(-4,8,5);
  const hemi=new T.HemisphereLight(0xeaf4ff,0xd7ecfe,1.58);
  scene.add(key,hemi);
  let active=true,span=5;
  function draw() {
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if (!active || !w || !h || document.hidden) return;
    if (canvas.width!==Math.floor(w*renderer.getPixelRatio()) || canvas.height!==Math.floor(h*renderer.getPixelRatio())) renderer.setSize(w,h,false);
    camera.top=Math.max(span*h/w,span*.7);
    camera.bottom=-camera.top;
    camera.right=camera.top*w/h;
    camera.left=-camera.right;
    camera.updateProjectionMatrix();
    renderer.render(scene,camera);
    canvas.dataset.calls=String(renderer.info.render.calls);
  }
  const observer=new ResizeObserver(draw);
  observer.observe(canvas);
  return {scene,camera,key,hemi,draw,setSpan(next){span=next;},dispose(){
    active=false;
    observer.disconnect();
    dispose(scene);
    renderer.dispose();
  }};
}

async function models() {
  T.Cache.enabled=true;
  const assets={treeA,treeB,snowman,snow,bench,flake,wall,door,lintel,roof,penguin,lamp,glass,gable};
  return Object.fromEntries(await Promise.all(Object.entries(assets).map(async ([id,bytes])=>{
    const model=await load(bytes,id==='penguin'?petPalette:palette);
    const bounds=new T.Box3().setFromObject(model);
    const center=bounds.getCenter(new T.Vector3());
    model.position.set(-center.x,-bounds.min.y,-center.z);
    model.userData.size=bounds.getSize(new T.Vector3());
    return [id,model];
  })));
}

export function mount(frame,initial,colors,holdMs,onFailure,onFollow) {
  const canvas=frame.querySelector('canvas');
  const view=viewport(canvas);
  canvas.addEventListener('webglcontextlost',onFailure);
  const {scene,camera,key,hemi,draw}=view;
  const ray=new T.Raycaster();
  const ndc=new T.Vector2();
  const tmp=new T.Vector3();
  const nodes={};
  const trees=[];
  const flakes=[];
  const glow=[];
  const sparkAt={x:new Float32Array(SPARK_COUNT),z:new Float32Array(SPARK_COUNT)};
  for (let i=0;i<SPARK_COUNT;i++) { sparkAt.x[i]=-3.2+(i*1.37)%6.4; sparkAt.z[i]=-1.4+(i*0.83)%4.2; }
  let smoke=null,spark=null,prints=null;
  const dummy=new T.Object3D();
  let gustBucket=99,warmBucket=99,pausedClass=false;
  const bubbles={};
  frame.querySelectorAll('.winter-bubble').forEach(el=>{bubbles[el.dataset.actor]=el;});
  let level=initial,dead=false,world=null,rig=homeCamera();
  let yawV=0,polarV=0,onScreen=true,lastFrame=0,lastTap=0;
  const clock={last:0,acc:0};
  const pointers=new Map();
  let orbit=null,pinch=null;
  const changes=[];
  const media=matchMedia('(prefers-reduced-motion: reduce)');
  function tell(on){onFollow?.(on);}
  function applyRig() {
    const eye=cameraEye(rig);
    camera.position.set(eye.x,eye.y,eye.z);
    camera.lookAt(eye.lookX,eye.lookY,eye.lookZ);
    view.setSpan(eye.span);
    frame.dataset.distance=String(clampCamera(rig).distance);
  }
  function project(x,y,z) {
    tmp.set(x,y,z).project(camera);
    return {x:(tmp.x*.5+.5)*canvas.clientWidth,y:(-tmp.y*.5+.5)*canvas.clientHeight};
  }
  function syncActors() {
    if (!world) return;
    for (const actor of world.actors) {
      const node=nodes[actor.id];
      if (!node) continue;
      node.holder.visible=actor.active;
      const el=bubbles[actor.id];
      if (!actor.active) { if (el) el.style.display='none'; continue; }
      const pose=poseOf(actor,world.reduced);
      const amb=ambientOf(actor,world.t,world.reduced);
      node.holder.position.set(actor.x,pose.y+amb.hop,actor.z);
      node.holder.rotation.set(amb.arm,actor.yaw+amb.look+amb.spin,amb.sway+amb.lean+amb.lid);
      node.holder.scale.set(node.base*amb.breath,node.base*pose.squash*amb.breath,node.base*amb.breath);
      if (node.setFace) {
        const mood=actor.role==='mascot'?(level?'happy':'idle'):(level?'happy':'sad');
        const faceName=amb.blink?'blink':mood;
        if (node.faceName!==faceName) { node.faceName=faceName; node.setFace(faceName); }
      }
      if (actor.id==='penguin') frame.dataset.pose=`${node.holder.scale.y.toFixed(4)},${node.holder.rotation.z.toFixed(4)},${node.holder.position.y.toFixed(4)}`;
      if (!el) continue;
      const show=Boolean(actor.bubble)&&actor.bubbleT>0;
      el.style.display=show?'block':'none';
      if (!show) continue;
      el.textContent=actor.bubble;
      const p=project(actor.x,pose.y+1.35,actor.z);
      el.style.transform=`translate(${p.x}px,${p.y}px) translate(-50%,-120%)`;
    }
    const moving=world.actors.filter(a=>a.active);
    frame.dataset.spots=moving.map(a=>`${a.id}:${a.x.toFixed(2)},${a.z.toFixed(2)}`).join('|');
    const hero=moving.find(a=>a.id==='penguin');
    if (hero) {
      const p=project(hero.x,1.1,hero.z);
      frame.dataset.penguin=`${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    }
    syncScene();
  }
  function syncScene() {
    if (!world) return;
    const reduced=world.reduced;
    for (let i=0;i<trees.length;i++) trees[i].rotation.z=reduced?0:Math.sin(world.t*0.7+i)*TREE_SWAY_RAD;
    const span=6.4;
    for (let i=0;i<flakes.length;i++) {
      const flake=flakes[i];
      if (flake.clump) {
        const u=(world.t%CLUMP_SEC)/CLUMP_SEC;
        if (!reduced && u>0.8) {
          const fall=(u-0.8)/0.2;
          flake.holder.visible=true;
          flake.holder.position.set(flake.x,flake.y*(1-fall)+0.04,flake.z);
          flake.holder.scale.setScalar(flake.s*2.2);
        } else {
          flake.holder.visible=!reduced;
          flake.holder.position.set(flake.x,flake.y,flake.z);
          flake.holder.scale.setScalar(flake.s);
        }
        continue;
      }
      if (reduced) {
        flake.holder.position.set(flake.x,flake.y,flake.z);
        flake.holder.scale.setScalar(flake.s);
        continue;
      }
      const speed=FLAKE_FALL+(i%5)*FLAKE_FALL_VAR;
      const y=((flake.y+3.2-world.t*speed)%span+span)%span-0.4;
      flake.holder.position.set(flake.x+world.gust*GUST_AMP*(0.45+(i%3)*0.28),y,flake.z);
      flake.holder.scale.setScalar(flake.s*(0.72+(i%4)*0.16));
    }
    for (let i=0;i<glow.length;i++) {
      const slot=glow[i];
      if (reduced || !slot.lit) slot.mat.uniforms.light.value=slot.lit;
      else if (slot.lamp) slot.mat.uniforms.light.value=slot.lit*(1-FLICKER_AMP+FLICKER_AMP*(0.5+0.5*Math.sin(world.t*13+i)));
      else if (world.stage>=3) slot.mat.uniforms.light.value=slot.lit*(1-GLOW_PULSE+GLOW_PULSE*(0.5+0.5*Math.sin(world.t*1.6+i)));
      else slot.mat.uniforms.light.value=slot.lit;
    }
    const drift=world.sky||0;
    key.color.setHSL(0.1+drift*0.05,0.42,0.78);
    hemi.color.setHSL(0.56+drift*0.06,0.38,0.9);
    if (smoke) {
      for (let i=0;i<SMOKE_COUNT;i++) {
        const u=((world.t/SMOKE_SEC)+i/SMOKE_COUNT)%1;
        dummy.position.set(2.46+world.gust*0.18*u,2.05+u*1.25,-1.85);
        dummy.scale.setScalar(!reduced && u<0.9 ? 0.28+u*0.85 : 0);
        dummy.rotation.set(0,0,0);
        dummy.updateMatrix();
        smoke.setMatrixAt(i,dummy.matrix);
      }
      smoke.instanceMatrix.needsUpdate=true;
    }
    if (spark) {
      for (let i=0;i<SPARK_COUNT;i++) {
        const tw=reduced?0:Math.max(0,Math.sin(world.t*SPARKLE_HZ*Math.PI*2+i));
        dummy.position.set(sparkAt.x[i],0.05,sparkAt.z[i]);
        dummy.scale.setScalar(tw*0.9);
        dummy.rotation.set(-Math.PI/2,0,0);
        dummy.updateMatrix();
        spark.setMatrixAt(i,dummy.matrix);
      }
      spark.instanceMatrix.needsUpdate=true;
    }
    if (prints) {
      for (let i=0;i<FOOT_SLOTS;i++) {
        const foot=world.feet[i];
        dummy.position.set(foot.x,0.03,foot.z);
        dummy.scale.setScalar(!reduced && foot.life>0 ? foot.life/FOOT_LIFE_SEC : 0);
        dummy.rotation.set(-Math.PI/2,0,0);
        dummy.updateMatrix();
        prints.setMatrixAt(i,dummy.matrix);
      }
      prints.instanceMatrix.needsUpdate=true;
    }
    const nextGust=reduced?0:Math.round(world.gust*8);
    if (nextGust!==gustBucket) { gustBucket=nextGust; frame.style.setProperty('--gust',String(nextGust/8)); }
    const nextWarm=Math.round(drift*12);
    if (nextWarm!==warmBucket) { warmBucket=nextWarm; frame.style.setProperty('--warm',String(nextWarm)); }
    frame.classList.toggle('is-dim',reduced);
  }
  function setStage(next,changed) {
    const rise=Boolean(changed)&&next>level;
    level=next;
    frame.dataset.level=String(next);
    if (!world) return;
    world.hitstop=holdMs/1000;
    applyStage(world,next,rise);
    changes.forEach(f=>f(level));
    syncActors();
    draw();
    if (!frame.dataset.ready) {
      frame.dataset.first=String(performance.now());
      frame.dataset.ready='1';
    }
  }
  function resetView() {
    rig=homeCamera();
    yawV=0; polarV=0;
    if (world?.followCam) { world.followCam=false; tell(false); }
  }
  function nudge(action) {
    yawV=0; polarV=0;
    if (action==='in') rig=zoomCamera(rig,1);
    else if (action==='out') rig=zoomCamera(rig,-1);
    else if (action==='left') rig=yawCamera(rig,-1);
    else if (action==='right') rig=yawCamera(rig,1);
    else if (action==='home') resetView();
    else if (action==='follow' && world) {
      world.followCam=!world.followCam;
      tell(world.followCam);
    }
    applyRig();
    return Boolean(world?.followCam);
  }
  function pick(clientX,clientY) {
    const rect=canvas.getBoundingClientRect();
    ndc.x=((clientX-rect.left)/rect.width)*2-1;
    ndc.y=-((clientY-rect.top)/rect.height)*2+1;
    ray.setFromCamera(ndc,camera);
    for (const hit of ray.intersectObjects(scene.children,true)) {
      let o=hit.object;
      while (o) {
        if (o.userData.pick) return {...o.userData.pick,x:hit.point.x,z:hit.point.z};
        o=o.parent;
      }
    }
    return null;
  }
  function panBy(dx,dy) {
    const eye=cameraEye(rig);
    const s=(eye.span*2)/Math.max(1,canvas.clientHeight);
    const az=rig.azimuth, rightX=Math.cos(az), rightZ=-Math.sin(az), fwdX=-Math.sin(az), fwdZ=-Math.cos(az);
    rig=clampCamera({...rig,panX:rig.panX-(rightX*dx+fwdX*dy)*s,panZ:rig.panZ-(rightZ*dx+fwdZ*dy)*s});
  }
  function onDown(e) {
    if (e.button) return;
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if (pointers.size>=2) {
      orbit=null;
      const pts=[...pointers.values()];
      pinch={dist:Math.hypot(pts[0].x-pts[1].x,pts[0].y-pts[1].y)||1,x:(pts[0].x+pts[1].x)/2,y:(pts[0].y+pts[1].y)/2,distance:rig.distance};
      return;
    }
    pinch=null;
    orbit={id:e.pointerId,lx:e.clientX,ly:e.clientY,lastX:e.clientX,lastY:e.clientY,lt:performance.now(),intent:'none'};
    yawV=0; polarV=0;
  }
  function onMove(e) {
    const p=pointers.get(e.pointerId);
    if (!p) return;
    p.x=e.clientX; p.y=e.clientY;
    if (pointers.size>=2 && pinch) {
      const pts=[...pointers.values()];
      const dist=Math.hypot(pts[0].x-pts[1].x,pts[0].y-pts[1].y)||1;
      const x=(pts[0].x+pts[1].x)/2, y=(pts[0].y+pts[1].y)/2;
      rig=clampCamera({...rig,distance:pinch.distance*(pinch.dist/dist)});
      panBy(x-pinch.x,y-pinch.y);
      pinch.x=x; pinch.y=y;
      if (world?.followCam) { world.followCam=false; tell(false); }
      return;
    }
    if (!orbit || orbit.id!==e.pointerId || orbit.intent==='scroll') return;
    if (orbit.intent==='none') {
      const adx=e.clientX-orbit.lx, ady=e.clientY-orbit.ly;
      if (e.pointerType==='touch') {
        const intent=dragIntent(adx,ady);
        if (intent==='none') return;
        orbit.intent=intent;
        if (intent!=='orbit') return;
      } else if (Math.hypot(adx,ady)<DRAG_INTENT_PX) return;
      else orbit.intent='orbit';
      orbit.lastX=e.clientX; orbit.lastY=e.clientY; orbit.lt=performance.now();
      canvas.setPointerCapture?.(e.pointerId);
      return;
    }
    const dx=e.clientX-orbit.lastX, dy=e.clientY-orbit.lastY;
    const nowMs=performance.now();
    const dt=Math.max(.016,(nowMs-orbit.lt)/1000);
    orbit.lastX=e.clientX; orbit.lastY=e.clientY; orbit.lt=nowMs;
    rig=clampCamera({...rig,azimuth:rig.azimuth-dx*ORBIT_YAW_PER_PX,polar:rig.polar+dy*ORBIT_POLAR_PER_PX});
    yawV=-dx*ORBIT_YAW_PER_PX/dt;
    polarV=dy*ORBIT_POLAR_PER_PX/dt;
  }
  function onUp(e) {
    const was=orbit && orbit.id===e.pointerId ? orbit : null;
    pointers.delete(e.pointerId);
    if (pointers.size<2) pinch=null;
    if (was) orbit=null;
    if (!was || was.intent==='orbit' || was.intent==='scroll') return;
    const nowMs=performance.now();
    if (nowMs-lastTap<DOUBLE_TAP_MS) { lastTap=0; resetView(); return; }
    lastTap=nowMs;
    if (!world) return;
    const hit=pick(e.clientX,e.clientY);
    if (!hit) return;
    if (hit.type==='actor') { commandActor(world,hit.id); tell(true); }
    else if (hit.type==='prop') commandProp(world,hit.kind);
    else commandGround(world,hit.x,hit.z);
  }
  function onWheel(e) {
    e.preventDefault();
    const notches=Math.max(-1,Math.min(1,-e.deltaY/WHEEL_PX_PER_STEP));
    if (!notches) return;
    rig=zoomCamera(rig,notches);
  }
  function onTouchMove(e) { if (e.touches.length>=2) e.preventDefault(); }
  function onKey(e) {
    if (e.target!==canvas) return;
    let used=true;
    if (e.key==='ArrowLeft') rig=yawCamera(rig,-1);
    else if (e.key==='ArrowRight') rig=yawCamera(rig,1);
    else if (e.key==='ArrowUp') rig=clampCamera({...rig,polar:rig.polar-CAM_POLAR_STEP});
    else if (e.key==='ArrowDown') rig=clampCamera({...rig,polar:rig.polar+CAM_POLAR_STEP});
    else if (e.key==='+' || e.key==='=') rig=zoomCamera(rig,1);
    else if (e.key==='-' || e.key==='_') rig=zoomCamera(rig,-1);
    else used=false;
    if (!used) return;
    e.preventDefault();
    yawV=0; polarV=0;
  }
  function onMedia() { if (media.matches) { yawV=0; polarV=0; } }
  const seen=new IntersectionObserver(entries=>{
    onScreen=entries.some(entry=>entry.isIntersecting);
    if (!onScreen) { clock.last=0; lastFrame=0; }
  });
  seen.observe(frame);
  function onHide() { if (document.hidden) { clock.last=0; lastFrame=0; } }
  canvas.addEventListener('pointerdown',onDown);
  canvas.addEventListener('pointermove',onMove);
  canvas.addEventListener('pointerup',onUp);
  canvas.addEventListener('pointercancel',onUp);
  canvas.addEventListener('wheel',onWheel,{passive:false});
  canvas.addEventListener('touchmove',onTouchMove,{passive:false});
  canvas.addEventListener('keydown',onKey);
  document.addEventListener('visibilitychange',onHide);
  media.addEventListener('change',onMedia);
  function tick(now) {
    if (dead) return;
    raf=requestAnimationFrame(tick);
    const hidden=document.hidden || !onScreen;
    if (hidden!==pausedClass) { pausedClass=hidden; frame.classList.toggle('is-paused',hidden); }
    const frameDt=lastFrame ? Math.min(.05,Math.max(0,(now-lastFrame)/1000)) : 0;
    lastFrame=hidden ? 0 : now;
    if (world) {
      world.reduced=media.matches;
      world.paused=hidden;
      if (!hidden) advanceClock(clock,now,dt=>stepWorld(world,dt));
      else clock.last=0;
      if (world.followCam) {
        const actor=world.actors.find(a=>a.id===world.selected && a.active);
        if (actor) rig=clampCamera({...rig,panX:actor.x,panZ:actor.z});
      }
    }
    const dragging=orbit && orbit.intent==='orbit';
    if (!hidden && !dragging && frameDt && (yawV || polarV)) {
      if (media.matches) { yawV=0; polarV=0; }
      else {
        rig=clampCamera({...rig,azimuth:rig.azimuth+yawV*frameDt,polar:rig.polar+polarV*frameDt});
        yawV=stepInertia(yawV,frameDt,false);
        polarV=stepInertia(polarV,frameDt,false);
      }
    }
    applyRig();
    if (!hidden) { draw(); syncActors(); }
  }
  let raf=requestAnimationFrame(tick);
  async function init() {
    const source=await models();
    if (dead) return;
    function place(id,x,z,height,{parent=scene,y=0,yaw=0,lit,at=0,tint=0xffffff,pick}={}) {
      const model=source[id].clone();
      const holder=group(parent,x,y,z,height/source[id].userData.size.y);
      holder.rotation.y=yaw;
      holder.add(model);
      if (pick) holder.userData.pick=pick;
      if (at) changes.push(stage=>holder.visible=stage>=at);
      const meshes=[];
      model.traverse(o=>{if(o.isMesh) meshes.push(o);});
      for(const mesh of meshes){
        const original=mesh.material;
        if (original.map) original.map.magFilter=T.NearestFilter;
        const m=winterMaterial(original.map,id==='glass'?0x465f76:tint,id==='lamp');
        mesh.material=m;
        if (id==='penguin') outline(mesh,1.028);
        if (id==='lamp' || (id==='glass' && original.name==='lamp')) {
          const slot={mat:m,lit:0,lamp:id==='lamp'};
          glow.push(slot);
          changes.push(stage=>{ slot.lit=stage>=lit?1:0; });
        }
      }
      if (id==='penguin') holder.userData.setFace=face(model,source[id].userData.size.y*0.78,source[id].userData.size.z*0.42,source[id].userData.size.y*0.18);
      return holder;
    }
    const ground=place('snow',0,0,.12,{y:-.12,tint:0xdcecf9,pick:{type:'ground'}});
    ground.scale.x=6;ground.scale.z=8;
    for(let i=0;i<7;i++) trees.push(place(i%2?'treeA':'treeB',i*1.8-5.4,-6+(i%3)*.48,2.15+(i%4)*.43,{tint:0xb3c2d9}));
    for(const [x,z,h] of [[-4.1,-1.45,5.68],[-2.35,-3,3.68],[.05,-2.4,5.16],[4.18,-1.04,5.61],[-5.05,4,3.96],[5.1,4,4.25]])
      trees.push(place('treeA',x,z,h,{tint:0xb9d9ed,pick:{type:'prop',kind:'tree'}}));
    const house=group(scene,2.46,0,-1.85,1.36);
    house.userData.pick={type:'prop',kind:'cottage'};
    for (const s of [-1,1]) {
      place('wall',s,.02,1,{parent:house});
      const cap=place('roof',s*.74,-.4,1.48,{parent:house,y:.78,yaw:s===1?0:Math.PI});
      cap.scale.x*=1.15;
      const window=place('glass',s,.29,.79,{parent:house,y:.02,lit:s===1?3:1});
      window.scale.x*=3.8;
    }
    const attic=place('gable',0,-.06,1.06,{parent:house,y:.98});
    attic.scale.x*=2.68;
    place('door',0,0,1,{parent:house});
    place('lintel',0,0,.2,{parent:house,y:.8});
    place('bench',-3.24,.18,1.18,{yaw:.18,pick:{type:'prop',kind:'bench'}});
    place('snowman',-1.39,2.23,3.56,{yaw:.16,pick:{type:'prop',kind:'snowman'}});
    for(const [i,x] of [-3.32,3.84,-2.76,2.79].entries())
      place('lamp',x,i<2?1.93:-.75,i<2?3.05:2.66,{lit:i+1,pick:{type:'prop',kind:'lamp'}});
    for(let i=0;i<13;i++) {
      const x=-4.38+(i*.731)%8.87, z=3.16+i%5*.67;
      const holder=place('flake',x,z,.104,{y:.018,yaw:i*1.6});
      flakes.push({holder,x,y:.018,z,s:holder.scale.x,clump:i>=10});
    }
    const pending=['pet','plastic','carton','paper','can'].map(id=>{
      const root=group(scene,0,0,0,.72);
      root.visible=false;
      root.userData.pick={type:'actor',id};
      const friend=bin(root,colors[id]);
      nodes[id]={holder:root,base:root.scale.x,setFace:friend.setFace,faceName:''};
      changes.push(stage=>friend.setFace(stage?'happy':'sad'));
      return friend.ready;
    });
    await Promise.all(pending);
    if (dead) return;
    const hero=place('penguin',0,0,2.26,{yaw:-.23,pick:{type:'actor',id:'penguin'}});
    hero.visible=false;
    nodes.penguin={holder:hero,base:hero.scale.x,setFace:hero.userData.setFace,faceName:''};
    const seed=mesh=>{
      dummy.scale.setScalar(0); dummy.position.set(0,-8,0); dummy.rotation.set(0,0,0); dummy.updateMatrix();
      for (let i=0;i<mesh.count;i++) mesh.setMatrixAt(i,dummy.matrix);
      mesh.instanceMatrix.needsUpdate=true; mesh.frustumCulled=false; scene.add(mesh);
    };
    const soft={transparent:true,depthWrite:false};
    smoke=new T.InstancedMesh(new T.SphereGeometry(0.12,5,4),new T.MeshBasicMaterial({...soft,color:0xf7f9fc,opacity:0.42}),SMOKE_COUNT);
    spark=new T.InstancedMesh(new T.PlaneGeometry(0.09,0.09),new T.MeshBasicMaterial({...soft,color:0xffffff,opacity:0.9}),SPARK_COUNT);
    prints=new T.InstancedMesh(new T.CircleGeometry(0.08,6),new T.MeshBasicMaterial({...soft,color:0xb7c9d8,opacity:0.5}),FOOT_SLOTS);
    seed(smoke); seed(spark); seed(prints);
    world=createWorld(level);
    setStage(level,false);
  }
  init().catch(()=>{ if (!dead) onFailure(); });
  return {setStage,nudge,dispose(){
    dead=true;
    cancelAnimationFrame(raf);
    canvas.removeEventListener('webglcontextlost',onFailure);
    canvas.removeEventListener('pointerdown',onDown);
    canvas.removeEventListener('pointermove',onMove);
    canvas.removeEventListener('pointerup',onUp);
    canvas.removeEventListener('pointercancel',onUp);
    canvas.removeEventListener('wheel',onWheel);
    canvas.removeEventListener('touchmove',onTouchMove);
    canvas.removeEventListener('keydown',onKey);
    document.removeEventListener('visibilitychange',onHide);
    media.removeEventListener('change',onMedia);
    seen.disconnect();
    view.dispose();
  }};
}
