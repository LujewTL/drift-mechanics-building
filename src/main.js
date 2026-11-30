import * as THREE from 'three';
import {carDriveStep,carAfterHit} from './physics.js';
import {LAYOUTS,yawOf} from './layouts.js';
import {moveCar,CAR_CIRCLES} from './world.js';
import {buildScenery,makeCones,envScene} from './scenery.js';
import {makeCar,AXLE_REAR,TRACK} from './car.js';
import {Smoke,Skids,Sparks} from './fx.js';
import {CarAudio} from './audio.js';
import {DriftScore,levelInfo} from './score.js';
import {buildTuner,loadDrift} from './tuner.js';

const Q=new URLSearchParams(location.search),DEBUG=Q.has('debug');
const $=id=>document.getElementById(id);
// Downshift key: Option on a Mac (owner 2026-11-30), Ctrl elsewhere; Q works everywhere.
const IS_MAC=/Mac|iPhone|iPad/.test(navigator.platform||navigator.userAgent),DOWN_KEY=IS_MAC?'AltLeft':'ControlLeft';
document.querySelectorAll('.downkey').forEach(k=>k.textContent=IS_MAC?'OPTION':'CTRL');
const STORE='slip-angle-v1';
const save=(()=>{let s={};try{s=JSON.parse(localStorage.getItem(STORE)||'{}');}catch{}return Object.assign({total:0,best:{},laps:{},color:'#2f45d8',map:'circuit',cam:0,mph:false,muted:false},s);})();
const persist=()=>{try{localStorage.setItem(STORE,JSON.stringify(save));}catch{}};

// ---------------------------------------------------------------- renderer, scene, lights
const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));renderer.setSize(innerWidth,innerHeight);
renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
$('game').appendChild(renderer.domElement);
const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(58,innerWidth/innerHeight,.1,5000);
const pmrem=new THREE.PMREMGenerator(renderer);
const hemi=new THREE.HemisphereLight(0xcfe4ff,0x5a6b3a,.7);scene.add(hemi);
const sun=new THREE.DirectionalLight(0xfff2dc,2.7);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
Object.assign(sun.shadow.camera,{left:-45,right:45,top:45,bottom:-45,near:1,far:400});sun.shadow.bias=-.0003;sun.shadow.normalBias=.04;scene.add(sun,sun.target);
addEventListener('resize',()=>{renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();});

const car=makeCar(save.color);scene.add(car.root);
const smoke=new Smoke(scene),skids=new Skids(scene),sparks=new Sparks(scene);
const audio=new CarAudio();audio.muted=save.muted;

// ---------------------------------------------------------------- game state
const S={car:{x:0,z:0,yaw:0,vx:0,vz:0,yawRate:0,steerAngle:0},crashSlow:0};
let map=null,scenery=null,cones=null,phys={kmh:0,rpm:900,gear:'N',throttle:0,brake:0,slipDeg:0,fwd:0,side:0};
const prev={x:0,z:0,yaw:0};
const score=new DriftScore(onScoreEvent);
const lap={running:false,start:0,half:false,last:null,lastI:0,time:0};
let simTime=0,paused=true,started=false;

