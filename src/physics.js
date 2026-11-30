// Slip Angle car model: a tyre-force simulation (two axles, combined-slip tyres, driven rear wheels, engine and
// 6-speed gearbox, self-aligning steering). Started as a port of Drift Network's carDriveStep (test/make-physics.mjs),
// then retuned for Slip Angle (2026-11-29, owner: sharper turn-in, easier drift starts, more counter-steer authority,
// instant shifts, a manual gear that holds). Tune with test/feel.mjs; re-running make-physics.mjs would undo the retune.
// World frame: metres, forward = (sin yaw, -cos yaw) on x/z. carDriveStep updates the velocity and yaw only; the caller
// then moves the car (x += vx*dt) and resolves collisions, calling carAfterHit when it hit something.
const CRASH_SLOW_ACCEL=.5;
const CAR_DRIVE={
 // Body (SI)
 mass:1300,yawInertia:600.45,cgToFront:1.5548,cgToRear:1.43,cgHeight:.498,loadLag:.06,
 // Tyres
 muFront:1.15,muRear:1.15,slipPeakDeg:3.0796,longGrip:1,slipPeakLong:.071653,slideFront:.99139,slideRear:.69718,slideFall:5,lowSpeedSlip:3,
 // Engine and transmission (gearTopKmh = road speed at the redline in each gear, rear wheels not slipping)
 powerKw:381.4,idleRpm:900,redlineRpm:7600,shiftUpRpm:7250,shiftDownRpm:3320.8,downshiftLandRpm:6200,
 gearTopKmh:[72,98,127,163,200,250],overRevDecel:22.002,reverseTopKmh:45,shiftTime:.05,engineInertia:.29725,wheelInertia:4.4152,wheelRadius:.33,
 engineBrakeNm:36.151,upshiftRoadShare:.97,driveline:904.66,
 // Brakes and resistance
 brakeForce:15500,brakeFront:.66,handbrakeForce:12000,drag:.72,rolling:180,stopSpeed:.3,maxSpeedKmh:250,
 // Steering (lock in degrees: at rest, at 100 km/h, at 200 km/h; selfAlign = how much the wheels follow the slide)
 releaseGripDelay:.12353,wheelRateDeg:503.44,scrubG:.41244,paddleRespect:.8,lockLowDeg:24.018,lockMidDeg:6,lockHighDeg:8.0737,maxLockDeg:46.138,slideLock:0,steerCurve:1.143,steerRate:13,steerReturn:7.9476,selfAlign:.95082,
 // Off-road and the skid/drift flags (smoke, sound, remote players)
 offroadGrip:.72,tractionSlipDeg:3,offroadMaxKmh:70,offroadDecelKmhS:35,driftScoreDeg:10,driftScoreKmh:25,skidLong:.25,
};
// Drift settings (owner 2026-11-30): 10 player-tunable physics values. No force is faked: every turn of the car comes
// from the four tyres. The one driving aid is the counter-steer assist that keyboard drift games use (CarX, Forza on a
// pad, Assetto Corsa pad assists, RC drift gyros): the front wheels self-align with the front axle's direction of
// travel, and the keys steer left/right of that. The in-game panel (T) edits DRIFT live; see src/tuner.js.
const DRIFT_DEFAULTS={counterAssist:1,maxLock:65,intoLock:7,steerAtSpeed:6,steerSpeed:6,frontGrip:1.2,rearGrip:1.2,slideGrip:.85,breakaway:6,yawInertia:1500,yawDamping:4.5,speedLoss:.6,power:1,lowGearPunch:3,tractionGrip:1.1,lowGearTraction:.2,dampFrom:0,lowGearDrive:0,driftExit:1,exitAngle:65,firstGearPunch:1.5,firstGearTraction:.4,firstGearGrip:1.1,lowGearGrip:1.5,reverseLock:40,reverseFrontGrip:.45,deepRotRate:120,deepRotResp:4,deepGrip:.5,driftSteerRate:160,driftSteerResp:4,releaseHold:14,releaseCaster:.3,driftCarve:.6};
const DRIFT={...DRIFT_DEFAULTS};
const DRIVE_SUBSTEPS=12,DRIVE_UNIT=1;
function carDriveStep(S,input,world,dt){
 const car=S.car,C=CAR_DRIVE,lim=(x,a,b)=>Math.max(a,Math.min(b,x)),D=Math.PI/180,G=C.gearTopKmh.length,U=DRIVE_UNIT;
 const st=S.drive||(S.drive={steer:0,w:0,gear:1,rpm:C.idleRpm,cut:0,hold:false,reverse:false,ax:0,slipR:0,slipLong:0});
 const crash=S.crashSlow>0?1-CRASH_SLOW_ACCEL:1;
 if(S.crashSlow>0)S.crashSlow=S.crashSlow-dt>1e-9?S.crashSlow-dt:0;
 const up=!!input.up,down=!!input.down,hand=!!input.handbrake,steerIn=(input.right?1:0)-(input.left?1:0);
 const offroad=!!world.reducedSpeedSurfaceAt(car.x,car.z),gripMul=offroad?C.offroadGrip:1;
 const m=C.mass,L=C.cgToFront+C.cgToRear,a=C.cgToFront,b=C.cgToRear,g=9.81,R=C.wheelRadius;
 const redW=C.redlineRpm*Math.PI/30;
 const ratio=gi=>redW*R/(C.gearTopKmh[gi-1]/3.6); // engine rad/s per wheel rad/s (includes the final drive)
 const ratioR=redW*R/(C.reverseTopKmh/3.6);
 // Steering wheel: a key turns it at steerRate; let go and it eases back at steerReturn; the opposite key first snaps
 // it to straight (like a keyboard axis with snap), so flicks are quick while a released wheel unwinds gently.
 {const t=steerIn;if(t&&st.steer&&Math.sign(t)!==Math.sign(st.steer))st.steer=0;const rate=t?DRIFT.steerSpeed:C.steerReturn,d=t-st.steer;st.steer+=Math.sign(d)*Math.min(Math.abs(d),rate*dt);}
 st.relT=steerIn?0:(st.relT||0)+dt;
 // World -> SI car frame.
 let yaw=car.yaw,vx=car.vx*U,vz=car.vz*U,r=car.yawRate||0;
 let fx=Math.sin(yaw),fz=-Math.cos(yaw),rx=Math.cos(yaw),rz=Math.sin(yaw);
 let u=vx*fx+vz*fz;
 // Velocity changed from outside since the last step (reset, overlay stop, teleport): the wheels roll with the car again.
 if(st.pvx!==undefined&&Math.hypot(car.vx-st.pvx,car.vz-st.pvz)>.5){st.w=u;st.ax=0;r=car.yawRate=0;st.delta=0;}
 // ---- Pedals: direction of travel, brake, reverse ----
 if(st.reverse&&up&&u>-.5)st.reverse=false;
 if(!st.reverse&&down&&u<.5&&Math.abs(st.w)<1)st.reverse=true;
 // Already rolling backwards (e.g. after a 180): reverse engages at once and the wheels pick up the road speed, so the
 // car carries on backwards at the speed it has instead of braking to a stop first (owner 2026-11-30).
 else if(!st.reverse&&down&&u<-1){st.reverse=true;st.w=u;st.gear=1;}
 const throttle=(st.reverse?down:up)?1:0;
 const brakePedal=(st.reverse?up:down)?1:0;
 // ---- Transmission ----
 let shifted=0;
 const rpmOf=(gi,w)=>Math.abs(w)/R*ratio(gi)*30/Math.PI;
 // The gearbox is always automatic (owner 2026-11-29): it shifts up as road speed rises and down as it falls (a drift
 // scrubbing speed shifts down; wheelspin alone does not shift up). LEFT SHIFT / LEFT CTRL shift once, never refused;
 // the automatic just will not undo a paddle shift for paddleRespect seconds, then carries on by itself.
 const shiftTo=(gi,upAuto)=>{st.gear=gi;st.cut=C.shiftTime;st.settle=upAuto?1:0;};
 const roadSpeed=Math.hypot(u,vx*rx+vz*rz);
 if(st.reverse){st.gear=1;st.paddleUp=st.paddleDown=0;}
 else{
  // A paddle downshift that over-revs the engine pulls the rear wheels down to the limiter over a short moment
  // (overRevDecel), turning wheelspin into revs and grip.
  if(input.shift>0&&st.gear<G){shiftTo(st.gear+1);shifted=1;st.paddleUp=C.paddleRespect;st.paddleDown=0;}
  else if(input.shift<0&&st.gear>1){shiftTo(st.gear-1);shifted=-1;st.paddleDown=C.paddleRespect;st.paddleUp=0;}
  if(!shifted&&st.cut<=0){
   const rpm=rpmOf(st.gear,st.w),rpmRoad=rpmOf(st.gear,roadSpeed);
   if(!(st.paddleDown>0)&&throttle&&rpm>C.shiftUpRpm&&rpmRoad>C.shiftUpRpm*C.upshiftRoadShare&&st.gear<G)shiftTo(st.gear+1,true);
   else if(!(st.settle>0)&&!(st.paddleUp>0)&&rpmRoad<C.shiftDownRpm&&st.gear>1&&rpmOf(st.gear-1,roadSpeed)<C.downshiftLandRpm)shiftTo(st.gear-1);
  }
  if(Math.abs(u)<.5&&Math.abs(st.w)<.5&&!throttle)st.gear=1;
 }
 const gr=st.reverse?ratioR:ratio(st.gear);
 // Low-gear punch (owner 2026-11-30): extra torque in 1st/2nd (a quarter of it in 3rd) for hard
 // drives out of tight corners and wheelspin on demand; the top gears and top speed are unchanged.
 const lowGearMul=1+DRIFT.lowGearPunch*(st.reverse?0:[1,1,.25,0,0,0][st.gear-1]||0)+(st.gear===1&&!st.reverse?DRIFT.firstGearPunch:0);
 // 1st gear (owner 2026-11-30): its own extra torque, traction and rear grip on top of the low-gear help. 1st/2nd also get
 // lowGearGrip on the rear tyres (sideways too): dropping to 1st/2nd is the save button for a fast drift sliding out.
 const first=st.gear===1&&!st.reverse;
 // Torque curve (fraction of peak torque by RPM fraction), peak power ~ 82% of the redline.
 const torqueShape=x=>x>=1?0:lim(.62+.95*x-.78*x*x,0,1);
 const peakPowerX=.82,peakT=DRIFT.power*C.powerKw*1000/(peakPowerX*redW*torqueShape(peakPowerX)); // N m at the crank
 const J=(C.engineInertia*gr*gr+C.wheelInertia)/(R*R); // rear wheels + engine as an equivalent mass at the tyre (clutch in)
 const Jfree=C.wheelInertia/(R*R);
 const h=dt/DRIVE_SUBSTEPS;
 const vMin=C.lowSpeedSlip,tanPeak=Math.tan(DRIFT.breakaway*D),kPeak=C.slipPeakLong;
 // Tyre curve: force rises to the peak at the breakaway slip angle, then eases down to slideGrip (rear) as the slide grows.
 const curve=(s,k)=>s<1?s*(2-s):k+(1-k)*Math.exp(-(s-1)*1.5);
 let Fzf=m*g*b/L,Fzr=m*g*a/L,driveF=0,rearLong=0,rearLat=0,frontLat=0,delta=0,slipAngR=0,kappa=0,brakeAny=0;
 const dir=st.reverse?-1:1;
 for(let i=0;i<DRIVE_SUBSTEPS;i++){
  fx=Math.sin(yaw);fz=-Math.cos(yaw);rx=Math.cos(yaw);rz=Math.sin(yaw);
  u=vx*fx+vz*fz;let v=vx*rx+vz*rz;
  const speed=Math.hypot(u,v);
  // Loads with longitudinal weight transfer (lagged acceleration).
  const dz=m*st.ax*C.cgHeight/L;
  Fzf=Math.max(m*g*.12,m*g*b/L-dz);Fzr=Math.max(m*g*.12,m*g*a/L+dz);
  // Reverse gear: the front tyres grip reverseFrontGrip, so hard steering while reversing swings the nose round (J-turn).
  // (The held-turn 360 spin was tried and removed, owner 2026-11-30: it made the car spin out.)
  const revFront=st.reverse&&speed>2?DRIFT.reverseFrontGrip:1;
  // Deep angles (owner 2026-11-30): no limit on how far the car can rotate and no sudden spin-out. Past 90 deg of body
  // slide the tyres glide gradually (down to deepGrip by 150 deg), so the car carries its momentum while it is sideways or
  // backwards, and grips again gradually as it comes back round.
  const bodySl=speed>2&&!st.reverse?Math.abs(Math.atan2(v,u))/D:0,deepMul=1-lim((bodySl-90)/60,0,1)*(1-DRIFT.deepGrip);
  // Steering (owner 2026-11-30: the keys must be what steers; the driver holds the drift, the car does not do it).
  // Gripping: the keys' lock shrinks with speed (stable on straights). Sliding: the lock opens up, fully towards
  // counter-steer (maxLock) and to intoLock into the turn, so the keys alone can catch, hold or over-rotate a drift.
  const kmh=speed*3.6,vr=v-b*r,alignW=lim((speed-2)/4,0,1);
  const lockMid=Math.min(DRIFT.steerAtSpeed,C.lockLowDeg),lockHigh=lockMid*.8;
  const lockGrip=(kmh<100?C.lockLowDeg+(lockMid-C.lockLowDeg)*kmh/100:lockMid+(lockHigh-lockMid)*Math.min(1,(kmh-100)/100))*D;
  // Rear axle's direction of travel relative to the nose; past 90 deg (rear travelling backwards) it is held at 90.
  // In reverse gear there is no slide to follow (owner 2026-11-30: reverse must track straight): wheels go where the keys say.
  const slidePath=speed>.5&&!st.reverse?(u>0?Math.atan2(vr,u):Math.sign(vr)*Math.PI/2):0,slideF=lim((Math.abs(slidePath)/D-4)/16,0,1)*alignW;
  const sIn=Math.sign(st.steer)*Math.pow(Math.abs(st.steer),C.steerCurve||1),counter=sIn*slidePath>0;
  // Reverse gear: a fixed reverseLock at any speed, so hard steering while reversing swings the nose round (J-turn).
  const lock=st.reverse?DRIFT.reverseLock*D:lockGrip+((counter?DRIFT.maxLock:Math.max(DRIFT.intoLock,lockGrip/D))*D-lockGrip)*slideF;
  // Caster: hands off, the wheels swing towards the slide on their own (counterAssist share of the rear's path angle),
  // like a real wheel spinning through the driver's hands. A key press takes over from it: the wheels then point
  // exactly where the key says (owner 2026-11-30: tyres must face the way I steer).
  // After a deliberate let-go (keys off > ~0.15 s) the caster fades to releaseCaster of its strength, so the wheels
  // point nearly straight and the car keeps facing where it points (owner 2026-11-30); between quick taps it stays full.
  const casterNow=DRIFT.counterAssist*(1-(1-DRIFT.releaseCaster)*lim(((st.relT||0)-.1)/.15,0,1));
  const assist=casterNow*alignW*slidePath*(1-Math.min(1,Math.abs(st.steer)));
  const target=lim(sIn*lock+assist,-DRIFT.maxLock*D,DRIFT.maxLock*D),maxStep=C.wheelRateDeg*D*h;
  st.delta=st.delta===undefined?target:st.delta+lim(target-st.delta,-maxStep,maxStep);
  delta=st.delta;
  // ---- Front axle (free rolling, brakes) ----
  const vfl=v+a*r,cd=Math.cos(delta),sd=Math.sin(delta);
  const vxw=u*cd+vfl*sd,vyw=-u*sd+vfl*cd;
  const sy=(vyw/Math.max(Math.abs(vxw),vMin))/tanPeak,muF=C.muFront*DRIFT.frontGrip*gripMul*revFront*deepMul*Fzf;
  let Fyw=-muF*curve(Math.min(Math.abs(sy),40),C.slideFront)*Math.sign(sy);
  let Fxw=0;
  if(brakePedal&&Math.abs(vxw)>.05){const want=C.brakeForce*C.brakeFront,room=Math.sqrt(Math.max(0,muF*muF-Fyw*Fyw));Fxw=-Math.sign(vxw)*Math.min(want,Math.max(room,muF*.35))*lim(Math.abs(vxw)/.6,0,1);const tot=Math.hypot(Fxw,Fyw);if(tot>muF){Fxw*=muF/tot;Fyw*=muF/tot;}brakeAny=1;}
  const Ffx=Fxw*cd-Fyw*sd,Ffy=Fxw*sd+Fyw*cd;
  // ---- Rear axle (driven, braked, handbrake) ----
  const kap=(st.w-u)/Math.max(Math.abs(u),vMin),alp=vr/Math.max(Math.abs(u),vMin);
  const sx=kap/kPeak,syr=alp/tanPeak,s=Math.hypot(sx,syr),muR=C.muRear*DRIFT.rearGrip*(first?DRIFT.firstGearGrip:1)*(st.gear<=2&&!st.reverse?DRIFT.lowGearGrip:1)*gripMul*deepMul*Fzr;
  // Friction ellipse: tyres grip more along their rolling direction than sideways (longGrip), which is what launches
  // the car and lets wheelspin drive it forward while it slides.
  // Traction grip (owner 2026-11-30): extra forward bite while the rear is not sliding sideways (launches, corner exits),
  // fading out as the slide grows, so it adds acceleration without unloading the front mid-drift.
  // It also fades while the keys are steering (turn in with gas and the rear steps out: owner 2026-11-30, easy drift
  // starts), and 1st/2nd get lowGearTraction more on top for hard launches out of slow corners.
  const tractionMul=1+(DRIFT.tractionGrip-1+(st.gear<=2&&!st.reverse?DRIFT.lowGearTraction:0)+(first?DRIFT.firstGearTraction:0))*Math.max(0,1-Math.abs(syr)/1.5)*(1-Math.min(1,Math.abs(st.steer)));
  // Low-gear drive (owner 2026-11-30): in 1st/2nd a spinning rear tyre's force leans towards the way the car faces
  // (more push along the nose, less along the slide), so a low gear drives the car out of a drift. The total force
  // stays within the tyre's grip; only its direction changes.
  const kD=1+(st.gear<=2&&!st.reverse?DRIFT.lowGearDrive:0),sxD=sx*kD,sD=Math.hypot(sxD,syr);
  let Frx=0,Fry=0;if(s>1e-9){const F=muR*curve(Math.min(s,40),DRIFT.slideGrip);Frx=F*sxD/sD*C.longGrip*tractionMul;Fry=-F*syr/sD;}
  // ---- Engine -> rear wheels ----
  // No top speed per gear (owner 2026-11-30): once the wheels outrun the selected gear, the drive acts like the engine
  // sitting at the limiter in a taller ratio (never taller than 6th), so a manual drop to 1st/2nd mid-drift keeps pulling
  // at full power, with that gear's low-gear punch and traction on top. Only 6th has a real top speed.
  const grE=Math.min(gr,Math.max(st.reverse?ratioR*.35:ratio(G),redW*.97*R/Math.max(Math.abs(st.w),.1))); // reverse too: no speed cap from the gear (it only stops pulling past ~130 km/h)
  const JE=(C.engineInertia*grE*grE+C.wheelInertia)/(R*R);
  const clutch=!hand&&st.cut<=0,Jnow0=clutch?JE:Jfree,slipAngR0=Math.atan(alp);
  let rpmNow=Math.abs(st.w)/R*grE*30/Math.PI;
  let Fdrive=0;
  if(clutch){
   if(throttle){
    const x=Math.max(rpmNow,C.idleRpm*1.4)/C.redlineRpm;
    // The low-gear punch pushes while the car roughly faces its way (full below 30 deg of slide, gone by 60 deg), so it drives
    // you out of a drift but does not spin the tyres up mid-save.
    const faceF=lim((60-Math.abs(slipAngR0)/D)/30,0,1);
    Fdrive=dir*peakT*torqueShape(x)*grE/R*crash*(1+(lowGearMul-1)*faceF);
    // Traction help: with the steering straight and the rear not sliding (clean launches), or once the steering keys have
    // been let go for releaseGripDelay s (a tap is not a release), hold the wheelspin at the tyre's peak: the rear hooks
    // up and the car drives where it is facing (owner 2026-11-29).
    if(Math.abs(st.steer)<.05&&Math.abs(slipAngR0)<C.tractionSlipDeg*D&&!st.reverse){const wT=u+kPeak*.9*Math.max(Math.abs(u),vMin);Fdrive=Math.min(Fdrive,Math.max(0,Frx+Jnow0*(Math.max(0,st.ax)*(1+kPeak*.9)+(wT-st.w)/.03)));} // feed-forward of the car's own acceleration, so the wheel keeps up with its target slip (owner 2026-11-30: launches were stuck at a tenth of the tyre's grip)
    // Drift exit (owner 2026-11-30): at low speed, with the car mostly facing its way (rear slide under exitAngle) and
    // the keys not steering into the slide, the wheelspin is eased back towards the tyre's peak, like smooth traction
    // control: the rear hooks up, the slide fades away and the power goes into accelerating. Gradual in angle and speed.
    else if(!st.reverse&&DRIFT.driftExit>0){
     const aR=Math.abs(slipAngR0)/D,into=st.steer*slipAngR0<0?Math.abs(st.steer):0;
     const e=DRIFT.driftExit*lim((DRIFT.exitAngle-aR)/(DRIFT.exitAngle*.5),0,1)*(st.gear<=2||Math.abs(st.steer)<.05?1:lim((140-kmh)/60,0,1))*(1-into); // in 1st/2nd at any speed: the low gears drive the car forward along its nose (owner 2026-11-30)
     if(e>0){const wT=u+kPeak*.9*Math.max(Math.abs(u),vMin),cap=Math.max(0,Frx+Jnow0*(wT-st.w)/.1);if(cap<Fdrive)Fdrive+=(cap-Fdrive)*Math.min(1,e);}
    }
   }else if(u*dir>1){Fdrive=-dir*C.engineBrakeNm*(rpmNow/C.redlineRpm)*grE/R;}
  }
  const Jnow=clutch?JE:Jfree;
  let w=st.w+(Fdrive-Frx)/Jnow*h;
  // Clutch out (handbrake, shift): the engine is not holding the wheels.
  let rearBrake=0;
  if(brakePedal)rearBrake+=C.brakeForce*(1-C.brakeFront);
  if(hand)rearBrake+=C.handbrakeForce;
  if(rearBrake){const dw=rearBrake/Jnow*h;if(Math.abs(w)<=dw)w=0;else w-=Math.sign(w)*dw;brakeAny=1;}
  // Engine speed limits the wheel speed in gear (rev limiter / idle with the clutch in).
  // Past the selected gear's top the wheels may spin up to 35% over road speed (the limiter still tames wheelspin).
  if(clutch){const wMax=Math.min(redW*1.01*R/grE,Math.max(redW*1.01*R/gr,Math.abs(u)*1.35+3));if(Math.abs(w)>wMax)w=Math.sign(w)*Math.max(wMax,Math.abs(w)-C.overRevDecel*h);}
  st.w=w;
  // ---- Body ----
  const Fx=Ffx+Frx,Fy=Ffy+Fry;
  // Tyre scrub: a car sliding sideways loses speed: scrubG x g x 1.5 sin^2(body slip angle) at 100 km/h (owner 2026-11-30:
  // only the sideways share drains speed, so a shallow slide still accelerates), growing with speed, so
  // fast drifts scrub hard and drifts settle around the speeds in the reference clip (owner: drifting slows the car).
  const dragF=C.drag*speed*speed+(speed>.05?C.rolling*(offroad?3:1):0)+(!throttle&&speed>.05?C.driveline*Math.min(1,speed/3):0)+(speed>1?m*g*C.scrubG*DRIFT.speedLoss*1.5*(v/speed)*(v/speed)*speed/27.78:0);
  let ax=Fx/m,ay=Fy/m;
  if(speed>1e-6){ax-=dragF/m*u/speed;ay-=dragF/m*v/speed;}
  st.ax+=(ax-st.ax)*(1-Math.exp(-h/C.loadLag));
  const tq=a*Ffy-b*Fry;
  vx+=(fx*ax+rx*ay)*h;vz+=(fz*ax+rz*ay)*h;
  r+=tq/DRIFT.yawInertia*h;
  // Rotation damping (angular drag, as in Unity-based drift games): resists how fast the car spins, never its angle.
  // It works from dampFrom deg of slide (full strength 20 deg later).
  // Not in reverse gear, so J-turns can swing round freely.
  {const fw=vx*Math.sin(yaw)-vz*Math.cos(yaw),lat=vx*Math.cos(yaw)+vz*Math.sin(yaw),sl=st.reverse?0:Math.abs(Math.atan2(lat,Math.abs(fw)<.5?.5*Math.sign(fw||1):fw))/D;
   r*=Math.exp(-DRIFT.yawDamping*lim((sl-DRIFT.dampFrom)/20,0,1)*h);}
  // Deep-angle rotation control: past 70 deg (full from 100 deg) the keys set how fast the car rotates, smoothly:
  // right key = clockwise, left = anticlockwise, at up to deepRotRate deg/s; no key = the rotation eases to a stop and
  // the car holds its angle. So a drift can be taken past 90, 180, or all the way round, and brought back by hand.
  {const w=lim((bodySl-70)/30,0,1)*lim((speed-3)/3,0,1);if(w>0){const rT=st.steer*DRIFT.deepRotRate*D;r+=(rT-r)*(1-Math.exp(-DRIFT.deepRotResp*h))*w;}
   // Drift steering (owner 2026-11-30: left/right turned too slowly mid-drift; the usual arcade-drift approach): while a
   // key is pressed in a drift (body slide from 10 deg, full from 25 deg, up to 70 deg where the deep control takes over),
   // the key also rotates the car relative to its direction of travel, towards driftSteerRate deg/s. Hands off, nothing
   // is added: the driver still holds the drift. Smooth (driftSteerResp), so it never snaps.
   const th=Math.atan2(vx,-vz),pathRate=st.pth===undefined?r:Math.atan2(Math.sin(th-st.pth),Math.cos(th-st.pth))/h;st.pth=th;
   const wd=lim((bodySl-10)/15,0,1)*(1-w)*lim((speed-4)/4,0,1)*Math.min(1,Math.abs(st.steer));
   if(wd>0){const rT=pathRate+st.steer*DRIFT.driftSteerRate*D;r+=(rT-r)*(1-Math.exp(-DRIFT.driftSteerResp*h))*wd;}
   // Let go of the steering (owner 2026-11-30): the car stops rotating and keeps facing where it points; the rear then
   // hooks up (drift exit help) and the car drives off that way, instead of swinging back to its old direction of travel.
   // Only once the keys have been off for ~0.1 s, so the gaps between quick taps are not braked.
   const hands=(1-Math.min(1,Math.abs(st.steer)/.3))*lim(((st.relT||0)-.06)/.08,0,1);
   if(hands>0&&!st.reverse&&speed>3&&bodySl>1)r*=Math.exp(-DRIFT.releaseHold*hands*lim((bodySl-1)/4,0,1)*h);}
  // Gentle stop: below the rolling threshold with nothing pressed the car stays put.
  yaw+=r*h;
  // Drift carve (owner 2026-11-30: a drift should already carry the car round the turn, not slide it sideways until it
  // slows down): while sliding (body slide from 4 deg, full from 15 deg, fading out past 90 deg), the direction of
  // travel swings towards the nose at driftCarve x the slide angle per second. Speed is kept (it is a rotation).
  if(!st.reverse&&DRIFT.driftCarve>0){const f2x=Math.sin(yaw),f2z=-Math.cos(yaw),r2x=Math.cos(yaw),r2z=Math.sin(yaw),uu=vx*f2x+vz*f2z,vv=vx*r2x+vz*r2z,sp=Math.hypot(uu,vv);
   if(sp>4){const be=Math.atan2(vv,uu),ab=Math.abs(be),wC=lim((ab/D-4)/11,0,1)*lim((120-ab/D)/30,0,1)*lim((sp-4)/4,0,1);
    if(wC>0){const nb=be-Math.sign(be)*Math.min(ab,DRIFT.driftCarve*Math.min(ab,Math.PI/2)*wC*h),nu=sp*Math.cos(nb),nv=sp*Math.sin(nb);vx=f2x*nu+r2x*nv;vz=f2z*nu+r2z*nv;}}}
  rearLong=Frx;rearLat=Fry;frontLat=Fyw;slipAngR=Math.atan(alp);kappa=kap;driveF=Fdrive;
 }
 st.cut=Math.max(0,st.cut-dt);st.paddleUp=Math.max(0,(st.paddleUp||0)-dt);st.paddleDown=Math.max(0,(st.paddleDown||0)-dt);st.settle=Math.max(0,(st.settle||0)-dt);
 fx=Math.sin(yaw);fz=-Math.cos(yaw);rx=Math.cos(yaw);rz=Math.sin(yaw);
 u=vx*fx+vz*fz;let v=vx*rx+vz*rz;
 // Off-road speed limit (game rule) and the top speed.
 {const sp=Math.hypot(u,v);let n=sp;if(offroad&&n*3.6>C.offroadMaxKmh)n=Math.max(C.offroadMaxKmh/3.6,n-C.offroadDecelKmhS/3.6*dt);n=Math.min(n,C.maxSpeedKmh/3.6);if(sp>0&&n<sp){u*=n/sp;v*=n/sp;}}
 if(!up&&!down&&Math.hypot(u,v)<C.stopSpeed&&Math.abs(r)<.3){u=0;v=0;r=0;st.w=0;}
 if(!up&&!down&&Math.hypot(u,v)<C.stopSpeed*2&&Math.abs(st.w)<C.stopSpeed*2&&Math.abs(r)<.05){u=0;v=0;r=0;st.w=0;}
 const rpmRaw=Math.abs(st.w)/R*gr*30/Math.PI;
 st.rpm+=(lim(rpmRaw,C.idleRpm,C.redlineRpm*1.01)-st.rpm)*(1-Math.exp(-dt*20));
 car.yaw=yaw;car.yawRate=r;
 car.vx=(fx*u+rx*v)/U;car.vz=(fz*u+rz*v)/U;
 const speed=Math.hypot(u,v),kmhOut=speed*3.6,slip=Math.atan2(v,Math.max(Math.abs(u),.1));
 st.slipR=slipAngR;st.slipLong=kappa;
 car.steerAngle=lim(delta,-.75,.75);
 const sliding=kmhOut>8&&(Math.abs(slipAngR)>8*D||Math.abs(kappa)>C.skidLong);
 S.driftActive=u>0&&kmhOut>C.driftScoreKmh&&Math.abs(slip/D)>C.driftScoreDeg;
  st.pvx=car.vx;st.pvz=car.vz;
 const gear=st.reverse?'R':kmhOut<1&&!up&&!down?'N':String(st.gear);
 return {fwd:u/U,side:v/U,throttle,brake:brakePedal,handbrake:hand,steer:st.steer,skid:sliding||S.driftActive,gear,gearNumber:st.gear,rpm:Math.round(st.rpm),shifted,grip:1-lim(Math.abs(kappa)/1.5+Math.abs(slipAngR)/(40*D),0,1),kmh:kmhOut,drifting:S.driftActive,wheelKmh:st.w*3.6,slipDeg:slip/D};
}

// After a wall hit the driven wheels cannot keep spinning faster than the car now moves.
function carAfterHit(S){const st=S.drive;if(!st)return;const sp=Math.hypot(S.car.vx,S.car.vz)*DRIVE_UNIT;st.w=Math.min(Math.abs(st.w),sp)*Math.sign(st.w||1);st.pvx=S.car.vx;st.pvz=S.car.vz;}
export {CAR_DRIVE,DRIFT,DRIFT_DEFAULTS,DRIVE_UNIT,carDriveStep,carAfterHit};
