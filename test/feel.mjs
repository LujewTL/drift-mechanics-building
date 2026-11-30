// Drift-feel report and targets for the car model (owner requests 2026-11-29: sharp turn-in that starts a drift,
// taps for small corrections, easy drift starts, controllable drifts, counter-steer that can hold a long corner,
// instant shifts, lower gears spin the rear tyres up to drive the car out of the slide).
// node test/feel.mjs           report + score of src/physics.js
// SET='{"muRear":1.5}' node test/feel.mjs   try values;   --json for one line.
import {carDriveStep,CAR_DRIVE} from '../src/physics.js';
export {CAR_DRIVE};
const world={reducedSpeedSurfaceAt:()=>false};
const dt=1/60,D=180/Math.PI;
const mk=()=>({car:{x:0,z:0,yaw:0,vx:0,vz:0,yawRate:0,steerAngle:0},crashSlow:0});
const kmh=S=>Math.hypot(S.car.vx,S.car.vz)*3.6;
const slip=S=>{if(kmh(S)<3)return 0;const d=Math.atan2(S.car.vx,-S.car.vz);return Math.atan2(Math.sin(S.car.yaw-d),Math.cos(S.car.yaw-d))*D;}; // > 0 nose right of travel
const travel=S=>Math.atan2(S.car.vx,-S.car.vz);
let last;const step=(S,i)=>{last=carDriveStep(S,{shift:0,...i},world,dt);S.car.x+=S.car.vx*dt;S.car.z+=S.car.vz*dt;S.drive.pvx=S.car.vx;S.drive.pvz=S.car.vz;return last;};
const at=v=>{const S=mk();for(let t=0;kmh(S)<v&&t<4000;t++)step(S,{up:true});return S;};
const enter=(v,hb=true)=>{const S=at(v);for(let k=0;k<25;k++)step(S,{up:true,right:true,handbrake:hb&&k<12});return S;};

// A keyboard driver holding a target angle: sees the angle `lag` ticks late, steers into the turn below the target,
// counter-steers above it, tapping in proportion to the error (6-tick pulses), gas held. Returns share of time within +-12 deg of target over `secs`.
function hold(v0,target,lag=7,secs=12,hb=true){
 const S=enter(v0,hb),hist=[],n=secs*60;let inside=0,spun=false,straight=0,sumKmh=0,minK=1e9;
 for(let k=0;k<n;k++){const seen=hist.length>lag?hist[hist.length-1-lag]:slip(S),e=seen-target,inp={up:true};
  const duty=Math.min(1,Math.max(1/6,Math.abs(e)/18)),on=(k%6)<Math.round(duty*6);if(on){if(e<0)inp.right=true;else inp.left=true;}step(S,inp);const a=slip(S);hist.push(a);
  if(Math.abs(a-target)<12)inside++;if(Math.abs(a)>110)spun=true;if(Math.abs(a)<8)straight++;sumKmh+=kmh(S);minK=Math.min(minK,kmh(S));}
 return {inside:+(inside/n).toFixed(2),spun,straight:+(straight/n).toFixed(2),avgKmh:Math.round(sumKmh/n),minKmh:Math.round(minK),endKmh:Math.round(kmh(S)),gear:last.gear};
}