function loadMap(id){
 if(scenery){scene.remove(scenery.group);scenery.group.traverse(o=>{o.geometry?.dispose();});}
 if(cones){scene.remove(cones.group);cones=null;}
 const t0=performance.now();map=LAYOUTS[id]();save.map=id;persist();const t1=performance.now();
 scenery=buildScenery(map,renderer);if(DEBUG)console.log(`map ${id}: layout ${Math.round(t1-t0)} ms, scenery ${Math.round(performance.now()-t1)} ms`);scene.add(scenery.group);
 scene.fog=new THREE.Fog(scenery.fog[0],scenery.fog[1],scenery.fog[2]);
 if(scene.environment)scene.environment.dispose();scene.environment=pmrem.fromScene(envScene(map.kind),.02).texture;scene.environmentIntensity=.85;
 if(map.cones){cones=makeCones(map.cones);scene.add(cones.group);}
 $('map-name').textContent=map.name;$('lap-box').hidden=map.kind!=='circuit';
 placeCar(map.spawn.x,map.spawn.z,map.spawn.yaw);smoke.clear();skids.clear();
 Object.assign(lap,{running:false,half:false,last:null,lastI:0});updateBestUI();
}
function placeCar(x,z,yaw){
 Object.assign(S.car,{x,z,yaw,vx:0,vz:0,yawRate:0,steerAngle:0});S.drive=undefined;S.crashSlow=0;
 Object.assign(prev,{x,z,yaw});score.reset();camState.init=false;
}
function resetCar(){
 const r=map.resetAt(S.car.x,S.car.z);let yaw=r.yaw??S.car.yaw;
 if(map.kind==='circuit'){const f=map.center[map.world.pathNearest(S.car.x,S.car.z).i];const fy=yawOf(f.fx,f.fz);if(Math.cos(fy-S.car.yaw)<0)yaw=fy+Math.PI;}
 placeCar(r.x,r.z,yaw);if(cones)cones.reset();lap.running=false;
}

// ---------------------------------------------------------------- input
const keys=new Set();let shiftQueue=0;
const BIND={up:['ArrowUp','KeyW'],down:['ArrowDown','KeyS'],left:['ArrowLeft','KeyA'],right:['ArrowRight','KeyD'],handbrake:['Space']};
addEventListener('keydown',e=>{
 if(e.target.tagName==='INPUT')return;
 if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space',DOWN_KEY].includes(e.code))e.preventDefault();
 if(e.repeat){return;}
 keys.add(e.code);tapped.add(e.code);
 if(!started){if(e.code==='Enter')startDriving();return;}
 if(e.code==='Escape'){togglePause();return;}
 if(paused)return;
 if(e.code==='ShiftLeft'||e.code==='KeyE')shiftQueue=1;
 if(e.code===DOWN_KEY||e.code==='KeyQ')shiftQueue=-1;
 if(e.code==='KeyC'){save.cam=(save.cam+1)%CAMS.length;persist();toast(CAMS[save.cam].name);}
 if(e.code==='KeyR')resetCar();
 if(e.code==='KeyM'){save.muted=!save.muted;audio.setMuted(save.muted);persist();toast(save.muted?'SOUND OFF':'SOUND ON');}
 if(e.code==='KeyU'){save.mph=!save.mph;persist();}
 if(e.code==='KeyH')$('help').classList.toggle('show');
 if(e.code==='KeyT')$('tuner').classList.toggle('show');
});
addEventListener('keyup',e=>keys.delete(e.code));
addEventListener('blur',()=>keys.clear());
// A key pressed since the last physics tick counts for that tick even if it is already released (quick taps).
const tapped=new Set();
const held=a=>BIND[a].some(k=>keys.has(k)||tapped.has(k));
let autopilot=null; // debug/demo: function(tick) -> input
function readInput(){
 if(autopilot)return autopilot(simTick);
 const i={up:held('up'),down:held('down'),left:held('left'),right:held('right'),handbrake:held('handbrake'),shift:shiftQueue};shiftQueue=0;tapped.clear();return i;
}

