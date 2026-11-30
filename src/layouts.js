// Map layouts as plain data (no rendering), shared by the game and the Node checks in test/.
// World frame: metres on x/z, y up; a car with yaw y faces (sin y, -cos y).
import {World} from './world.js';

export const yawOf=(fx,fz)=>Math.atan2(fx,-fz);
function rng(seed){let s=seed>>>0||1;return()=>((s=Math.imul(s^(s>>>15),2246822507)^Math.imul(s^(s>>>13),3266489909),(s>>>0)/4294967296));}

// Closed centripetal Catmull-Rom through control points, resampled every `step` metres.
export function closedSpline(ctrl,step=2){
 const n=ctrl.length,dense=[];
 for(let i=0;i<n;i++){
  const p0=ctrl[(i-1+n)%n],p1=ctrl[i],p2=ctrl[(i+1)%n],p3=ctrl[(i+2)%n];
  const tj=(a,b,t)=>t+Math.pow(Math.hypot(b[0]-a[0],b[1]-a[1]),.5);
  const t0=0,t1=tj(p0,p1,t0),t2=tj(p1,p2,t1),t3=tj(p2,p3,t2);
  const seg=Math.max(8,Math.ceil(Math.hypot(p2[0]-p1[0],p2[1]-p1[1])/1));
  for(let k=0;k<seg;k++){
   const t=t1+(t2-t1)*k/seg,L=(a,b,ta,tb)=>[0,1].map(j=>(tb-t)/(tb-ta)*a[j]+(t-ta)/(tb-ta)*b[j]);
   const A1=L(p0,p1,t0,t1),A2=L(p1,p2,t1,t2),A3=L(p2,p3,t2,t3),B1=L(A1,A2,t0,t2),B2=L(A2,A3,t1,t3);
   dense.push(L(B1,B2,t1,t2));
  }
 }
 // Uniform resampling by arc length.
 const out=[];let acc=0;out.push(dense[0]);
 for(let i=1;i<=dense.length;i++){
  let a=dense[i-1];const b=dense[i%dense.length];let d=Math.hypot(b[0]-a[0],b[1]-a[1]);
  while(acc+d>=step){const t=(step-acc)/d;a=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];out.push(a);d=Math.hypot(b[0]-a[0],b[1]-a[1]);acc=0;}
  acc+=d;
 }
 if(Math.hypot(out[out.length-1][0]-out[0][0],out[out.length-1][1]-out[0][1])<step*.5)out.pop();
 return out;
}
// Per-sample frame: forward (fx,fz), right (rx,rz) and signed curvature (1/m, > 0 bends right).
export function frames(pts){
 const n=pts.length;
 return pts.map((p,i)=>{
  const a=pts[(i-1+n)%n],b=pts[(i+1)%n];let fx=b[0]-a[0],fz=b[1]-a[1];const l=Math.hypot(fx,fz);fx/=l;fz/=l;
  const ax=p[0]-a[0],az=p[1]-a[1],bx=b[0]-p[0],bz=b[1]-p[1];
  const cross=ax*bz-az*bx,turn=Math.atan2(cross,ax*bx+az*bz);
  return {x:p[0],z:p[1],fx,fz,rx:-fz,rz:fx,k:turn/(l*.5)};
 });
}
const offset=(F,d)=>F.map(f=>[f.x+f.rx*d,f.z+f.rz*d]);

// ---------------------------------------------------------------- Ridgeback Raceway (hill circuit)
export function circuitLayout(){
 const ctrl=[[-300,200],[-60,200],[180,200],[300,185],[372,128],[370,50],[310,8],[235,-20],[205,-80],[238,-138],[312,-178],[340,-250],[300,-318],[215,-322],
  [160,-262],[110,-190],[35,-168],[-30,-212],[-115,-262],[-215,-258],[-290,-200],[-288,-120],[-205,-75],[-178,-8],[-235,52],[-330,72],[-400,120],[-390,182]];
 const pts=closedSpline(ctrl,2),F=frames(pts);
 // Rotate the samples so index 0 is the start/finish line on the main straight.
 let s0=0,best=1e9;F.forEach((f,i)=>{const d=Math.hypot(f.x+150,f.z-200);if(d<best){best=d;s0=i;}});
 const C=F.slice(s0).concat(F.slice(0,s0));
 const halfW=7,kerbW=1.3,railOff=17;
 // Smoothed curvature -> kerbs on corners tighter than 140 m.
 const k=C.map((_,i)=>{let s=0;for(let j=-6;j<=6;j++)s+=C[(i+j+C.length)%C.length].k;return s/13;});
 C.forEach((f,i)=>{f.ks=k[i];f.kerb=Math.abs(k[i])>1/140;});
 const world=new World();
 world.addPolyline(offset(C,-railOff),true,'rail');
 world.addPolyline(offset(C,railOff),true,'rail');
 world.addPath(C);
 world.offroadAt=(x,z)=>world.pathDistance(x,z)>halfW+kerbW;
 const sp=C[C.length-40];
 return {id:'circuit',name:'Ridgeback Raceway',kind:'circuit',center:C,halfW,kerbW,railOff,world,
  spawn:{x:sp.x,z:sp.z,yaw:yawOf(sp.fx,sp.fz)},length:C.length*2,
  resetAt(x,z){const n=world.pathNearest(x,z);const f=C[n.i];return {x:f.x,z:f.z,yaw:yawOf(f.fx,f.fz)};}};
}