export function measure(){
 const R={};
 for(const v of [60,90,120]){const S=at(v);let t=99;for(let k=0;k<240;k++){step(S,{up:true,right:true});if(Math.abs(slip(S))>20){t=k*dt;break;}}R['initiate_'+v]=+t.toFixed(2);}
 {const S=at(100);let mx=0;for(let k=0;k<30;k++){step(S,{right:true});mx=Math.max(mx,Math.abs(slip(S)));}R.steerOnly100=+mx.toFixed(1);}
 {const S=at(100);const y0=travel(S);step(S,{up:true,right:true});step(S,{up:true,right:true});for(let k=0;k<58;k++)step(S,{up:true});R.tapDeg=+((travel(S)-y0)*D).toFixed(2);R.tapSlip=+Math.abs(slip(S)).toFixed(1);}
 // In a drift: two taps of opposite lock move the angle by a small, felt amount.
 {const S=enter(80);for(let k=0;k<40;k++)step(S,{up:true,right:true});const a0=Math.abs(slip(S));step(S,{up:true,left:true});step(S,{up:true,left:true});for(let k=0;k<20;k++)step(S,{up:true});R.driftTap={from:Math.round(a0),to:Math.round(Math.abs(slip(S)))};}
 R.hold30=hold(90,30);R.hold45=hold(90,45);R.hold30fast=hold(120,30);R.holdPowerOver=hold(80,30,7,12,false);
 {const S=enter(90);for(let k=0;k<60;k++)step(S,{up:true,right:true});const a0=Math.abs(slip(S));for(let k=0;k<30;k++)step(S,{up:true,left:true});R.counter={from:Math.round(a0),to:Math.round(Math.abs(slip(S)))};}
 {const S=enter(80);for(let k=0;k<180;k++)step(S,{up:true,right:k%40<28,left:k%40>=34});R.driftGear=last.gearNumber;R.driftWheelRatio=+(last.wheelKmh/Math.max(1,last.kmh)).toFixed(2);}
 // Downshift kick: a drift bogged in a manually held 5th, then either stay or drop two gears; 0.5 s later.
 {const run=down=>{const S=enter(95);let g=last.gearNumber;for(let k=0;k<8&&g<5;k++){g=step(S,{up:true,right:true,shift:1}).gearNumber;for(let j=0;j<3;j++)step(S,{up:true,right:true});}
   for(let k=0;k<20;k++)step(S,{up:true,right:true});
   const fx=()=>S.car.vx*Math.sin(S.car.yaw)-S.car.vz*Math.cos(S.car.yaw);let r;const f0=fx(),w0=last.wheelKmh;
   for(let k=0;k<30;k++)r=step(S,{up:true,right:true,shift:down&&(k===0||k===3)?-1:0});return {gear:r.gearNumber,wheelKmh:Math.round(r.wheelKmh),wheelGain:Math.round(r.wheelKmh-w0),kmh:Math.round(r.kmh),slip:Math.round(Math.abs(slip(S))),fwdGain:+((fx()-f0)*3.6).toFixed(1)};};
  R.downStay=run(false);R.down2=run(true);}
 // Held counter-steer (owner 2026-11-29): steadies the drift, does not end it at once and does not flip it; held long it evens out.
 {const S=enter(85);for(let k=0;k<50;k++)step(S,{up:true,right:true});const a0=slip(S),tr=[];let mn=1e9,mn2=1e9,wheel=0;
  for(let k=1;k<=180;k++){step(S,{up:true,left:true});const a=slip(S);mn=Math.min(mn,a);if(k===30){tr.push(Math.round(a));wheel=-S.car.steerAngle*D;}else if(k===60||k===120||k===180)tr.push(Math.round(a));if(k<=120)mn2=Math.min(mn2,a);}
  R.counterHold={from:Math.round(a0),at05:tr[0],at1:tr[1],at2:tr[2],at3:tr[3],min2:Math.round(mn2),wheel:Math.round(wheel)};}
 {const S=at(110);for(let k=0;k<21;k++)step(S,{up:true,right:true,handbrake:true});for(let k=0;k<72;k++)step(S,{up:true,right:true});const a0=slip(S),tr=[];let mn=1e9,mn2=1e9,wheel=0;
  for(let k=1;k<=180;k++){step(S,{up:true,left:true});const a=slip(S);mn=Math.min(mn,a);if(k===30){tr.push(Math.round(a));wheel=-S.car.steerAngle*D;}else if(k===60||k===120||k===180)tr.push(Math.round(a));if(k<=120)mn2=Math.min(mn2,a);}
  R.counterHoldFast={from:Math.round(a0),at05:tr[0],at1:tr[1],at2:tr[2],at3:tr[3],min2:Math.round(mn2),wheel:Math.round(wheel)};}
 {const S=at(60);for(let k=0;k<90;k++)step(S,{up:true,right:true});const a0=slip(S),tr=[];let mn=1e9,mn2=1e9,wheel=0;
  for(let k=1;k<=180;k++){step(S,{up:true,left:true});const a=slip(S);mn=Math.min(mn,a);if(k===30){tr.push(Math.round(a));wheel=-S.car.steerAngle*D;}else if(k===60||k===120||k===180)tr.push(Math.round(a));if(k<=120)mn2=Math.min(mn2,a);}
  R.counterHoldPower={from:Math.round(a0),at05:tr[0],at1:tr[1],at2:tr[2],at3:tr[3],min2:Math.round(mn2),wheel:Math.round(wheel)};}
 // Letting go of the keys in a drift (gas held): the car keeps facing where it faces (yaw barely changes for 1 s).
 {const S=enter(85);for(let k=0;k<50;k++)step(S,{up:true,right:true});const a0=slip(S),y0=S.car.yaw;let spin=false;
  for(let k=0;k<60;k++){step(S,{up:true});if(Math.abs(slip(S))>110)spin=true;}
  R.release={from:Math.round(a0),yawDeg:Math.round(Math.abs((S.car.yaw-y0)*D)),slip:Math.round(slip(S)),spin};}
 // Drift entry from 140 km/h (handbrake flick, then gas + steer): speed after 2 s (reference: 140-150 -> ~70-100).
 {const S=at(140);for(let k=0;k<18;k++)step(S,{up:true,right:true,handbrake:true});const hist=[];let mx=0;
  for(let k=0;k<102;k++){const seen=hist.length>7?hist[hist.length-8]:slip(S),e=seen-35,duty=Math.min(1,Math.max(1/6,Math.abs(e)/18)),inp={up:true};if((k%6)<Math.round(duty*6)){if(e<0)inp.right=true;else inp.left=true;}step(S,inp);const s=slip(S);hist.push(s);mx=Math.max(mx,Math.abs(s));}
  R.entry140={kmh:Math.round(kmh(S)),slip:Math.round(slip(S)),maxSlip:Math.round(mx),gear:last.gearNumber};}
 {const S=at(110);for(let k=0;k<21;k++)step(S,{up:true,right:true,handbrake:true});for(let k=0;k<48;k++)step(S,{up:true,right:true});const a0=slip(S),y0=S.car.yaw;let spin=false;
  for(let k=0;k<60;k++){step(S,{up:true});if(Math.abs(slip(S))>110)spin=true;}R.releaseFast={from:Math.round(a0),yawDeg:Math.round(Math.abs((S.car.yaw-y0)*D)),slip:Math.round(slip(S)),spin};}
 // RPM answers the gearbox in a drift (reference clip: after an upshift the revs drop and build again over ~1 s).
 {const S=enter(100);const hist=[];const drive=(k,shift)=>{const seen=hist.length>7?hist[hist.length-8]:slip(S),e=seen-30,duty=Math.min(1,Math.max(1/6,Math.abs(e)/18)),inp={up:true,shift};if((k%6)<Math.round(duty*6)){if(e<0)inp.right=true;else inp.left=true;}const r=step(S,inp);hist.push(slip(S));return r;};
  let r;for(let k=0;k<90;k++)r=drive(k,0);let g=r.gearNumber;for(let k=90;k<96&&g!==3;k++){r=drive(k,g>3?-1:1);g=r.gearNumber;}for(let k=96;k<150;k++)r=drive(k,0);
  const before=r.rpm,ratio=r.wheelKmh/Math.max(1,r.kmh);r=drive(150,1);let r01,r05;for(let k=151;k<=180;k++){r=drive(k,0);if(k===156)r01=r.rpm;if(k===180)r05=r.rpm;}
  let rd;for(let k=181;k<240;k++)r=drive(k,0);const pre=r.rpm;r=drive(240,-1);for(let k=241;k<=252;k++)rd=drive(k,0);
  R.rpmShift={gear:g,before,up01:r01,up05:r05,downFrom:pre,down02:rd.rpm,wheelRatio:+ratio.toFixed(2),kmh:Math.round(kmh(S)),slip:Math.round(slip(S))};}
 // Money shift: 150 km/h in a held 5th, straight down to 2nd with gas: no spin.
 {const S=at(150);let g=last.gearNumber;while(g<5)g=step(S,{up:true,shift:1}).gearNumber;let r;for(let k=0;k<6;k++)r=step(S,{up:true,shift:k<3?-1:0});let mx=0;
  for(let k=0;k<60;k++){step(S,{up:true});mx=Math.max(mx,Math.abs(slip(S)));}R.moneyShift={gear:r.gearNumber,maxSlip:Math.round(mx),kmh:Math.round(kmh(S))};}
 {const S=enter(90);for(let k=0;k<40;k++)step(S,{up:true,right:true});const a0=Math.abs(slip(S));for(let k=0;k<90;k++)step(S,{});R.liftoff={from:Math.round(a0),to:Math.round(Math.abs(slip(S)))};}
 {const S=mk();let t=0;for(let k=0;k<900;k++){step(S,{up:true});if(!t&&kmh(S)>=100)t=k*dt;}R.zeroTo100=+t.toFixed(2);}
 // Straight-line pull (reference clips: 64->120 ~3 s, 120->175 ~5 s; owner 2026-11-29: "match DHM, it feels so slow").
 {const S=mk(),at={};for(let k=0;k<60*25;k++){step(S,{up:true});const v=kmh(S);for(const m of [64,120,175])if(!at[m]&&v>=m)at[m]=k*dt;}R.pull={t64:+(at[64]||99).toFixed(2),d64_120:+((at[120]||99)-(at[64]||0)).toFixed(2),d120_175:+((at[175]||99)-(at[120]||0)).toFixed(2),top:Math.round(kmh(S))};}
 // Accelerating while drifting (reference: 59 -> 116 km/h in 6 s, sideways in 3rd): a held 30-degree drift gains speed.
 {const S=enter(70);const hist=[];const v0=kmh(S);let spun=false,inside=0;for(let k=0;k<300;k++){const seen=hist.length>7?hist[hist.length-8]:slip(S),e=seen-30,duty=Math.min(1,Math.max(1/6,Math.abs(e)/18)),inp={up:true};if((k%6)<Math.round(duty*6)){if(e<0)inp.right=true;else inp.left=true;}step(S,inp);const a=slip(S);hist.push(a);if(Math.abs(a)>110)spun=true;if(Math.abs(a-30)<15)inside++;}
  R.driftGain={from:Math.round(v0),to:Math.round(kmh(S)),inside:+(inside/300).toFixed(2),spun,gear:last.gear};}
 // Simple inputs: gas + the turn key held after the entry keep a drift going for 4 s (no spin, no straightening).
 {const S=enter(90);let mn=999,mx=0;for(let k=0;k<240;k++){step(S,{up:true,right:true});const a=Math.abs(slip(S));if(k>30){mn=Math.min(mn,a);mx=Math.max(mx,a);}}R.simpleHold={min:Math.round(mn),max:Math.round(mx),kmh:Math.round(kmh(S))};}
 for(const v of [60,100]){const S=at(v);let mx=0;for(let k=0;k<120;k++){step(S,{up:true,right:true});mx=Math.max(mx,Math.abs(slip(S)));}R['fullLock2s_'+v]=Math.round(mx);}
 {const S=at(40);let mx=0;for(let k=0;k<90;k++){step(S,{right:true,up:kmh(S)<40});mx=Math.max(mx,Math.abs(slip(S)));}R.steerOnly40=+mx.toFixed(1);}
 {const S=mk();let mx=0;for(let k=0;k<60;k++){step(S,{up:true});mx=Math.max(mx,Math.abs(slip(S)));}R.launchStraight=+mx.toFixed(1);}
 return R;
}
// Penalty (0 = every target met). Ranges are what the owner described, in measurable form.
export function score(R){
 let p=0;const band=(v,lo,hi,w=1)=>{if(v<lo)p+=w*(lo-v)/Math.max(1e-3,Math.min(25,Math.abs(hi-lo)));else if(v>hi)p+=w*(v-hi)/Math.max(1e-3,Math.min(25,Math.abs(hi-lo)));};
 band(R.initiate_60,0,.6,4);band(R.initiate_90,0,.55,4);band(R.initiate_120,0,.8,4);
 band(R.steerOnly100,5,14,3);band(R.tapDeg,.45,1.4,6);band(R.tapSlip,0,4,1);
 band(Math.abs(R.driftTap.from-R.driftTap.to),2,12,1.5);
 for(const [k,w] of [['hold30',3],['hold45',3],['hold30fast',3],['holdPowerOver',2]]){const h=R[k];band(h.inside,.85,1,w*4);if(h.spun)p+=w*3;band(h.straight,0,.03,w*2);band(h.minKmh,25,999,w);}
 // Counter-steer has a real, visible effect (owner: 'the tire direction needs actual physics'): in half a second it takes
 // a clear bite out of the angle with the wheels at visible opposite lock, without throwing the car the other way.
 for(const c of [R.counterHold,R.counterHoldFast,R.counterHoldPower]){band(c.from-c.at05,12,c.from*.75,4);band(c.wheel,20,60,3);band(c.at1,-10,c.from*.6,4);band(c.min2,-25,999,4);}
 for(const r of [R.release,R.releaseFast]){band(r.yawDeg,0,15,4);band(Math.abs(r.slip),0,15,4);if(r.spin)p+=8;}
 band(R.moneyShift.gear,1,2,2);band(R.entry140.kmh,110,132,4);band(Math.abs(R.entry140.slip),15,70,2);band(R.entry140.maxSlip,0,95,3);band(R.driftGear,2,3,3);
 // Carry speed through the drift (reference: 60-135 km/h drifts held 10+ s, +-10 km/h per s with the gas).
 for(const [k,lo,hi] of [['hold30',80,145],['hold45',65,130],['holdPowerOver',75,145],['hold30fast',105,165]]){band(R[k].avgKmh,lo,hi,3);band(R[k].endKmh,lo-10,hi+10,2);}
 {const q=R.rpmShift;band(q.before-q.up01,1200,4000,4);band(q.up05,4000,6900,3);band(q.wheelRatio,1.05,1.6,3);}band(R.moneyShift.maxSlip,0,30,3);
 band(R.driftWheelRatio,1.05,1.7,2);
 band(R.down2.slip,0,80,2);band(R.down2.fwdGain-R.downStay.fwdGain,8,99,4);
 band(R.liftoff.to,0,R.liftoff.from+15,2);
 band(R.zeroTo100,2.8,4.2,2);{const q=R.pull;band(q.t64,1.5,2.2,4);band(q.d64_120,2.2,3.0,4);band(q.d120_175,3.5,5.5,3);band(q.top,230,260,2);}
 {const q=R.driftGain;band(q.to-q.from,30,75,5);band(q.inside,.7,1,4);if(q.spun)p+=8;}
 {const q=R.simpleHold;band(q.min,12,90,4);band(q.max,0,100,4);}band(R.fullLock2s_60,25,95,3);band(R.fullLock2s_100,20,95,3);band(R.steerOnly40,0,10,2);band(R.launchStraight,0,3,2);
 return +p.toFixed(3);
}
if(process.argv[1]&&/feel\.mjs$/.test(process.argv[1])){
 if(process.env.SET)Object.assign(CAR_DRIVE,JSON.parse(process.env.SET));
 const R=measure();
 console.log(process.argv.includes('--json')?JSON.stringify(R):Object.entries(R).map(([k,v])=>k.padEnd(16)+' '+JSON.stringify(v)).join('\n'));
 console.log('penalty',score(R));
}