// ---------------------------------------------------------------- simulation tick (1/60 s)
const DT=1/60;let simTick=0;
function tick(){
 const input=readInput();
 prev.x=S.car.x;prev.z=S.car.z;prev.yaw=S.car.yaw;
 phys=carDriveStep(S,input,map.world,DT);
 const hit=moveCar(S,map.world,DT);
 if(hit){carAfterHit(S);onHit(hit);}else if(S.drive){S.drive.pvx=S.car.vx;S.drive.pvz=S.car.vz;}
 if(cones){const n=cones.update(DT,S.car,CAR_CIRCLES);if(n&&S.drive){S.drive.pvx=S.car.vx;S.drive.pvz=S.car.vz;}}
 if(phys.shifted===1||phys.shifted===-1)audio.pop();
 const offroad=map.world.offroadAt(S.car.x,S.car.z);
 score.tick(DT,phys.slipDeg,phys.kmh,phys.fwd>0,offroad);
 effects(input);
 if(map.kind==='circuit')lapTick();
 simTick++;simTime+=DT;
}
let lastHitT=-1;
function onHit(h){
 if(h.speed>1.2)sparks.burst(h.x,h.z,h.nx,h.nz,Math.min(40,Math.round(h.speed*3)));
 if(h.speed>3){S.crashSlow=.25;if(simTime-lastHitT>.25)audio.crash(h.speed);lastHitT=simTime;}
 if(h.speed>4.5&&score.chain>0)score.crash();
}
// Tyre smoke and skid marks from the rear tyres' slip (sideways slip angle and wheelspin / lock-up).
function effects(input){
 const st=S.drive;if(!st)return;
 const slipDeg=Math.abs(st.slipR)*57.3,kap=Math.abs(st.slipLong),kmh=phys.kmh;
 let amt=Math.max(0,(slipDeg-7)/16)+Math.max(0,(kap-.12)*2.4);
 if(kmh<4&&Math.abs(st.w)<1)amt=0;
 amt=Math.min(1.6,amt);
 const surfaceMul=map.world.offroadAt(S.car.x,S.car.z)?.5:1;
 const fx=Math.sin(S.car.yaw),fz=-Math.cos(S.car.yaw),rx=Math.cos(S.car.yaw),rz=Math.sin(S.car.yaw);
 for(const side of [-1,1]){
  const wx=S.car.x-fx*AXLE_REAR+rx*side*TRACK/2,wz=S.car.z-fz*AXLE_REAR+rz*side*TRACK/2;
  skids.mark(side,wx,wz,Math.min(1,amt*1.1)*surfaceMul);
  const n=amt*1.6;for(let k=0;k<Math.floor(n)+(Math.random()<n%1?1:0);k++)smoke.emit(wx,.28,wz,S.car.vx,S.car.vz,amt);
 }
 squeal=Math.min(1,amt*.9);
}
let squeal=0;
function lapTick(){
 const n=map.center.length,i=map.world.pathNearest(S.car.x,S.car.z).i,last=lap.lastI;lap.lastI=i;
 if(Math.abs(i-n/2)<60)lap.half=true;
 if(last>n-40&&i<40){
  if(lap.running&&lap.half){const t=simTime-lap.start;lap.last=t;const best=save.laps[map.id];if(!best||t<best){save.laps[map.id]=t;persist();toast('NEW BEST LAP '+fmtTime(t));}else toast('LAP '+fmtTime(t));audio.ding();}
  lap.running=true;lap.start=simTime;lap.half=false;
 }else if(last<40&&i>n-40)lap.running=false; // drove backwards over the line
}

// ---------------------------------------------------------------- camera
const CAMS=[{name:'CHASE CAMERA',dist:5.1,height:2.35,look:.75,ahead:1.2,swing:.8,lag:.25,fov:56},{name:'FAR CHASE',dist:8,height:3.2,look:1.0,ahead:2.5,swing:.75,lag:.3,fov:56},
 {name:'HOOD CAMERA',hood:true,fov:66},{name:'BUMPER CAMERA',bumper:true,fov:70}];
