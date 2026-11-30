// Handling checks for the car model at Slip Angle's scale (1 world unit = 1 m), against the reference-footage targets
// the model was tuned to: acceleration per gear, power-overs that hold an angle, handbrake entries, catches, no spins
// from ordinary inputs.
import {carDriveStep} from '../src/physics.js';
const world={reducedSpeedSurfaceAt:()=>false};
const dt=1/60,D=180/Math.PI;
const mk=()=>({car:{x:0,z:0,yaw:0,vx:0,vz:0,yawRate:0,steerAngle:0},crashSlow:0});
const kmh=S=>Math.hypot(S.car.vx,S.car.vz)*3.6;
const slip=S=>{if(kmh(S)<3)return 0;const d=Math.atan2(S.car.vx,-S.car.vz);return Math.atan2(Math.sin(S.car.yaw-d),Math.cos(S.car.yaw-d))*D;};
let last;const step=(S,i)=>{last=carDriveStep(S,i,world,dt);S.car.x+=S.car.vx*dt;S.car.z+=S.car.vz*dt;S.drive.pvx=S.car.vx;S.drive.pvz=S.car.vz;return last;};
const run=(S,s,i)=>{for(let k=0;k<Math.round(s*60);k++)step(S,i);};
const at=v=>{const S=mk();for(let t=0;kmh(S)<v&&t<3000;t++)step(S,{up:true});return S;};
let fail=0;const check=(c,m)=>{console.log((c?'ok   ':'FAIL ')+m);if(!c)fail++;};

{const S=mk();let t64=0,t120=0,t188=0;for(let k=0;k<60*20;k++){step(S,{up:true});const v=kmh(S);if(!t64&&v>=64)t64=k*dt;if(!t120&&v>=120)t120=k*dt;if(!t188&&v>=188)t188=k*dt;}
 check(t64>2&&t64<3.5,`0-64 km/h in ${t64.toFixed(2)} s`);check(t120-t64>2.2&&t120-t64<3.6,`64-120 in ${(t120-t64).toFixed(2)} s (clip ~3)`);check(t188-t120>4.5&&t188-t120<8,`120-188 in ${(t188-t120).toFixed(2)} s (clip ~7)`);
 check(kmh(S)>230,`top speed ${kmh(S).toFixed(0)} km/h`);}
{const S=at(60);let mx=0;for(let k=0;k<60*2;k++){step(S,{up:true,right:true});mx=Math.max(mx,Math.abs(slip(S)));}check(mx>20&&mx<110,`power-over from 60: ${mx.toFixed(0)} deg after 2 s of full lock, no spin (held longer it becomes a donut)`);}
{const S=at(110);run(S,.35,{up:true,right:true,handbrake:true});const a=Math.abs(slip(S));run(S,1.2,{up:true,right:true});check(a>8&&Math.abs(slip(S))>15,`handbrake entry at 110: ${a.toFixed(0)} deg, held ${Math.abs(slip(S)).toFixed(0)} deg at ${kmh(S).toFixed(0)} km/h`);
 for(let k=0;k<30;k++)step(S,{up:true,left:true});const a1=slip(S);for(let k=0;k<30;k++)step(S,{up:true,left:true});const a2=slip(S);
 check(a1>15,`held counter-steer steadies the drift (still ${a1.toFixed(0)} deg after 0.5 s)`);check(a2>-10&&a2<40,`held counter-steer evens it out, never throws it the other way (${a2.toFixed(0)} deg after 1 s)`);}
{const S=at(110);run(S,.35,{up:true,right:true,handbrake:true});run(S,.8,{up:true,right:true});const y0=S.car.yaw,a0=slip(S);run(S,1,{up:true});check(Math.abs(S.car.yaw-y0)*57.3<20&&Math.abs(slip(S))<25,`letting go with gas: the car keeps facing the same way and drives that way (${(Math.abs(S.car.yaw-y0)*57.3).toFixed(0)} deg turn, slide ${slip(S).toFixed(0)} deg after 1 s)`);}
{const S=at(150);let g=last.gearNumber;while(g<5)g=step(S,{up:true,shift:1}).gearNumber;step(S,{up:true,shift:-1});step(S,{up:true,shift:-1});step(S,{up:true,shift:-1});check(last.gearNumber===2,`shifts are never refused: 5th -> 2nd at 150 km/h (now ${last.gear})`);}
{const S=at(90);const g0=last.gearNumber;step(S,{up:true,shift:-1});const g1=last.gearNumber;run(S,4,{up:true});check(g1===g0-1&&last.gearNumber>g1,`paddles override the automatic, which takes over again (${g0} -> ${g1} -> ${last.gear} after 4 s)`);}
{const S=at(140);run(S,.3,{up:true,right:true,handbrake:true});run(S,1.7,{up:true,right:k=>0});check(kmh(S)<120,`a drift scrubs speed (140 -> ${kmh(S).toFixed(0)} km/h in 2 s)`);}
{const S=at(100);let mx=0;for(let k=0;k<30;k++){step(S,{right:true});mx=Math.max(mx,Math.abs(slip(S)));}check(mx>4&&mx<16,`full steer at 100 km/h breaks the rear loose (${mx.toFixed(1)} deg in 0.5 s)`);}
{const S=at(40);let mx=0;for(let k=0;k<90;k++){step(S,{right:true,up:kmh(S)<40});mx=Math.max(mx,Math.abs(slip(S)));}check(mx<10,`steering at 40 km/h grips (max ${mx.toFixed(1)} deg)`);}
{const S=at(80);run(S,.6,{up:true,right:true,handbrake:true});run(S,30,{});check(kmh(S)<1,`car comes to rest after a slide (${kmh(S).toFixed(2)} km/h)`);}
{const S=mk();run(S,2,{down:true});check(last.gear==='R'&&kmh(S)>10,`reverse: ${kmh(S).toFixed(0)} km/h in ${last.gear}`);}
process.exit(fail?1:0);
