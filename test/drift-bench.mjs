// Drift bench (owner 2026-11-30, v2): the situations the owner judges the handling by, as numbers. Drifting must take
// skill: the keys steer the wheels, the driver holds the angle with counter-steer and throttle, and mistakes spin.
// node test/drift-bench.mjs            report with pass/fail
// SET='{"rearGrip":0.95}' node test/drift-bench.mjs   try drift settings
import {carDriveStep,DRIFT} from '../src/physics.js';
if(process.env.SET)Object.assign(DRIFT,JSON.parse(process.env.SET));
const world={reducedSpeedSurfaceAt:()=>false},dt=1/60,D=180/Math.PI;
const mk=()=>({car:{x:0,z:0,yaw:0,vx:0,vz:0,yawRate:0,steerAngle:0},crashSlow:0});
const kmh=S=>Math.hypot(S.car.vx,S.car.vz)*3.6;
const travel=S=>Math.atan2(S.car.vx,-S.car.vz);
const slip=S=>{if(kmh(S)<3)return 0;const d=travel(S);return Math.atan2(Math.sin(S.car.yaw-d),Math.cos(S.car.yaw-d))*D;}; // >0: nose right of travel (a right-hand, clockwise drift)
let last;const step=(S,i)=>{last=carDriveStep(S,{shift:0,...i},world,dt);S.car.x+=S.car.vx*dt;S.car.z+=S.car.vz*dt;S.drive.pvx=S.car.vx;S.drive.pvz=S.car.vz;return last;};
const at=v=>{const S=mk();for(let t=0;kmh(S)<v&&t<6000;t++)step(S,{up:true});return S;};
// Enter a clockwise drift: steer right with gas, handbrake flick for the first 0.2 s, until the slide passes 30 deg.
const enter=v=>{const S=at(v);for(let k=0;k<90;k++){step(S,{up:true,right:true,handbrake:k<12});if(slip(S)>30)break;}return S;};
// A keyboard driver holding `target` deg: sees the angle and how fast it is changing 0.12 s late (anticipates 0.2 s), counter-steers (left) above it, steers in below
// it, taps in proportion to the error. Returns stats; `keys` = share of time a key is down (holding takes work).
function hold(S,target,secs){const hist=[],n=secs*60;let inside=0,spun=false,turn=0,pt=travel(S),minK=1e9,keys=0;
 for(let k=0;k<n;k++){const seen=hist.length>7?hist[hist.length-8]:slip(S),rot=hist.length>12?(hist[hist.length-8]-hist[hist.length-13])/(5*dt):0,e=seen+rot*.2-target,inp={up:true};const duty=Math.min(1,Math.max(1/6,Math.abs(e)/18));
  if((k%6)<Math.round(duty*6)){if(e<0)inp.right=true;else inp.left=true;keys++;}
  step(S,inp);const a=slip(S);hist.push(a);if(Math.abs(a-target)<12)inside++;if(Math.abs(a)>110)spun=true;const t=travel(S);turn+=Math.atan2(Math.sin(t-pt),Math.cos(t-pt));pt=t;minK=Math.min(minK,kmh(S));}
 return {inside:+(inside/n).toFixed(2),spun,turnDeg:Math.round(turn*D),minKmh:Math.round(minK),endKmh:Math.round(kmh(S)),keys:+(keys/n).toFixed(2)};}
const R={},checks=[];const check=(ok,msg)=>checks.push((ok?'ok   ':'FAIL ')+msg);

// 1. Ordinary driving grips.
{const S=at(40);let mx=0;for(let k=0;k<90;k++){step(S,{right:true});mx=Math.max(mx,Math.abs(slip(S)));}check(mx<22,`40 km/h full steer off the gas stays catchable (max slide ${mx.toFixed(0)}°; easy drift starts, owner 2026-11-30)`);}
{const S=at(60);let mx=0;for(let k=0;k<60;k++){step(S,{right:k<30,up:true});mx=Math.max(mx,Math.abs(slip(S)));}check(mx<45,`60 km/h half-second turn with gas: starts a catchable slide (max ${mx.toFixed(0)}°; strong 1st/2nd, owner 2026-11-30)`);}
{const S=at(120);let mx=0;for(let k=0;k<20;k++)step(S,{up:true,right:k<10});for(let k=0;k<40;k++){step(S,{up:true});mx=Math.max(mx,Math.abs(slip(S)));}check(mx<12,`120 km/h lane-change tap stays planted (max slide ${mx.toFixed(0)}°)`);}
// 2. Drifts can be started at speed.
for(const v of [70,110,150]){const S=enter(v);check(slip(S)>25,`drift entry at ${v} km/h (slide ${slip(S).toFixed(0)}°)`);}
// 3. The front wheels point where the keys say, mid-drift.
{const S=enter(100);for(let k=0;k<15;k++)step(S,{up:true,right:true});const inTurn=S.car.steerAngle*D;for(let k=0;k<15;k++)step(S,{up:true,left:true});const ctr=S.car.steerAngle*D;
 check(inTurn>3&&ctr<-15,`mid-drift the wheels follow the keys (right key: ${inTurn.toFixed(0)}°, left key: ${ctr.toFixed(0)}°)`);}
