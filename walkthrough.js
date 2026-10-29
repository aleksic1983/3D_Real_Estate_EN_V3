import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Digital Nest 3D Real Estate V8.8 — stanovi 301 i 202 sa istim upravljanjem.
// Move i kolizije iz stabilne V8.1 verzije su sačuvani.
// Samo kamera u prvom licu; originalna V7.1 stranica nije prepravljena.
const $ = id => document.getElementById(id);
const requestedApartment=new URLSearchParams(location.search).get('stan');
const unitId=requestedApartment==='202'?'202':'301';
const is202=unitId==='202';
const unitName=`Apartment ${unitId}`;
document.title=`Free-Roam 3D Tour · ${unitName} | Digital Nest`;
const backHref=`./stan.html?stan=${unitId}`;
document.querySelector('.walk-header .brand').href=backHref;
document.querySelector('.walk-header .brand').setAttribute('aria-label',`Back na detalje stana ${unitId}`);
document.querySelector('.walk-header .back').href=backHref;
$('walk-unit-tag').textContent=`APARTMENT ${unitId} · DEMO`;
$('walk-credit').hidden=!is202;

const canvasHost = $('walk-viewer');
const loading = $('walk-loading');
const loadTitle = $('walk-loading-title');
const progress = $('walk-progress');
const loadDetail = $('walk-loading-desc');
const startBtn = $('walk-start');
const pauseBtn = $('walk-pause');
const resetBtn = $('walk-reset');
const statusBadge = $('walk-status');
// Dodirni režim se aktivira na telefonima i tabletima, ne utiče na WASD/miš.
const touchDevice = matchMedia('(pointer: coarse)').matches ||
  (navigator.maxTouchPoints > 0 && matchMedia('(hover: none)').matches);
document.documentElement.classList.toggle('touch-mode',touchDevice);
const mobileControls = $('mobile-controls');
const joystickEl = $('mobile-joystick');
const joystickKnob = $('mobile-joystick-knob');
let touchActive = false;
let lookPointerId = null;
let lastLookX = 0;
let lastLookY = 0;
let joystickPointerId = null;
const joystickInput = {x:0,y:0};

if(touchDevice){
 $('walk-hint').querySelector('span').textContent='Left joystick = move · Drag = look around';
}
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x899098);
const camera = new THREE.PerspectiveCamera(76, 1, 0.035, 160);
camera.rotation.order = 'YXZ';
const renderer = new THREE.WebGLRenderer({antialias:!touchDevice, powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1, touchDevice?1.15:1.35));
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=is202?1.18:1.65;
canvasHost.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xfaf6ed,0x667489,2.6));
scene.add(new THREE.AmbientLight(0xffffff,1.0));
const primary = new THREE.DirectionalLight(0xffefdd,2.0);
primary.position.set(-3,8,4);scene.add(primary);
const secondary = new THREE.DirectionalLight(0xd7e5ff,1.15);
secondary.position.set(8,5,-3);scene.add(secondary);

const EYE_HEIGHT=1.60;
const BODY_RADIUS=0.22;
const SPEED=2.05;
const FAST_SPEED=3.05;
const START=is202?new THREE.Vector3(-5.8,EYE_HEIGHT,2.1):new THREE.Vector3(-5.65,EYE_HEIGHT,-0.10);
let yaw=-Math.PI/2;
let pitch=0;
let targetYaw=yaw;
let targetPitch=pitch;
// Brzina je u metrima u sekundi. Ubrzavanje/usporavanje zavise od vremena, ne od FPS-a.
const velocity=new THREE.Vector3();
const desiredVelocity=new THREE.Vector3();
const ACCELERATION=13.0;
const BRAKING=19.0;
const LOOK_SMOOTHING=24.0;
let isReady=false;
let walls=[];
let horizontalBounds=null;
let collision202=null;
let sceneInterior=null;
let blockedCount=0;
const heldKeys=new Set();
const raycaster=new THREE.Raycaster();
raycaster.near=0;
const rayOrigin=new THREE.Vector3();
const rayDirection=new THREE.Vector3();
const pointCandidate=new THREE.Vector3();
const compass=new THREE.Vector3();
const collisionDirs=Array.from({length:8}, (_,i)=>new THREE.Vector3(Math.cos(i*Math.PI/4),0,Math.sin(i*Math.PI/4)));

