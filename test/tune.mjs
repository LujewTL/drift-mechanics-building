// Parallel evolution search over the handling numbers against test/feel.mjs targets.
// node test/tune.mjs [evals=4000] [start.json]  -> writes test/out/tune-best.json as it improves.
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import os from 'node:os';import fs from 'node:fs';
const SPACE={muFront:[1.1,1.7],muRear:[1.2,1.75],slideFront:[.8,1],slideRear:[.6,.99],slideFall:[1.2,5],slipPeakDeg:[2,6],yawInertia:[600,3000],
 selfAlign:[0,1.2],lockLowDeg:[24,40],lockMidDeg:[6,22],lockHighDeg:[5,18],steerCurve:[1,2.2],maxLockDeg:[40,62],slideLock:[0,1],steerRate:[5,13],steerReturn:[5,15],
 engineInertia:[.04,.4],upshiftRoadShare:[.5,1],driveline:[500,1600],engineBrakeNm:[10,50],handbrakeForce:[5000,14000],wheelRateDeg:[150,900],scrubG:[0,1.2],releaseGripDelay:[.12,.5],shiftDownRpm:[2800,4600],powerKw:[280,460],longGrip:[1,1.9],wheelInertia:[1.2,8],slipPeakLong:[.04,.25],tractionSlipDeg:[3,90],overRevDecel:[10,80]};
if(isMainThread){
 const evals=+(process.argv[2]||4000),start=process.argv[3]?JSON.parse(fs.readFileSync(process.argv[3],'utf8')):null;
 const {CAR_DRIVE}=await import('../src/feel-proxy.mjs').catch(()=>import('./feel.mjs'));
 let best={p:start||Object.fromEntries(Object.keys(SPACE).map(k=>[k,CAR_DRIVE[k]]))};
 const N=Math.max(2,os.cpus().length-2),workers=[...Array(N)].map(()=>new Worker(new URL(import.meta.url)));
 const evalP=(w,p)=>new Promise(r=>{w.once('message',r);w.postMessage(p);});
 best.s=(await evalP(workers[0],best.p)).s;console.log('start penalty',best.s);
 fs.mkdirSync(new URL('./out/',import.meta.url),{recursive:true});
 let done=0,sigma=.18;const t0=Date.now();
 const mutate=p=>{const q={...p};const keys=Object.keys(SPACE);const n=1+Math.floor(Math.random()*4);
  for(let i=0;i<n;i++){const k=keys[Math.floor(Math.random()*keys.length)],[lo,hi]=SPACE[k];q[k]=Math.min(hi,Math.max(lo,q[k]+(hi-lo)*sigma*(Math.random()*2-1)*Math.random()));}return q;};
 await Promise.all(workers.map(async w=>{while(done<evals){const q=mutate(best.p);done++;const r=await evalP(w,q);
  if(r.s<best.s){best={p:q,s:r.s};fs.writeFileSync(new URL('./out/tune-best.json',import.meta.url),JSON.stringify(best.p,null,1));console.log(`${done} ${((Date.now()-t0)/1000).toFixed(0)}s penalty ${r.s}`);}
  if(done%400===0)sigma=Math.max(.04,sigma*.85);}}));
 workers.forEach(w=>w.terminate());console.log('best',best.s,JSON.stringify(best.p));
}else{
 const {measure,score,CAR_DRIVE}=await import('./feel.mjs');const base={...CAR_DRIVE};
 parentPort.on('message',p=>{Object.assign(CAR_DRIVE,base,p);let s;try{s=score(measure());}catch(e){s=1e9;}if(!Number.isFinite(s))s=1e9;parentPort.postMessage({s});});
}
