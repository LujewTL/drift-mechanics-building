// 1) Golden check: src/physics.js still drives exactly as when it was ported (a 4-minute scripted drive with launches,
//    power slides, handbrake entries, shifts, spins; final state stored in test/golden-physics.json; --update rewrites it).
// 2) Port check: when Drift Network's car-physics.js still has the same CAR_DRIVE numbers, the port must match its
//    carDriveStep bit for bit (run at its 0.8 m unit). If that model has moved on, re-port with test/make-physics.mjs.
import fs from 'node:fs';
const srcPath=process.argv.find(a=>a.endsWith('.js'))||'C:/Users/lukew/DriftNetwork_Dev/source/scripts/car-physics.js';
const portText=fs.readFileSync(new URL('../src/physics.js',import.meta.url),'utf8');
const load=async text=>(await import('data:text/javascript,'+encodeURIComponent(text)));
const mk=()=>({car:{x:0,z:0,yaw:0,vx:0,vz:0,yawRate:0,steerAngle:0,hop:0},safe:{x:0,z:0,yaw:0},crashSlow:0});
const noWorld={reducedSpeedSurfaceAt:()=>false,obstacleAt:()=>null,wallWaterAt:()=>false,shorelineContact:()=>null,rememberDestroyed:()=>{}};
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const script=[];{let cur={};for(let k=0;k<60*240;k++){if(k%(20+Math.floor(rnd()*70))===0)cur={up:rnd()<.75,down:rnd()<.12,left:rnd()<.35,right:rnd()<.35,handbrake:rnd()<.12};script.push({...cur,shift:rnd()<.004?1:rnd()<.004?-1:0});}}
const dt=1/60;let fail=0;

// 1) golden
{const {carDriveStep}=await load(portText);const S=mk();let sum=0;
 for(const i of script){const r=carDriveStep(S,i,noWorld,dt);S.car.x+=S.car.vx*dt;S.car.z+=S.car.vz*dt;S.drive.pvx=S.car.vx;S.drive.pvz=S.car.vz;sum+=r.kmh+r.slipDeg*.01+r.rpm*1e-4;}
 const got={x:+S.car.x.toFixed(6),z:+S.car.z.toFixed(6),yaw:+S.car.yaw.toFixed(6),sum:+sum.toFixed(4)};
 const gf=new URL('./golden-physics.json',import.meta.url);
 if(process.argv.includes('--update')||!fs.existsSync(gf)){fs.writeFileSync(gf,JSON.stringify(got,null,1));console.log('golden written',got);}
 else{const want=JSON.parse(fs.readFileSync(gf,'utf8'));const same=JSON.stringify(want)===JSON.stringify(got);console.log((same?'ok   ':'FAIL ')+'golden drive',same?'':JSON.stringify({want,got}));if(!same)fail++;}}

// 2) port fidelity against Drift Network's current model, when it is still the ported version
if(fs.existsSync(srcPath)){
 const base=fs.readFileSync(srcPath,'utf8'),grab=t=>{const a=t.indexOf('const CAR_DRIVE={');return a<0?'':t.slice(a,t.indexOf('};',a));};
 if(grab(base)!==grab(portText))console.log('skip port check: Drift Network\'s model has changed since the port (re-port with node test/make-physics.mjs when it is finished)');
 else{
  const {carDriveStep:orig}=new Function(base+'\nreturn {carDriveStep};')();
  const {carDriveStep:port}=await load(portText.replace('DRIVE_UNIT=1;','DRIVE_UNIT=.8;'));
  const A=mk(),B=mk();let worst=0;
  for(const i of script){const ra=orig(A,i,noWorld,dt),rb=port(B,i,noWorld,dt);B.car.x+=B.car.vx*dt;B.car.z+=B.car.vz*dt;B.drive.pvx=B.car.vx;B.drive.pvz=B.car.vz;
   worst=Math.max(worst,Math.abs(ra.kmh-rb.kmh),Math.abs(A.car.yaw-B.car.yaw),Math.abs(ra.slipDeg-rb.slipDeg),ra.gear===rb.gear?0:99,Math.abs(A.car.x-B.car.x),Math.abs(A.car.z-B.car.z));}
  console.log((worst===0?'ok   ':'FAIL ')+'port matches Drift Network carDriveStep bit for bit');if(worst!==0)fail++;
 }
}
process.exit(fail?1:0);