function setCameraPose(){
 camera.position.copy(START);
 yaw=-Math.PI/2;
 pitch=0;
 targetYaw=yaw;
 targetPitch=pitch;
 velocity.set(0,0,0);
 desiredVelocity.set(0,0,0);
 camera.rotation.set(pitch,yaw,0,'YXZ');
 blockedCount=0;
 $('walk-blocked').textContent='';
}
function fit(){
 const width=Math.max(1,canvasHost.clientWidth),height=Math.max(1,canvasHost.clientHeight);
 camera.aspect=width/height;
 camera.updateProjectionMatrix();
 renderer.setSize(width,height,false);
}
new ResizeObserver(fit).observe(canvasHost);fit();setCameraPose();

function ensureInsideApartment(pos){
 if(is202)return Boolean(collision202 && gridSafeAt(pos));
 if (!horizontalBounds) return true;
 return pos.x>=horizontalBounds.min.x+BODY_RADIUS &&
   pos.x<=horizontalBounds.max.x-BODY_RADIUS &&
   pos.z>=horizontalBounds.min.z+BODY_RADIUS &&
   pos.z<=horizontalBounds.max.z-BODY_RADIUS;
}
function gridSafeAt(pos){
 if(!collision202)return false;
 const col=Math.round((pos.x-collision202.x0)/collision202.step);
 const row=Math.round((pos.z-collision202.z0)/collision202.step);
 if(col<0||row<0||col>=collision202.cols||row>=collision202.rows)return false;
 const bit=row*collision202.cols+col;
 return (collision202.bytes[bit>>3] & (0x80>>(bit&7)))!==0;
}
function isFreeAt(pos){
 if (!ensureInsideApartment(pos))return false;
 if(is202)return true; // Kolizije sa zida/nameštajem iz pripremljene 2D mape modela.
 // Two horizontal slices simulate the standing body, not just a camera point.
 // Ray intersections are checked against structural meshes only, never a huge
 // bounding box, so doorways remain passable.
 for(const height of [0.48,1.46]){
   rayOrigin.set(pos.x,height,pos.z);
   for(const direction of collisionDirs){
     raycaster.set(rayOrigin,direction);
     raycaster.far=BODY_RADIUS;
     const hits=raycaster.intersectObjects(walls,false);
     if(hits.length && hits[0].distance < BODY_RADIUS-0.007)return false;
   }
 }
 return true;
}
function canTravel(current,goal){
 const delta=goal.clone().sub(current);
 const len=delta.length();
 if(len<0.00001)return true;
 const steps=Math.max(1,Math.ceil(len/0.075));
 for(let i=1;i<=steps;i++){
   pointCandidate.copy(current).addScaledVector(delta,i/steps);
   if(!isFreeAt(pointCandidate))return false;
 }
 return true;
}
function attemptMove(dx,dz){
 if(!dx&&!dz)return {x:0,z:0};
 const here=camera.position;
 const previousX=here.x,previousZ=here.z;
 const candidate=new THREE.Vector3(here.x+dx,EYE_HEIGHT,here.z+dz);
 if(canTravel(here,candidate)){
  here.copy(candidate);
  $('walk-blocked').textContent='';
  return {x:dx,z:dz};
 }
 // Zadrzavamo V8 klizanje uz zidove, bez prelaska kroz geometriju.
 let moved=false;
 if(dx){const xOnly=new THREE.Vector3(here.x+dx,EYE_HEIGHT,here.z);
   if(canTravel(here,xOnly)){here.copy(xOnly);moved=true;}}
 if(dz){const zOnly=new THREE.Vector3(here.x,EYE_HEIGHT,here.z+dz);
   if(canTravel(here,zOnly)){here.copy(zOnly);moved=true;}}
 if(!moved){blockedCount++;$('walk-blocked').textContent='Prepreka ispred vas';}
 else $('walk-blocked').textContent='';
 return {x:here.x-previousX,z:here.z-previousZ};
}
function move(dt){
 const forward=(heldKeys.has('KeyW')||heldKeys.has('ArrowUp')?1:0) - (heldKeys.has('KeyS')||heldKeys.has('ArrowDown')?1:0) - (touchActive?joystickInput.y:0);
 const strafe=(heldKeys.has('KeyD')?1:0)-(heldKeys.has('KeyA')?1:0) + (touchActive?joystickInput.x:0);
 const hasInput=Math.abs(forward)>0.04||Math.abs(strafe)>0.04;
 desiredVelocity.set(0,0,0);
 if(hasInput){
  const speed=(heldKeys.has('ShiftLeft')||heldKeys.has('ShiftRight'))?FAST_SPEED:SPEED;
  const length=Math.hypot(forward,strafe);
  const f=forward/Math.max(1,length)*speed,s=strafe/Math.max(1,length)*speed;
  // Pravac kretanja zavisi od yaw (ne od gledanja gore/dole).
  desiredVelocity.set(-Math.sin(yaw)*f+Math.cos(yaw)*s,0,-Math.cos(yaw)*f-Math.sin(yaw)*s);
 }
 // Mekan polazak i kocenje; faktor je nezavisan od ucestalosti frejmova.
 const rate=hasInput?ACCELERATION:BRAKING;
 velocity.lerp(desiredVelocity,1-Math.exp(-rate*dt));
 if(!hasInput && velocity.lengthSq()<0.0004){
  velocity.set(0,0,0);
  $('walk-blocked').textContent='';
  return;
 }
 const dx=velocity.x*dt,dz=velocity.z*dt;
 const moved=attemptMove(dx,dz);
 // Ako smo naisli na zid, ukloni brzinu u blokiranoj osi. Bocno klizanje ostaje.
 if(Math.abs(dx)>0.00001 && Math.abs(moved.x)<0.00001)velocity.x=0;
 if(Math.abs(dz)>0.00001 && Math.abs(moved.z)<0.00001)velocity.z=0;
}
function updateLook(dt){
 const blend=1-Math.exp(-LOOK_SMOOTHING*dt);
 yaw+=(targetYaw-yaw)*blend;
 pitch+=(targetPitch-pitch)*blend;
 camera.rotation.set(pitch,yaw,0,'YXZ');
}
function isLocked(){return document.pointerLockElement===renderer.domElement;}
function walking(){return touchDevice?touchActive:isLocked();}
function resetJoystick(){
 joystickPointerId=null;
 joystickInput.x=0;
 joystickInput.y=0;
 joystickKnob.style.transform='translate(-50%,-50%)';
 joystickEl.classList.remove('is-active');
}
function stopTouchMovement(){
 lookPointerId=null;
 resetJoystick();
 velocity.set(0,0,0);
 desiredVelocity.set(0,0,0);
}
function activateTouchWalk(){
 if(!isReady)return;
 touchActive=true;
 stopTouchMovement();
 loading.classList.add('loaded');
 mobileControls.hidden=false;
 $('walk-hint').hidden=true;
 statusBadge.textContent='Mobile 3D walkthrough active';
}
function requestWalk(){
 if(!isReady)return;
 if(touchDevice){activateTouchWalk();return;}
 renderer.domElement.requestPointerLock?.();
}
// Virtuelni džojstik: analogno W/A/S/D, sa istim zaglađivanjem i kolizijama.
function updateJoystick(event){
 const bounds=joystickEl.getBoundingClientRect();
 const centerX=bounds.left+bounds.width/2;
 const centerY=bounds.top+bounds.height/2;
 const maxRadius=bounds.width*0.34;
 const deltaX=event.clientX-centerX;
 const deltaY=event.clientY-centerY;
 const magnitude=Math.hypot(deltaX,deltaY);
 const factor=magnitude>maxRadius?maxRadius/magnitude:1;
 const dx=deltaX*factor;
 const dy=deltaY*factor;
 const x=dx/maxRadius, y=dy/maxRadius;
 const deadzone=.09;
 joystickInput.x=Math.abs(x)>deadzone?x:0;
 joystickInput.y=Math.abs(y)>deadzone?y:0;
 joystickKnob.style.transform=`translate(calc(-50% + ${dx.toFixed(1)}px),calc(-50% + ${dy.toFixed(1)}px))`;
}
joystickEl.addEventListener('pointerdown',event=>{
 if(!touchDevice||!touchActive||joystickPointerId!==null)return;
 event.preventDefault();
 joystickPointerId=event.pointerId;
 joystickEl.setPointerCapture(event.pointerId);
 joystickEl.classList.add('is-active');
 updateJoystick(event);
});
joystickEl.addEventListener('pointermove',event=>{
 if(event.pointerId!==joystickPointerId)return;
 event.preventDefault();
 updateJoystick(event);
});
function finishJoystick(event){
 if(event.pointerId!==joystickPointerId)return;
 resetJoystick();
}
joystickEl.addEventListener('pointerup',finishJoystick);
joystickEl.addEventListener('pointercancel',finishJoystick);
joystickEl.addEventListener('lostpointercapture',finishJoystick);
// Prevlačenje po 3D Viewu okreće pogled bez obaveznog pointer lock režima.
renderer.domElement.addEventListener('pointerdown',event=>{
 if(!touchDevice||!touchActive||event.pointerType==='mouse'||lookPointerId!==null)return;
 event.preventDefault();
 lookPointerId=event.pointerId;
 lastLookX=event.clientX;
 lastLookY=event.clientY;
 renderer.domElement.setPointerCapture(event.pointerId);
});
renderer.domElement.addEventListener('pointermove',event=>{
 if(event.pointerId!==lookPointerId||!touchActive)return;
 event.preventDefault();
 const dx=event.clientX-lastLookX;
 const dy=event.clientY-lastLookY;
 lastLookX=event.clientX;
 lastLookY=event.clientY;
 const sensitivity=.0031;
 targetYaw-=dx*sensitivity;
 targetPitch=THREE.MathUtils.clamp(targetPitch-dy*sensitivity,-Math.PI*.47,Math.PI*.47);
});
function finishTouchLook(event){
 if(event.pointerId!==lookPointerId)return;
 lookPointerId=null;
}
renderer.domElement.addEventListener('pointerup',finishTouchLook);
renderer.domElement.addEventListener('pointercancel',finishTouchLook);
renderer.domElement.addEventListener('lostpointercapture',finishTouchLook);

