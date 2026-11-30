// Slip Angle car model: a tyre-force simulation (two axles, combined-slip tyres, driven rear wheels, engine and
// 6-speed gearbox, self-aligning steering). Started as a port of Drift Network's carDriveStep (test/make-physics.mjs),
// then retuned for Slip Angle (2026-11-29, owner: sharper turn-in, easier drift starts, more counter-steer authority,
// instant shifts, a manual gear that holds). Tune with test/feel.mjs; re-running make-physics.mjs would undo the retune.
// World frame: metres, forward = (sin yaw, -cos yaw) on x/z. carDriveStep updates the velocity and yaw only; the caller
// then moves the car (x += vx*dt) and resolves collisions, calling carAfterHit when it hit something.
const CRASH_SLOW_ACCEL=.5;
const CAR_DRIVE={
 // Body (SI)
 mass:1300,yawInertia:604.3,cgToFront:1.5548,cgToRear:1.43,cgHeight:.498,loadLag:.06,
 // Tyres
 muFront:1.3793,muRear:1.3999,slipPeakDeg:2.962,slipPeakLong:.068387,slideFront:.98592,slideRear:.69822,slideFall:4.8463,lowSpeedSlip:3,
 // Engine and transmission (gearTopKmh = road speed at the redline in each gear, rear wheels not slipping)
 powerKw:324.28,idleRpm:900,redlineRpm:7600,shiftUpRpm:7250,shiftDownRpm:2981.8,downshiftLandRpm:6200,manualHoldUpRpm:7550,manualHoldDownRpm:1400,
 gearTopKmh:[72,98,127,163,200,250],overRevDecel:17.307,reverseTopKmh:45,shiftTime:.05,engineInertia:.25767,wheelInertia:3.9201,wheelRadius:.33,
 engineBrakeNm:37.268,upshiftRoadShare:.83873,driveline:923.09,
 // Brakes and resistance
 brakeForce:15500,brakeFront:.66,handbrakeForce:9868.1,drag:.72,rolling:180,stopSpeed:.3,maxSpeedKmh:250,
 // Steering (lock in degrees: at rest, at 100 km/h, at 200 km/h; selfAlign = how much the wheels follow the slide)
 releaseGripDelay:.14002,wheelRateDeg:421.51,scrubG:.44542,manualHoldTime:3,lockLowDeg:24.012,lockMidDeg:6,lockHighDeg:8.0507,maxLockDeg:47.748,slideLock:0,steerCurve:1.0972,steerRate:13,steerReturn:9.395,selfAlign:.96616,
 // Off-road and the skid/drift flags (smoke, sound, remote players)
 offroadGrip:.72,tractionSlipDeg:5.2188,offroadMaxKmh:70,offroadDecelKmhS:35,driftScoreDeg:10,driftScoreKmh:25,skidLong:.25,
};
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
 {const t=steerIn;if(t&&st.steer&&Math.sign(t)!==Math.sign(st.steer))st.steer=0;const rate=t?C.steerRate:C.steerReturn,d=t-st.steer;st.steer+=Math.sign(d)*Math.min(Math.abs(d),rate*dt);}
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
 const throttle=(st.reverse?down:up)?1:0;
 const brakePedal=(st.reverse?up:down)?1:0;
 // ---- Transmission ----
 let shifted=0;
 const rpmOf=(gi,w)=>Math.abs(w)/R*ratio(gi)*30/Math.PI;
 // Automatic gearbox with paddles (owner 2026-11-29): it shifts by itself on road speed; LEFT SHIFT / LEFT CTRL override it
 // and the driver's gear is kept for manualHoldTime seconds after the last paddle press (revs bounce on the limiter),
 // then the automatic takes over again.
 const shiftTo=(gi,manual,upAuto)=>{st.gear=gi;st.cut=C.shiftTime;st.hold=manual?C.manualHoldTime:0;st.settle=upAuto?1:0;};
 const roadSpeed=Math.hypot(u,vx*rx+vz*rz);
 if(st.reverse){st.gear=1;st.hold=0;}
 else{
  // Paddle shifts are never refused (owner): a downshift that over-revs the engine pulls the rear wheels down to the
  // limiter over a short moment (overRevDecel), turning wheelspin into revs and grip.
  if(input.shift>0&&st.gear<G){shiftTo(st.gear+1,true);shifted=1;st.stopT=0;}
  else if(input.shift<0&&st.gear>1){shiftTo(st.gear-1,true);shifted=-1;st.stopT=0;}
  if(!shifted&&st.cut<=0){
   // The automatic shifts on road speed (a drift scrubbing speed shifts down, wheelspin alone does not shift up).
   const manual=st.hold>0,rpm=rpmOf(st.gear,st.w),upAt=manual?C.manualHoldUpRpm:C.shiftUpRpm,downAt=manual?C.manualHoldDownRpm:C.shiftDownRpm;
   const rpmD=rpmOf(st.gear,roadSpeed);
   if(!manual&&throttle&&rpm>upAt&&rpmOf(st.gear,roadSpeed)>upAt*C.upshiftRoadShare&&st.gear<G)shiftTo(st.gear+1,false,true);
   else if(!(st.settle>0)&&rpmD<downAt&&st.gear>1&&rpmOf(st.gear-1,roadSpeed)<C.downshiftLandRpm)shiftTo(st.gear-1,false);
  }
  if(Math.abs(u)<.5&&Math.abs(st.w)<.5&&!throttle){st.stopT=(st.stopT||0)+dt;if(!(st.hold>0)||st.stopT>1.5){st.gear=1;st.hold=0;}}else st.stopT=0;
 }
 const gr=st.reverse?ratioR:ratio(st.gear);
 // Torque curve (fraction of peak torque by RPM fraction), peak power ~ 82% of the redline.
 const torqueShape=x=>x>=1?0:lim(.62+.95*x-.78*x*x,0,1);
 const peakPowerX=.82,peakT=C.powerKw*1000/(peakPowerX*redW*torqueShape(peakPowerX)); // N m at the crank
 const J=(C.engineInertia*gr*gr+C.wheelInertia)/(R*R); // rear wheels + engine as an equivalent mass at the tyre (clutch in)
 const Jfree=C.wheelInertia/(R*R);
 const h=dt/DRIVE_SUBSTEPS;
 const vMin=C.lowSpeedSlip,tanPeak=Math.tan(C.slipPeakDeg*D),kPeak=C.slipPeakLong;
 const curve=(s,k)=>s<1?s*(2-s):k+(1-k)*Math.exp(-(s-1)*C.slideFall);
 let Fzf=m*g*b/L,Fzr=m*g*a/L,driveF=0,rearLong=0,rearLat=0,frontLat=0,delta=0,slipAngR=0,kappa=0,brakeAny=0;
 const dir=st.reverse?-1:1;
 for(let i=0;i<DRIVE_SUBSTEPS;i++){
  fx=Math.sin(yaw);fz=-Math.cos(yaw);rx=Math.cos(yaw);rz=Math.sin(yaw);
  u=vx*fx+vz*fz;let v=vx*rx+vz*rz;
  const speed=Math.hypot(u,v);
  // Loads with longitudinal weight transfer (lagged acceleration).
  const dz=m*st.ax*C.cgHeight/L;
  Fzf=Math.max(m*g*.12,m*g*b/L-dz);Fzr=Math.max(m*g*.12,m*g*a/L+dz);
  // Steering angle: the driver's lock (shrinking with speed) plus the wheels following the rear's direction of travel.
  const kmh=speed*3.6,vr=v-b*r,betaR=u>.5?Math.atan2(vr,u):0,alignW=lim((Math.abs(u)-2)/4,0,1);
  let lock=(kmh<100?C.lockLowDeg+(C.lockMidDeg-C.lockLowDeg)*kmh/100:C.lockMidDeg+(Math.min(C.lockHighDeg,C.lockMidDeg)-C.lockMidDeg)*Math.min(1,(kmh-100)/100))*D;
  lock+=(C.maxLockDeg*D-lock)*C.slideLock*lim((Math.abs(betaR)/D-4)/30,0,1);
  // Front wheel angle: the keys turn the wheels (lock opens towards full opposite lock the further the car slides, so a
  // drift can be counter-steered), plus the caster pull towards the rear's direction of travel; the wheels then turn
  // at a limited rate like a steering rack (wheelRateDeg per second). Every tyre force comes from this real angle.
  const sIn=Math.sign(st.steer)*Math.pow(Math.abs(st.steer),C.steerCurve||1),caster=C.selfAlign*alignW*betaR;
  const target=lim(sIn*lock+caster,-C.maxLockDeg*D,C.maxLockDeg*D),maxStep=C.wheelRateDeg*D*h;
  st.delta=st.delta===undefined?target:st.delta+lim(target-st.delta,-maxStep,maxStep);
  delta=st.delta;
  // ---- Front axle (free rolling, brakes) ----
  const vfl=v+a*r,cd=Math.cos(delta),sd=Math.sin(delta);
  const vxw=u*cd+vfl*sd,vyw=-u*sd+vfl*cd;
  const sy=(vyw/Math.max(Math.abs(vxw),vMin))/tanPeak,muF=C.muFront*gripMul*Fzf;
  let Fyw=-muF*curve(Math.min(Math.abs(sy),40),C.slideFront)*Math.sign(sy);
  let Fxw=0;
  if(brakePedal&&Math.abs(vxw)>.05){const want=C.brakeForce*C.brakeFront,room=Math.sqrt(Math.max(0,muF*muF-Fyw*Fyw));Fxw=-Math.sign(vxw)*Math.min(want,Math.max(room,muF*.35))*lim(Math.abs(vxw)/.6,0,1);const tot=Math.hypot(Fxw,Fyw);if(tot>muF){Fxw*=muF/tot;Fyw*=muF/tot;}brakeAny=1;}
  const Ffx=Fxw*cd-Fyw*sd,Ffy=Fxw*sd+Fyw*cd;
  // ---- Rear axle (driven, braked, handbrake) ----
  const kap=(st.w-u)/Math.max(Math.abs(u),vMin),alp=vr/Math.max(Math.abs(u),vMin);
  const sx=kap/kPeak,syr=alp/tanPeak,s=Math.hypot(sx,syr),muR=C.muRear*gripMul*Fzr;
  let Frx=0,Fry=0;if(s>1e-9){const F=muR*curve(Math.min(s,40),C.slideRear);Frx=F*sx/s;Fry=-F*syr/s;}
  // ---- Engine -> rear wheels ----
  const clutch=!hand&&st.cut<=0,Jnow0=clutch?J:Jfree,slipAngR0=Math.atan(alp);
  let rpmNow=Math.abs(st.w)/R*gr*30/Math.PI;
  let Fdrive=0;
  if(clutch){
   if(throttle){
    const x=Math.max(rpmNow,C.idleRpm*1.4)/C.redlineRpm;
    Fdrive=dir*peakT*torqueShape(x)*gr/R*crash;
    // Traction help: with the steering straight and the rear not sliding (clean launches), or once the steering keys have
    // been let go for releaseGripDelay s (a tap is not a release), hold the wheelspin at the tyre's peak: the rear hooks
    // up and the car drives where it is facing (owner 2026-11-29).
    if(Math.abs(st.steer)<.05&&(Math.abs(slipAngR0)<C.tractionSlipDeg*D||st.relT>C.releaseGripDelay)&&!st.reverse){const wT=u+kPeak*.9*Math.max(Math.abs(u),vMin);Fdrive=Math.min(Fdrive,Math.max(0,Frx+Jnow0*(wT-st.w)/.03));}
   }else if(u*dir>1){Fdrive=-dir*C.engineBrakeNm*(rpmNow/C.redlineRpm)*gr/R;}
  }
  const Jnow=clutch?J:Jfree;
  let w=st.w+(Fdrive-Frx)/Jnow*h;
  // Clutch out (handbrake, shift): the engine is not holding the wheels.
  let rearBrake=0;
  if(brakePedal)rearBrake+=C.brakeForce*(1-C.brakeFront);
  if(hand)rearBrake+=C.handbrakeForce;
  if(rearBrake){const dw=rearBrake/Jnow*h;if(Math.abs(w)<=dw)w=0;else w-=Math.sign(w)*dw;brakeAny=1;}
  // Engine speed limits the wheel speed in gear (rev limiter / idle with the clutch in).
  if(clutch){const wMax=redW*1.01*R/gr;if(Math.abs(w)>wMax)w=Math.sign(w)*Math.max(wMax,Math.abs(w)-C.overRevDecel*h);}
  st.w=w;
  // ---- Body ----
  const Fx=Ffx+Frx,Fy=Ffy+Fry;
  // Tyre scrub: a car sliding sideways loses speed: scrubG x g x sin(body slip angle) at 100 km/h, growing with speed, so
  // fast drifts scrub hard and drifts settle around the speeds in the reference clip (owner: drifting slows the car).
  const dragF=C.drag*speed*speed+(speed>.05?C.rolling*(offroad?3:1):0)+(!throttle&&speed>.05?C.driveline*Math.min(1,speed/3):0)+(speed>1?m*g*C.scrubG*Math.abs(v)/speed*speed/27.78:0);
  let ax=Fx/m,ay=Fy/m;
  if(speed>1e-6){ax-=dragF/m*u/speed;ay-=dragF/m*v/speed;}
  st.ax+=(ax-st.ax)*(1-Math.exp(-h/C.loadLag));
  const tq=a*Ffy-b*Fry;
  vx+=(fx*ax+rx*ay)*h;vz+=(fz*ax+rz*ay)*h;
  r+=tq/C.yawInertia*h;
  // Gentle stop: below the rolling threshold with nothing pressed the car stays put.
  yaw+=r*h;
  rearLong=Frx;rearLat=Fry;frontLat=Fyw;slipAngR=Math.atan(alp);kappa=kap;driveF=Fdrive;
 }
 st.cut=Math.max(0,st.cut-dt);st.hold=Math.max(0,(st.hold||0)-dt);st.settle=Math.max(0,(st.settle||0)-dt);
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
 return {fwd:u/U,side:v/U,throttle,brake:brakePedal,handbrake:hand,steer:st.steer,skid:sliding||S.driftActive,gear,gearNumber:st.gear,manual:st.hold>0,rpm:Math.round(st.rpm),shifted,grip:1-lim(Math.abs(kappa)/1.5+Math.abs(slipAngR)/(40*D),0,1),kmh:kmhOut,drifting:S.driftActive,wheelKmh:st.w*3.6,slipDeg:slip/D};
}

// After a wall hit the driven wheels cannot keep spinning faster than the car now moves.
function carAfterHit(S){const st=S.drive;if(!st)return;const sp=Math.hypot(S.car.vx,S.car.vz)*DRIVE_UNIT;st.w=Math.min(Math.abs(st.w),sp)*Math.sign(st.w||1);st.pvx=S.car.vx;st.pvz=S.car.vz;}
export {CAR_DRIVE,DRIVE_UNIT,carDriveStep,carAfterHit};