// 3b. Mid-drift the keys turn the car promptly (owner 2026-11-30): from a ~30° drift a 0.25 s tap into the turn adds
// at least 8° of angle, and a counter tap takes at least 15° off.
{const steady=(n=90)=>{const S=enter(100);const h=[];for(let k=0;k<n;k++){const seen=h.length>7?h[h.length-8]:slip(S),rot=h.length>12?(h[h.length-8]-h[h.length-13])/(5*dt):0,e=seen+rot*.2-35,inp={up:true};if((k%6)<Math.round(Math.min(1,Math.max(1/6,Math.abs(e)/18))*6)){if(e<0)inp.right=true;else inp.left=true;}step(S,inp);h.push(slip(S));}return S;};
 // averaged over taps at three different moments of the drift (a single tap depends on where the drift is in its wobble)
 let mxIn=0,mxOut=0;for(const n of [80,90,100]){let S=steady(n),a0=slip(S),m=0;for(let k=0;k<30;k++){step(S,{up:true,right:k<15});m=Math.max(m,slip(S)-a0);}mxIn+=m/3;
  S=steady(n);const a1=slip(S);m=0;for(let k=0;k<30;k++){step(S,{up:true,left:k<15});m=Math.max(m,a1-slip(S));}mxOut+=m/3;}
 check(mxIn>=8&&mxOut>=15,`mid-drift taps respond: into +${mxIn.toFixed(0)}°, counter -${mxOut.toFixed(0)}°`);}
// 3c. Transitions (owner 2026-11-30): from a held ~35° right drift, a driver aiming for a left drift crosses over and
// settles near -35° within 1.2 s, without spinning or overshooting past -60°.
for(const v of [70,130]){const S=enter(v);const drv=(tgt,h)=>{const seen=h.length>7?h[h.length-8]:slip(S),rot=h.length>12?(h[h.length-8]-h[h.length-13])/(5*dt):0,e=seen+rot*.2-tgt,inp={up:true};const k=h.length;if((k%6)<Math.round(Math.min(1,Math.max(1/6,Math.abs(e)/18))*6)){if(e<0)inp.right=true;else inp.left=true;}step(S,inp);h.push(slip(S));};
 let h=[];for(let k=0;k<90;k++)drv(35,h);h=[];let tS=null,mn=0;for(let k=0;k<120;k++){drv(-35,h);if(tS===null&&Math.abs(slip(S)+35)<10)tS=k*dt;mn=Math.min(mn,slip(S));}
 check(tS!==null&&tS<1.2&&mn>-60,`transition right->left at ${v} km/h: settled in ${tS?.toFixed(2)??'never'} s (deepest ${mn.toFixed(0)}°)`);}
// 3d. Letting go of the steering (owner 2026-11-30): the car stops rotating and keeps facing where it points (nose moves
// no more than 8° in the next second) and then drives that way, keeping most of its speed.
for(const v of [80,120]){const S=enter(v);for(let k=0;k<60;k++)step(S,{up:true,right:k%12<5,left:k%12>=9});step(S,{up:true,right:true});const y0=S.car.yaw,v0=kmh(S);let mx=0;
 for(let k=0;k<60;k++){step(S,{up:true});mx=Math.max(mx,Math.abs(S.car.yaw-y0)*D);}
 check(mx<8&&Math.abs(slip(S))<12&&kmh(S)>v0*.8,`let go at ${v} km/h: nose moves ${mx.toFixed(1)}° in 1 s, slide ${slip(S).toFixed(0)}°, ${v0.toFixed(0)} -> ${kmh(S).toFixed(0)} km/h`);}