function syncLock(){
 if(touchDevice)return;
 const locked=isLocked();
 $('walk-crosshair').hidden=!locked;
 $('walk-hint').hidden=locked;
 pauseBtn.hidden=!locked;
 heldKeys.clear();
 velocity.set(0,0,0);
 desiredVelocity.set(0,0,0);
 if(locked){loading.classList.add('loaded');statusBadge.textContent='Free-roam walkthrough active';}
 else {
  // Odustani od preostalih glatkih pokreta pri izlasku iz setnje.
  targetYaw=yaw;
  targetPitch=pitch;
  statusBadge.textContent=isReady?'Ready to Explore':'Loading';
 }
}
document.addEventListener('pointerlockchange',syncLock);
document.addEventListener('pointerlockerror',()=>{
  loadDetail.textContent='Your browser did not allow mouse control. Click Start 3D Walkthrough again.';
});
canvasHost.addEventListener('click',event=>{
 if(isReady && !walking() && event.target===renderer.domElement)requestWalk();
});
startBtn.addEventListener('click',requestWalk);
pauseBtn.addEventListener('click',()=>document.exitPointerLock?.());
resetBtn.addEventListener('click',()=>{heldKeys.clear();resetJoystick();setCameraPose();});
document.addEventListener('mousemove',event=>{
 if(!isLocked())return;
 const sensitivity=.002;
 targetYaw-=event.movementX*sensitivity;
 targetPitch-=event.movementY*sensitivity;
 targetPitch=THREE.MathUtils.clamp(targetPitch,-Math.PI*0.47,Math.PI*0.47);
});
document.addEventListener('keydown',event=>{
 const keys=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight','KeyR'];
 if(keys.includes(event.code)&&isLocked())event.preventDefault();
 if(!isLocked())return;
 if(event.code==='KeyR'){setCameraPose();return;}
 heldKeys.add(event.code);
});
document.addEventListener('keyup',event=>heldKeys.delete(event.code));
window.addEventListener('blur',()=>{heldKeys.clear();stopTouchMovement();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){heldKeys.clear();stopTouchMovement();}});