// ---------------------------------------------------------------- Harbor District (city + expressway)
export function cityLayout(){
 const B=80,W=18,N=6,half=(N*B+(N+1)*W)/2,roads=[...Array(N+1)].map((_,i)=>-half+W/2+i*(B+W));
 const EX=430,ER=140,EW=12,BAR=13.5; // expressway: rounded square half-size, corner radius, half width, barrier offset
 const sd=(x,z)=>{const qx=Math.abs(x)-(EX-ER),qz=Math.abs(z)-(EX-ER);return Math.hypot(Math.max(qx,0),Math.max(qz,0))+Math.min(Math.max(qx,qz),0)-ER;};
 const R=rng(9137),blocks=[];
 const kinds={};[[1,1],[4,2],[2,4],[0,5]].forEach(([i,j])=>kinds[i+','+j]='park');[[3,3],[0,0],[5,1],[2,2],[5,5]].forEach(([i,j])=>kinds[i+','+j]='lot');
 for(let i=0;i<N;i++)for(let j=0;j<N;j++){
  const x0=roads[i]+W/2,x1=roads[i+1]-W/2,z0=roads[j]+W/2,z1=roads[j+1]-W/2,kind=kinds[i+','+j]||'build';
  const b={i,j,x0,x1,z0,z1,kind,buildings:[],trees:[]};
  const sw=5,ix0=x0+sw,ix1=x1-sw,iz0=z0+sw,iz1=z1-sw;
  const centre=1-Math.hypot((x0+x1)/2,(z0+z1)/2)/(half*1.25);
  if(kind==='build'){
   const split=R()<.5?[[0,.5],[.5,1]]:[[0,1]],splitZ=R()<.6?[[0,.45],[.45,1]]:[[0,1]];
   for(const [a,c] of split)for(const [d,e] of splitZ){
    const gx=split.length>1?1.5:0,gz=splitZ.length>1?1.5:0;
    const bx0=ix0+(ix1-ix0)*a+(a>0?gx:0),bx1=ix0+(ix1-ix0)*c-(c<1?gx:0),bz0=iz0+(iz1-iz0)*d+(d>0?gz:0),bz1=iz0+(iz1-iz0)*e-(e<1?gz:0);
    const h=10+R()*22+Math.max(0,centre)*R()*75;
    b.buildings.push({x0:bx0,x1:bx1,z0:bz0,z1:bz1,h,tone:Math.floor(R()*6),seed:Math.floor(R()*1e6)});
   }
  }else if(kind==='park'){
   for(let t=0;t<14;t++){const x=ix0+4+R()*(ix1-ix0-8),z=iz0+4+R()*(iz1-iz0-8);if(b.trees.every(o=>Math.hypot(o.x-x,o.z-z)>7))b.trees.push({x,z,s:.8+R()*.6});}
  }
  blocks.push(b);
 }
 const world=new World();
 for(const b of blocks){for(const h of b.buildings)world.addBox(h.x0,h.z0,h.x1,h.z1,'building');for(const t of b.trees)world.addBox(t.x-.4,t.z-.4,t.x+.4,t.z+.4,'tree');}
 // Expressway barriers: the outer one is closed; the inner one opens where the four middle avenues come out.
 const ring=[];{const n=Math.round((8*(EX-ER)+2*Math.PI*ER)/2);for(let k=0;k<n;k++)ring.push(roundedSquarePoint(EX,ER,k/n));}
 const RF=frames(ring);
 const outward=(()=>{const p=offset(RF,BAR)[0];return Math.hypot(p[0],p[1])>Math.hypot(RF[0].x,RF[0].z);})();
 const outer=offset(RF,outward?BAR:-BAR),inner=offset(RF,outward?-BAR:BAR);
 world.addPolyline(outer,true,'barrier');
 const gap=(p)=>Math.min(Math.abs(p[0]),Math.abs(p[1]))<W/2+2;
 let run=[];const flush=()=>{if(run.length>1)world.addPolyline(run,false,'barrier');run=[];};
 for(let k=0;k<=inner.length;k++){const p=inner[k%inner.length];if(gap(p))flush();else run.push(p);}flush();
 // Connector avenues: short barriers along their sides so the open ground between city and expressway stays grass.
 const onRoad=(x,z)=>{
  if(Math.abs(sd(x,z))<=EW+1)return true;
  if(Math.abs(x)<=half&&Math.abs(z)<=half){for(const b of blocks)if(b.kind==='park'&&x>b.x0+5&&x<b.x1-5&&z>b.z0+5&&z<b.z1-5)return false;return true;}
  return (Math.abs(x)<=W/2||Math.abs(z)<=W/2)&&Math.max(Math.abs(x),Math.abs(z))<EX;
 };
 world.offroadAt=(x,z)=>!onRoad(x,z);
 const spawn={x:-150,z:EX,yaw:yawOf(1,0)};
 return {id:'city',name:'Harbor District',kind:'city',blocks,roads,W,B,half,EX,ER,EW,BAR,ring:RF,outer,inner,world,spawn,sd,
  resetAt(x,z){
   // Nearest point on the expressway or an avenue, facing along it.
   const s=sd(x,z);if(Math.abs(s)<40){let bi=0,bd=1e9;RF.forEach((f,i)=>{const d=Math.hypot(f.x-x,f.z-z);if(d<bd){bd=d;bi=i;}});const f=RF[bi];return {x:f.x,z:f.z,yaw:yawOf(f.fx,f.fz)};}
   let best=null;for(const c of roads){const cx=Math.max(-half,Math.min(half,x)),cz=Math.max(-half,Math.min(half,z));
    const a={x:c,z:cz,yaw:yawOf(0,-1),d:Math.abs(x-c)};const b={x:cx,z:c,yaw:yawOf(1,0),d:Math.abs(z-c)};for(const o of [a,b])if(!best||o.d<best.d)best=o;}
   return best;
  }};
}
export function roundedSquarePoint(H,R,t){
 // Walks the rounded square clockwise in x/z (starting top middle, heading +x).
 const S=2*(H-R),L=4*S+2*Math.PI*R;let d=t*L;
 const pieces=[
  ['line',-S/2,-H,1,0],['arc',H-R,-(H-R),-Math.PI/2],['line',H,-S/2,0,1],['arc',H-R,H-R,0],
  ['line',S/2,H,-1,0],['arc',-(H-R),H-R,Math.PI/2],['line',-H,S/2,0,-1],['arc',-(H-R),-(H-R),Math.PI]];
 // Start at top middle: shift by half a straight.
 d=(d+S/2)%L;
 for(const p of pieces){const len=p[0]==='line'?S:Math.PI*R/2;if(d<=len){if(p[0]==='line')return [p[1]+p[3]*d,p[2]+p[4]*d];const a=p[3]+d/R;return [p[1]+Math.cos(a)*R,p[2]+Math.sin(a)*R];}d-=len;}
 return [-S/2,-H];
}