// 3e. A held drift carries the car round (owner 2026-11-30): holding ~35° for 3 s at 80 km/h turns the direction of
// travel at least 28°/s (the drift carve), keeping its speed.
{const S=enter(80);const h=[];const drv=tgt=>{const seen=h.length>7?h[h.length-8]:slip(S),rot=h.length>12?(h[h.length-8]-h[h.length-13])/(5*dt):0,e=seen+rot*.2-tgt,inp={up:true};const k=h.length;if((k%6)<Math.round(Math.min(1,Math.max(1/6,Math.abs(e)/18))*6)){if(e<0)inp.right=true;else inp.left=true;}step(S,inp);h.push(slip(S));};
 for(let k=0;k<30;k++)drv(35);let turn=0,pt=travel(S);const v0=kmh(S);for(let k=0;k<180;k++){drv(35);const t=travel(S);turn+=Math.atan2(Math.sin(t-pt),Math.cos(t-pt));pt=t;}
 check(turn*D/3>=28&&kmh(S)>v0-10,`held drift carries the car round: ${(turn*D/3).toFixed(0)}°/s, ${v0.toFixed(0)} -> ${kmh(S).toFixed(0)} km/h`);}
// 3f. Rolling backwards (after a 180) and pressing reverse: reverse engages at once and keeps the speed (owner 2026-11-30).
{const S=at(90);S.car.yaw+=Math.PI;S.drive.pvx=S.car.vx;S.drive.pvz=S.car.vz;const v0=kmh(S);let mn=1e9;for(let k=0;k<60;k++){step(S,{down:true});mn=Math.min(mn,kmh(S));}
 const back=S.car.vx*Math.sin(S.car.yaw)-S.car.vz*Math.cos(S.car.yaw)<0;check(last.gear==='R'&&back&&mn>v0-5,`rolling backwards at ${v0.toFixed(0)} km/h + reverse: gear ${last.gear}, never below ${mn.toFixed(0)} km/h`);}
// 4. The drift does not hold itself: holding into the turn with gas over-rotates and spins; doing nothing with gas does not settle into a neat drift.
// Deep angles (owner 2026-11-30): no limit on rotation and no sudden spin-out: holding the turn keeps rotating the car
// gradually (never faster than 150°/s), past 150° if held, and the other key brings it back round to drive on.
{const S=enter(100);let rot=0,py=S.car.yaw,maxR=0,k=0;for(;k<300&&rot<150/D;k++){step(S,{up:true,right:true});rot+=S.car.yaw-py;py=S.car.yaw;maxR=Math.max(maxR,Math.abs(S.car.yawRate*D));}
 const ang=()=>slip(S);let t=null;for(let j=0;j<240;j++){const a=ang();step(S,{up:true,left:a>8,right:a<-8});if(t===null&&Math.abs(ang())<10)t=j*dt;}
 check(rot>=150/D&&maxR<150,`hold into the turn: rotates gradually past 150° in ${(k/60).toFixed(1)} s (max ${maxR.toFixed(0)}°/s, no snap)`);
 check(t!==null&&t<2,`deep angle brought back by hand: straight in ${t===null?'never':t.toFixed(2)+' s'}, then ${kmh(S).toFixed(0)} km/h`);}
{const S=enter(100);let mx=0;for(let k=0;k<150;k++){step(S,{up:true});mx=Math.max(mx,Math.abs(slip(S)));}const a=Math.abs(slip(S));check(mx>70||a<10,`hands off + gas: does not hold a drift by itself (max ${mx.toFixed(0)}°, end ${a.toFixed(0)}°)`);}
// 5. Counter-steer out of a clockwise drift: hold LEFT + gas. Rotation stops, the car straightens.
for(const v of [80,120]){const S=enter(v);for(let k=0;k<6;k++)step(S,{up:true,right:true});const a0=slip(S);let tStop=null,tStraight=null;
 for(let k=0;k<120;k++){step(S,{up:true,left:true});if(tStop===null&&S.car.yawRate<=0)tStop=k*dt;if(tStraight===null&&slip(S)<15)tStraight=k*dt;}
 check(tStop!==null&&tStop<.5,`counter-steer + gas at ${v}: clockwise rotation stops in ${tStop?.toFixed(2)??'never'} s (from ${a0.toFixed(0)}°)`);
 check(tStraight!==null&&tStraight<1.7,`counter-steer + gas at ${v}: straightens below 15° in ${tStraight?.toFixed(2)??'never'} s`);}
// 6. Saving a deep one: over-rotate to 80-90°, then counter-steer + gas. Should be savable.
for(const v of [90,130]){const S=enter(v);let k0=0;for(;k0<120&&slip(S)<80;k0++)step(S,{up:true,right:true});const a0=slip(S);let mx=a0,tSave=null;
 for(let k=0;k<120;k++){step(S,{up:true,left:true});mx=Math.max(mx,slip(S));if(tSave===null&&slip(S)<45)tSave=k*dt;}
 check(mx<110&&tSave!==null,`save from ${a0.toFixed(0)}° at ${v} km/h with counter-steer + gas: ${tSave===null?'not saved':'below 45° in '+tSave.toFixed(2)+' s'} (peak ${mx.toFixed(0)}°)`);}