const loader=new GLTFLoader();
const asset=is202?'./assets/appartement_202.glb':'./assets/modern_apartment_walk_optimized.glb';
loadTitle.textContent=`Preparing Interior for Apartment ${unitId}`;
loadDetail.textContent=is202?'Loading the two-bedroom 3D demonstration model.':'The larger 3D model may take a little longer to load the first time. Keep this tab open.';

async function setupCollision202(){
 const response=await fetch('./assets/collision_202.json');
 if(!response.ok)throw new Error('Collision map for apartment 202 is unavailable.');
 const data=await response.json();
 const binary=atob(data.bits);
 collision202={...data,bytes:Uint8Array.from(binary,c=>c.charCodeAt(0))};
 if(!gridSafeAt(START))throw new Error('The start position in apartment 202 is obstructed in the collision map.');
}
async function loadWalk(){
 try{
  if(is202)await setupCollision202();
  loader.load(asset,(gltf)=>{
   try{
    sceneInterior=gltf.scene;
    let meshCount=0;
    let shellMesh=null;
    const collisionPrefixes=['plane002sprayedwalltexture','plane002black001','plane002wood0035','plane0021500','plane002gold','plane004wood049','plane007wood049'];
    sceneInterior.traverse(object=>{
     if(!object.isMesh)return;
     meshCount++;
     for(const material of (Array.isArray(object.material)?object.material:[object.material])){
      if(material)material.side=THREE.DoubleSide;
     }
     if(is202)return;
     const normalized=String(object.userData?.name || object.name).replace(/[^a-z0-9]/gi,'').toLowerCase();
     if(collisionPrefixes.some(prefix=>normalized.startsWith(prefix)))walls.push(object);
     if(normalized.startsWith('plane002sprayedwalltexture'))shellMesh=object;
    });
    if(!is202 && walls.length<2)throw new Error('No architectural collision surfaces were found.');
    scene.add(sceneInterior);
    sceneInterior.updateMatrixWorld(true);
    if(!is202){
     const shell=shellMesh?new THREE.Box3().setFromObject(shellMesh):new THREE.Box3().setFromObject(sceneInterior);
     horizontalBounds=shell;
     if(!isFreeAt(START)){
      const possible=[[-5.7,0.25],[-5.25,0.1],[-5.4,0.65],[-4.8,0],[-4.6,0.4],[-3.8,-0.35],[-4.8,1.2]];
      let found=false;
      for(const [x,z] of possible){const pos=new THREE.Vector3(x,EYE_HEIGHT,z);
       if(isFreeAt(pos)){START.copy(pos);found=true;break;}}
      if(!found)throw new Error('A safe initial camera position could not be found.');
     }
    }
    setCameraPose();
    isReady=true;
    startBtn.disabled=false;
    $('walk-meshes').textContent=is202?`${meshCount} 3D surfaces · model-based collisions`:`${meshCount} 3D surfaces · ${walls.length} collision surfaces`;
    progress.style.width='100%';
    loadTitle.textContent='Model Ready';
    loadDetail.textContent=touchDevice?'Use the left joystick to move, and drag on the view to look around.':'Movement is limited by walls. Click to enter the apartment.';
    loading.classList.add('ready');
    statusBadge.textContent='Ready to Explore';
   }catch(error){failed(error);}
  },event=>{
   if(event.total>0){
    const percent=Math.min(96,event.loaded/event.total*100);
    progress.style.width=`${percent.toFixed(0)}%`;
    loadDetail.textContent=`Loading enterijera: ${percent.toFixed(0)}%`;
   }else loadDetail.textContent='Loading 3D interior…';
  },failed);
 }catch(error){failed(error);}
}
loadWalk();
function failed(error){
 console.error('Digital Nest walk load error:',error);
 loadTitle.textContent='3D model failed to load';
 loadDetail.textContent='Make sure the complete project folder is being served via a local web server, then try again.';
 statusBadge.textContent='Loading Error';
 startBtn.disabled=true;
 loading.classList.remove('loaded');
}
const clock=new THREE.Clock();
function animate(){
 requestAnimationFrame(animate);
 const dt=Math.min(clock.getDelta(),0.045);
 if(walking()){updateLook(dt);move(dt);}
 renderer.render(scene,camera);
}
animate();