const camState={init:false,yaw:0,pos:new THREE.Vector3()};
const angDiff=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
let orbit=0;
function updateCamera(dt,x,z,yaw){
 if(!started){orbit+=dt*.12;const a=yaw+2.4+orbit;camera.fov=50;camera.updateProjectionMatrix();const px=x+Math.sin(a)*8.6,pz=z-Math.cos(a)*8.6,dx=(x-px)/8.6,dz=(z-pz)/8.6;camera.position.set(px,1.7,pz);camera.lookAt(x+dz*3.4,.6,z-dx*3.4);camState.init=false;return;}
 const c=CAMS[save.cam],sp=Math.hypot(S.car.vx,S.car.vz),fx=Math.sin(yaw),fz=-Math.cos(yaw);
 const kmh=sp*3.6;camera.fov=c.fov+Math.min(15,kmh/14); // speed widens the view (sense of speed)camera.updateProjectionMatrix();
 if(c.hood||c.bumper){
  const off=c.hood?[.05,1.38,.15]:[0,.55,-2.3];camera.position.set(x+fx*-off[2]+Math.cos(yaw)*off[0],off[1]+car.body.rotation.x*-1,z+fz*-off[2]+Math.sin(yaw)*off[0]);
  camera.lookAt(x+fx*30,off[1]-.4,z+fz*30);camState.init=false;return;
 }
 // Follow mostly the direction of travel, so a drift shows the car sideways (like the reference footage).
 const vyaw=Math.atan2(S.car.vx,-S.car.vz),forward=S.car.vx*fx+S.car.vz*fz;
 let target=yaw;if(sp>2.5&&forward>-.5){const w=c.swing*Math.min(1,(sp-2.5)/4);target=yaw+angDiff(vyaw,yaw)*w;}
 if(!camState.init){camState.yaw=target;camState.init=true;}
 camState.yaw+=angDiff(target,camState.yaw)*(1-Math.exp(-dt/c.lag));
 const cfx=Math.sin(camState.yaw),cfz=-Math.cos(camState.yaw);
 camera.position.set(x-cfx*c.dist,c.height,z-cfz*c.dist);
 camera.lookAt(x+cfx*c.ahead,c.look,z+cfz*c.ahead);
}

// ---------------------------------------------------------------- HUD
const gauge=$('gauge').getContext('2d');
function drawGauge(){
 const g=gauge,W=g.canvas.width,H=g.canvas.height,cx=W/2,cy=H/2,R=W*.42;g.clearRect(0,0,W,H);
 const a0=Math.PI*.75,a1=Math.PI*2.25,maxR=8000,ang=r=>a0+(a1-a0)*Math.min(1,r/maxR);
 g.lineCap='butt';g.lineWidth=W*.055;g.strokeStyle='rgba(255,255,255,.14)';g.beginPath();g.arc(cx,cy,R,a0,a1);g.stroke();
 g.strokeStyle='rgba(230,40,40,.55)';g.beginPath();g.arc(cx,cy,R,ang(7000),a1);g.stroke();
 const rpm=phys.rpm||900,lim=rpm>7300;g.strokeStyle=lim?'#ff3b30':'#ffb020';g.beginPath();g.arc(cx,cy,R,a0,ang(rpm));g.stroke();
 g.fillStyle='rgba(255,255,255,.75)';g.font=`600 ${W*.065}px Bahnschrift,"Arial Narrow",sans-serif`;g.textAlign='center';g.textBaseline='middle';
 for(let k=0;k<=8;k++){const a=ang(k*1000),r2=R-W*.085;g.fillText(k,cx+Math.cos(a)*r2,cy+Math.sin(a)*r2);}
 g.fillStyle=lim&&simTick%8<4?'#ff3b30':'#fff';g.font=`700 ${W*.2}px Bahnschrift,"Arial Narrow",sans-serif`;g.fillText(phys.gear,cx,cy-W*.07);
 const v=save.mph?phys.kmh/1.609:phys.kmh;g.fillStyle='#fff';g.font=`700 ${W*.15}px Bahnschrift,"Arial Narrow",sans-serif`;g.fillText(Math.round(v),cx,cy+W*.13);
 g.fillStyle='rgba(255,255,255,.6)';g.font=`600 ${W*.055}px Bahnschrift,"Arial Narrow",sans-serif`;g.fillText(save.mph?'MPH':'KM/H',cx,cy+W*.25);
}
const fmt=n=>Math.round(n).toLocaleString('en-US');
const fmtTime=t=>{const m=Math.floor(t/60),s=t-m*60;return m+':'+(s<10?'0':'')+s.toFixed(3);};
let shownChain=0;
function updateHUD(dt){
 drawGauge();
 const chainOn=score.chain>0;$('chain').classList.toggle('on',chainOn);
 if(chainOn){shownChain+=(score.chain-shownChain)*(1-Math.exp(-dt*12));$('chain-pts').textContent=fmt(shownChain);$('mult').textContent='×'+score.mult.toFixed(2).replace(/0$/,'');
  const bank=score.active?1:Math.max(0,1-score.idle/1.6);$('bank-bar').style.transform=`scaleX(${bank})`;$('angle').textContent=Math.round(Math.abs(phys.slipDeg))+'°';}
 else shownChain=0;
 const L=levelInfo(save.total);$('lvl').textContent='LVL '+L.lvl;$('lvl-bar').style.transform=`scaleX(${L.into/L.need})`;$('lvl-txt').textContent=`${fmtK(L.into)} / ${fmtK(L.need)} PTS`;
 $('total').textContent=fmt(save.total);
 if(map.kind==='circuit'){$('lap-cur').textContent=lap.running?fmtTime(simTime-lap.start):'-:--.---';$('lap-last').textContent=lap.last?fmtTime(lap.last):'-:--.---';$('lap-best').textContent=save.laps[map.id]?fmtTime(save.laps[map.id]):'-:--.---';}
}
const fmtK=n=>n>=1000?(n/1000).toFixed(n>=10000?0:1).replace(/\.0$/,'')+'k':String(Math.round(n));
function updateBestUI(){$('best-chain').textContent=fmt(save.best[map.id]||0);}
function popup(text,cls,sub){const d=document.createElement('div');d.className='pop '+(cls||'');d.innerHTML=text+(sub?`<small>${sub}</small>`:'');$('pops').prepend(d);setTimeout(()=>d.remove(),cls==='bank'||cls==='lost'?2600:1700);while($('pops').children.length>5)$('pops').lastChild.remove();}
function toast(t){const d=$('toast');d.textContent=t;d.classList.remove('show');void d.offsetWidth;d.classList.add('show');}
function onScoreEvent(e){
 if(e.type==='bonus')popup(`${e.text} <b>+${fmt(e.pts)}</b>`);
 else if(e.type==='note')popup(e.text,'warn');
 else if(e.type==='lost')popup(`CHAIN LOST <b>−${fmt(e.pts)}</b>`,'lost','hit the wall');
 else if(e.type==='bank'){
  save.total+=e.pts;const best=save.best[map.id]||0;const isBest=e.pts>best;if(isBest)save.best[map.id]=e.pts;persist();updateBestUI();
  const before=levelInfo(save.total-e.pts).lvl,after=levelInfo(save.total).lvl;
  popup(`+${fmt(e.pts)}`,'bank',isBest?'NEW BEST CHAIN':`×${e.mult.toFixed(2).replace(/0$/,'')} · ${e.time.toFixed(1)} s`);
  if(after>before){toast('LEVEL '+after+'!');audio.ding();}
 }
}