// 7. Holding a drift with taps works, takes work, keeps speed and goes round the corner.
for(const v of [80,120]){const S=enter(v),h=hold(S,35,8);R['hold'+v]=h;
 check(!h.spun&&h.inside>.55,`skilled hold 35° from ${v} km/h: ${Math.round(h.inside*100)}% of 8 s on target${h.spun?' SPUN':''} (keys down ${Math.round(h.keys*100)}%)`);
 check(h.minKmh>35,`hold from ${v}: speed stays up (min ${h.minKmh} km/h)`);}
{const S=enter(100),h=hold(S,60,6);R.hold60=h;check(!h.spun&&h.inside>.4,`skilled hold at a deep 60°: ${Math.round(h.inside*100)}% on target${h.spun?' SPUN':''}`);}
// 8. Low-speed exit (owner 2026-11-30): mostly facing forward with gas and hands off, the slide fades and the car accelerates.
for(const v of [40,60]){const S=at(v);for(let k=0;k<90;k++){step(S,{up:true,right:true,handbrake:k<10});if(slip(S)>25)break;}for(let k=0;k<20;k++)step(S,{up:true,right:slip(S)<30,left:slip(S)>38});
 const v0=kmh(S);let t5=null;for(let k=0;k<150;k++){step(S,{up:true});if(t5===null&&Math.abs(slip(S))<5)t5=k*dt;}check(t5!==null&&t5<1.6&&kmh(S)>v0+30,`low-speed exit from ${v} km/h: slide gone in ${t5===null?'never':t5.toFixed(2)+' s'}, ${v0.toFixed(0)} -> ${kmh(S).toFixed(0)} km/h in 2.5 s`);}
// 9. Reverse tracks straight: a small tap does not throw the wheels to full lock.
{const S=mk();for(let k=0;k<180;k++)step(S,{down:true});for(let k=0;k<6;k++)step(S,{down:true,right:true});let mw=0;for(let k=0;k<120;k++){step(S,{down:true});if(k>30)mw=Math.max(mw,Math.abs(S.car.steerAngle*D));}check(mw<3,`reverse: after a tap the wheels settle back straight (max ${mw.toFixed(1)}° after 0.5 s)`);}
// 9b. Reverse J-turn: reversing flat out, hold full lock: the car swings round at least 150° within 2 s.
{const S=mk();for(let k=0;k<300;k++)step(S,{down:true});const y0=S.car.yaw;let mx=0;for(let k=0;k<120;k++){step(S,{right:true});mx=Math.max(mx,Math.abs(S.car.yaw-y0)*D);}check(mx>150,`reverse J-turn: full lock while reversing swings the car round ${mx.toFixed(0)}° in 2 s`);}
// 10. Save button (owner 2026-11-30): a fast drift getting away (55°+ at ~165 km/h); counter-steer + drop to 2nd saves it
// clearly faster than staying in 6th, and keeps more speed.
{const run=drop=>{const S=at(190);for(let k=0;k<120;k++){step(S,{up:true,right:true,handbrake:k<10});if(slip(S)>55)break;}
  if(drop){let n=0;while(last.gearNumber>2&&n<8){step(S,{up:true,left:true,shift:-1});n++;}}
  let t20=null,mx=0;for(let k=0;k<150;k++){step(S,{up:true,left:slip(S)>8});mx=Math.max(mx,slip(S));if(t20===null&&slip(S)<20)t20=k*dt;}return {t20,mx,v:kmh(S)};};
 const a=run(false),b=run(true);check(b.t20!==null&&b.mx<100&&(a.t20===null||b.t20<a.t20*.75)&&b.v>=a.v-2,`fast drift save: drop to 2nd recovers in ${b.t20?.toFixed(2)} s at ${b.v.toFixed(0)} km/h vs staying in gear ${a.t20?.toFixed(2)??'never'} s at ${a.v.toFixed(0)} km/h`);}
// 11. Lift off mid-drift (no gas, no keys): the slide dies down.
{const S=enter(100);for(let k=0;k<20;k++)step(S,{up:true,right:true});let mx=0;for(let k=0;k<90;k++){step(S,{});mx=Math.max(mx,Math.abs(slip(S)));}check(Math.abs(slip(S))<20&&mx<100,`lift off mid-drift: grips up (slide ${slip(S).toFixed(0)}° after 1.5 s)`);}
console.log(checks.join('\n'));console.log(JSON.stringify(R));
const fails=checks.filter(c=>c.startsWith('FAIL')).length;console.log(fails?`${fails} failing`:'all pass');
process.exitCode=fails?1:0;
