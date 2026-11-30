// Collision world: wall segments in a spatial hash, an optional centre path (for road distance / lap progress), and the
// car's wall response (rigid-body impulses on three circles along the car, so a glancing hit turns the car).
const CELL=8;
export class World{
 constructor(){this.segs=[];this.grid=new Map();this.dirty=true;this.path=null;this.offroadAt=()=>false;}
 // The car model asks this (Drift Network name): grass / dirt slows the car and lowers grip.
 reducedSpeedSurfaceAt(x,z){return this.offroadAt(x,z);}
 addWall(x1,z1,x2,z2,kind){this.segs.push({x1,z1,x2,z2,kind});this.dirty=true;}
 addPolyline(pts,closed,kind){for(let i=0;i<pts.length-(closed?0:1);i++){const a=pts[i],b=pts[(i+1)%pts.length];this.addWall(a[0],a[1],b[0],b[1],kind);}}
 addBox(x0,z0,x1,z1,kind){this.addPolyline([[x0,z0],[x1,z0],[x1,z1],[x0,z1]],true,kind);}
 build(){
  this.grid.clear();
  this.segs.forEach((s,i)=>{const m=1.5,cx0=Math.floor((Math.min(s.x1,s.x2)-m)/CELL),cx1=Math.floor((Math.max(s.x1,s.x2)+m)/CELL),cz0=Math.floor((Math.min(s.z1,s.z2)-m)/CELL),cz1=Math.floor((Math.max(s.z1,s.z2)+m)/CELL);
   for(let cx=cx0;cx<=cx1;cx++)for(let cz=cz0;cz<=cz1;cz++){const k=cx*73856093^cz*19349663;let l=this.grid.get(k);if(!l)this.grid.set(k,l=[]);l.push(i);}});
  this.dirty=false;
 }
 near(x,z,r){
  if(this.dirty)this.build();
  const out=new Set(),cx0=Math.floor((x-r)/CELL),cx1=Math.floor((x+r)/CELL),cz0=Math.floor((z-r)/CELL),cz1=Math.floor((z+r)/CELL);
  for(let cx=cx0;cx<=cx1;cx++)for(let cz=cz0;cz<=cz1;cz++){const l=this.grid.get(cx*73856093^cz*19349663);if(l)for(const i of l)out.add(i);}
  return out;
 }
 // Closest point on any wall within r of (x,z): {d, px, pz, nx, nz} with n pointing from the wall to the point.
 contact(x,z,r){
  let best=null;
  for(const i of this.near(x,z,r)){const s=this.segs[i],dx=s.x2-s.x1,dz=s.z2-s.z1,L=dx*dx+dz*dz;let t=L>0?((x-s.x1)*dx+(z-s.z1)*dz)/L:0;t=t<0?0:t>1?1:t;
   const px=s.x1+dx*t,pz=s.z1+dz*t,d=Math.hypot(x-px,z-pz);if(d<r&&(!best||d<best.d)){let nx=x-px,nz=z-pz;if(d>1e-6){nx/=d;nz/=d;}else{nx=-dz;nz=dx;const l=Math.hypot(nx,nz)||1;nx/=l;nz/=l;}best={d,px,pz,nx,nz,kind:s.kind};}}
  return best;
 }
 // Centre path (closed polyline of samples {x,z,fx,fz}) for road distance and progress.
 addPath(F){
  this.path=F;this.pgrid=new Map();const C=16;
  F.forEach((f,i)=>{const k=Math.floor(f.x/C)*73856093^Math.floor(f.z/C)*19349663;let l=this.pgrid.get(k);if(!l)this.pgrid.set(k,l=[]);l.push(i);});
 }
 pathNearest(x,z){
  const C=16,F=this.path;let best={i:0,d:1e9};
  for(let ring=1;ring<=40;ring++){
   const cx=Math.floor(x/C),cz=Math.floor(z/C);
   for(let a=cx-ring;a<=cx+ring;a++)for(let b=cz-ring;b<=cz+ring;b++){if(ring>1&&Math.abs(a-cx)<ring&&Math.abs(b-cz)<ring)continue;const l=this.pgrid.get(a*73856093^b*19349663);if(l)for(const i of l){const d=Math.hypot(F[i].x-x,F[i].z-z);if(d<best.d)best={i,d};}}
   if(best.d<(ring-1)*C)break;
  }
  // Refine against the two neighbouring segments.
  const n=F.length;let d=best.d;for(const j of [best.i-1,best.i]){const a=F[(j+n)%n],b=F[(j+1)%n],dx=b.x-a.x,dz=b.z-a.z,L=dx*dx+dz*dz;let t=((x-a.x)*dx+(z-a.z)*dz)/L;t=t<0?0:t>1?1:t;d=Math.min(d,Math.hypot(x-a.x-dx*t,z-a.z-dz*t));}
  return {i:best.i,d};
 }
 pathDistance(x,z){return this.pathNearest(x,z).d;}
}

// Car body for collisions: three circles along the car (car frame offsets in metres, forward positive).
export const CAR_CIRCLES=[1.45,0,-1.45],CAR_RADIUS=.98;
const MASS=1300,INERTIA=2200,RESTITUTION=.25,FRICTION=.35;

// Moves the car by its velocity for one tick (in sub-steps so nothing tunnels) and resolves wall contacts.
// Returns the hardest impact {speed, x, z, nx, nz} or null.
export function moveCar(S,world,dt){
 const car=S.car,sp=Math.hypot(car.vx,car.vz),n=Math.max(1,Math.ceil(sp*dt/.35)),h=dt/n;let impact=null;
 for(let k=0;k<n;k++){
  car.x+=car.vx*h;car.z+=car.vz*h;
  for(let pass=0;pass<2;pass++){
   const fx=Math.sin(car.yaw),fz=-Math.cos(car.yaw);
   for(const o of CAR_CIRCLES){
    const cx=car.x+fx*o,cz=car.z+fz*o,c=world.contact(cx,cz,CAR_RADIUS);if(!c)continue;
    const pen=CAR_RADIUS-c.d;car.x+=c.nx*pen;car.z+=c.nz*pen;
    // Contact point relative to the centre and its velocity (yaw rate r turns forward towards right: perp(p) = (-pz, px)).
    const px=c.px-car.x,pz=c.pz-car.z,ppx=-pz,ppz=px,r=car.yawRate||0;
    const vrx=car.vx+r*ppx,vrz=car.vz+r*ppz,vn=vrx*c.nx+vrz*c.nz;
    if(vn<0){
     const arm=ppx*c.nx+ppz*c.nz,j=-(1+RESTITUTION)*vn/(1/MASS+arm*arm/INERTIA);
     // Friction impulse along the wall, limited by Coulomb.
     let tx=-c.nz,tz=c.nx;const vt=vrx*tx+vrz*tz;if(vt<0){tx=-tx;tz=-tz;}
     const armT=ppx*tx+ppz*tz,jt=Math.min(FRICTION*j,Math.abs(vt)/(1/MASS+armT*armT/INERTIA));
     car.vx+=(j*c.nx-jt*tx)/MASS;car.vz+=(j*c.nz-jt*tz)/MASS;car.yawRate=r+(arm*j-armT*jt)/INERTIA;
     if(!impact||-vn>impact.speed)impact={speed:-vn,x:c.px,z:c.pz,nx:c.nx,nz:c.nz,kind:c.kind};
    }
   }
  }
 }
 return impact;
}