// ---------------------------------------------------------------- menus
const PAINTS=['#2f45d8','#d81e1e','#f2f2f2','#141414','#ffb020','#16a34a','#7c3aed','#0ea5b7','#ff5fa2','#8a8f98'];
function buildMenu(){
 const maps=$('maps');maps.innerHTML='';
 for(const [id,label,desc] of [['circuit','Ridgeback Raceway','2.7 km hill circuit · hairpins, esses, sweepers'],['city','Harbor District','City grid, parking lots and a fast expressway loop'],['skidpad','Proving Ground','Open skidpad · donut circles and cones']]){
  const b=document.createElement('button');b.className='map-card'+(save.map===id?' sel':'');b.innerHTML=`<span class="thumb t-${id}"></span><b>${label}</b><small>${desc}</small>`;
  b.onclick=()=>{if(save.map!==id||map?.id!==id){save.map=id;loadMap(id);}buildMenu();};maps.appendChild(b);}
 const pw=$('paints');pw.innerHTML='';
 for(const c of PAINTS){const b=document.createElement('button');b.className='swatch'+(save.color===c?' sel':'');b.style.background=c;b.title=c;b.onclick=()=>{save.color=c;car.setColor(c);persist();buildMenu();};pw.appendChild(b);}
 $('menu-best').textContent=`Career points ${fmt(save.total)} · Level ${levelInfo(save.total).lvl}`;
}
function startDriving(){
 audio.start();
 if(!map||map.id!==save.map)loadMap(save.map);
 started=true;paused=false;$('menu').classList.remove('show');$('hud').classList.add('show');
 if(!sessionStorage.getItem('slip-help-seen')){$('help').classList.add('show');setTimeout(()=>$('help').classList.remove('show'),9000);sessionStorage.setItem('slip-help-seen','1');}
 last=performance.now();
}
function togglePause(){
 if(!paused)$('tuner').classList.remove('show');
 if(!started)return;paused=!paused;$('menu').classList.toggle('show',paused);$('drive-btn').textContent=paused?'RESUME':'DRIVE';buildMenu();keys.clear();
}
$('drive-btn').onclick=startDriving;
$('reset-btn').onclick=()=>{resetCar();togglePause();};
$('sound-btn').onclick=()=>{save.muted=!save.muted;audio.setMuted(save.muted);persist();$('sound-btn').textContent=save.muted?'SOUND: OFF':'SOUND: ON';};
$('sound-btn').textContent=save.muted?'SOUND: OFF':'SOUND: ON';