// ---------------------------------------------------------------- Proving Ground (skidpad)
export function skidpadLayout(){
 const H=180,world=new World();
 world.addPolyline([[-H,-H],[H,-H],[H,H],[-H,H]],true,'tyres');
 const cones=[];
 const ring=(cx,cz,r,n)=>{for(let k=0;k<n;k++){const a=k/n*Math.PI*2;cones.push({x:cx+Math.cos(a)*r,z:cz+Math.sin(a)*r});}};
 ring(-80,-70,22,18);ring(80,-70,22,18);ring(0,40,6,6);
 for(let k=0;k<9;k++)cones.push({x:-120+k*30,z:110});
 for(let k=0;k<6;k++){cones.push({x:140,z:-20+k*22});}
 world.offroadAt=()=>false;
 const circles=[{x:-80,z:-70,r:22},{x:80,z:-70,r:22},{x:-80,z:-70,r:40},{x:80,z:-70,r:40}];
 return {id:'skidpad',name:'Proving Ground',kind:'skidpad',H,world,cones,circles,spawn:{x:0,z:150,yaw:0},resetAt:(x,z)=>({x:Math.max(-H+10,Math.min(H-10,x)),z:Math.max(-H+10,Math.min(H-10,z)),yaw:null})};
}

export const LAYOUTS={circuit:circuitLayout,city:cityLayout,skidpad:skidpadLayout};