// ---------------------------------------------------------------- main loop
let last=performance.now(),acc=0,hold=false;
function frame(now){
 requestAnimationFrame(frame);
 let dt=Math.min(.1,(now-last)/1000);last=now;
 if(!paused&&started&&!hold){acc+=dt;let n=0;while(acc>=DT&&n<8){tick();acc-=DT;n++;}if(n===8)acc=0;}
 const a=paused||hold?1:acc/DT;
 const x=prev.x+(S.car.x-prev.x)*a,z=prev.z+(S.car.z-prev.z)*a,yaw=prev.yaw+angDiff(S.car.yaw,prev.yaw)*a;
 car.root.position.set(x,0,z);car.root.rotation.y=-yaw;
 const st=S.drive,fwd=phys.fwd||0;
 if(!paused)car.update(dt,{steerAngle:S.car.steerAngle||0,frontSpeed:fwd,rearW:st?st.w:0,ax:st?st.ax:0,ay:(phys.fwd||0)*(S.car.yawRate||0),braking:!!phys.brake,reverse:phys.gear==='R'});
 updateCamera(dt,x,z,yaw);
 // Sun shadow follows the car (snapped to the shadow texel grid to avoid shimmer).
 if(scenery){const tx=Math.round(x/.05)*.05,tz=Math.round(z/.05)*.05;sun.target.position.set(tx,0,tz);sun.position.set(tx+scenery.sunDir.x*200,scenery.sunDir.y*200,tz+scenery.sunDir.z*200);}
 if(!paused){smoke.update(dt,renderer.domElement.height/(2*Math.tan(camera.fov*Math.PI/360)));sparks.update(dt);}
 audio.update({rpm:phys.rpm,throttle:phys.throttle,kmh:phys.kmh,squeal,paused:paused||!started});
 if(started&&map)updateHUD(dt);
 renderer.render(scene,camera);
}
// Title backdrop: show the selected map behind the menu.
if(Q.get('map')&&LAYOUTS[Q.get('map')])save.map=Q.get('map');
loadDrift();buildTuner($('tuner'),toast);
loadMap(save.map);buildMenu();$('menu').classList.add('show');
requestAnimationFrame(frame);

// ---------------------------------------------------------------- debug / automation hooks (?debug=1)
if(DEBUG||Q.has('autostart')){
 window.__slip={S,get phys(){return phys;},score,camState,
  place:(x,z,yaw)=>placeCar(x,z,yaw),
  setAutopilot:f=>{autopilot=f;},hold:v=>{hold=v;last=performance.now();},
  step:n=>{for(let k=0;k<n;k++)tick();},loadMap,start:startDriving,map:()=>map,
  render:()=>{const x=S.car.x,z=S.car.z;car.root.position.set(x,0,z);car.root.rotation.y=-S.car.yaw;prev.x=x;prev.z=z;prev.yaw=S.car.yaw;updateCamera(1/60,x,z,S.car.yaw);smoke.update(1/60,renderer.domElement.height/(2*Math.tan(camera.fov*Math.PI/360)));updateHUD(1/60);renderer.render(scene,camera);},
  info:()=>renderer.info.render};
}
if(Q.has('autostart')){if(Q.get('map'))save.map=Q.get('map');startDriving();}
