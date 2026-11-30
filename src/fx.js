// Tyre smoke (soft, lit, camera-facing puffs that grow, drift and fade) and skid marks (a ring buffer of ground quads).
import * as THREE from 'three';

function puffTexture(){
 const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');
 // A few overlapping blobs so the puff is not a perfect disc.
 for(let k=0;k<9;k++){const x=64+Math.cos(k*2.4)*22*(k%3?1:.3),y=64+Math.sin(k*2.4)*22*(k%3?1:.3),r=38-k*1.5;
  const grd=g.createRadialGradient(x,y,0,x,y,r);grd.addColorStop(0,'rgba(255,255,255,.55)');grd.addColorStop(.55,'rgba(255,255,255,.22)');grd.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=grd;g.fillRect(0,0,128,128);}
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;
}

export class Smoke{
 constructor(scene,max=2600){
  this.max=max;this.n=0;this.head=0;
  this.p=new Float32Array(max*3);this.v=new Float32Array(max*3);this.age=new Float32Array(max).fill(1e9);this.life=new Float32Array(max);this.size0=new Float32Array(max);this.grow=new Float32Array(max);this.a0=new Float32Array(max);this.rot=new Float32Array(max);
  const g=new THREE.BufferGeometry();
  this.pos=new THREE.BufferAttribute(new Float32Array(max*3),3);this.sz=new THREE.BufferAttribute(new Float32Array(max),1);this.al=new THREE.BufferAttribute(new Float32Array(max),1);this.rt=new THREE.BufferAttribute(new Float32Array(max),1);
  for(const a of [this.pos,this.sz,this.al,this.rt])a.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position',this.pos);g.setAttribute('size',this.sz);g.setAttribute('alpha',this.al);g.setAttribute('rot',this.rt);
  this.mat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,fog:true,
   uniforms:THREE.UniformsUtils.merge([THREE.UniformsLib.fog,{map:{value:puffTexture()},scale:{value:600},tint:{value:new THREE.Color(.9,.92,.96)}}]),
   vertexShader:`attribute float size;attribute float alpha;attribute float rot;varying float vA;varying float vR;uniform float scale;
    #include <fog_pars_vertex>
    void main(){vR=rot;vec4 mvPosition=modelViewMatrix*vec4(position,1.);vA=alpha*smoothstep(1.8,6.5,-mvPosition.z);gl_Position=projectionMatrix*mvPosition;gl_PointSize=min(700.,size*scale/max(.5,-mvPosition.z));
    #include <fog_vertex>
    }`,
   fragmentShader:`uniform sampler2D map;uniform vec3 tint;varying float vA;varying float vR;
    #include <fog_pars_fragment>
    void main(){vec2 c=gl_PointCoord-.5;float s=sin(vR),k=cos(vR);vec2 uv=vec2(c.x*k-c.y*s,c.x*s+c.y*k)+.5;vec4 t=texture2D(map,uv);gl_FragColor=vec4(tint,t.a*vA);
    #include <fog_fragment>
    }`});
  this.points=new THREE.Points(g,this.mat);this.points.frustumCulled=false;this.points.renderOrder=5;scene.add(this.points);
 }
 emit(x,y,z,vx,vz,strength){
  const i=this.head;this.head=(this.head+1)%this.max;
  this.p[i*3]=x+(Math.random()-.5)*.3;this.p[i*3+1]=y;this.p[i*3+2]=z+(Math.random()-.5)*.3;
  this.v[i*3]=vx*.18+(Math.random()-.5)*1.6;this.v[i*3+1]=.45+Math.random()*.7;this.v[i*3+2]=vz*.18+(Math.random()-.5)*1.6;
  this.age[i]=0;this.life[i]=2.2+Math.random()*1.8*Math.min(1.4,strength);this.size0[i]=.7+Math.random()*.5;this.grow[i]=2.4+Math.random()*1.8;this.a0[i]=Math.min(.55,.16+.26*strength);this.rot[i]=Math.random()*6.28;
 }
 update(dt,camH){
  this.mat.uniforms.scale.value=camH;
  const P=this.pos.array,Z=this.sz.array,A=this.al.array,R=this.rt.array,drag=Math.exp(-dt*1.6);
  for(let i=0;i<this.max;i++){
   const a=this.age[i]+=dt;
   if(a>=this.life[i]){A[i]=0;Z[i]=0;continue;}
   this.v[i*3]*=drag;this.v[i*3+2]*=drag;this.v[i*3+1]=this.v[i*3+1]*drag+.12*dt;
   this.p[i*3]+=this.v[i*3]*dt;this.p[i*3+1]+=this.v[i*3+1]*dt;this.p[i*3+2]+=this.v[i*3+2]*dt;
   const t=a/this.life[i];P[i*3]=this.p[i*3];P[i*3+1]=this.p[i*3+1];P[i*3+2]=this.p[i*3+2];
   Z[i]=this.size0[i]+this.grow[i]*Math.sqrt(t)*2.2;A[i]=this.a0[i]*Math.min(1,a*6)*(1-t)*(1-t);R[i]=this.rot[i]+a*.3;
  }
  this.pos.needsUpdate=this.sz.needsUpdate=this.al.needsUpdate=this.rt.needsUpdate=true;
 }
 clear(){this.age.fill(1e9);}
}

export class Skids{
 constructor(scene,max=7000){
  this.max=max;this.head=0;this.count=0;
  const g=new THREE.BufferGeometry();this.pos=new THREE.BufferAttribute(new Float32Array(max*4*3),3);this.al=new THREE.BufferAttribute(new Float32Array(max*4),1);
  this.pos.setUsage(THREE.DynamicDrawUsage);this.al.setUsage(THREE.DynamicDrawUsage);
  const idx=new Uint32Array(max*6);for(let i=0;i<max;i++){idx.set([i*4,i*4+1,i*4+2,i*4+2,i*4+1,i*4+3],i*6);}
  g.setIndex(new THREE.BufferAttribute(idx,1));g.setAttribute('position',this.pos);g.setAttribute('alpha',this.al);
  this.mat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,fog:true,
   uniforms:THREE.UniformsUtils.merge([THREE.UniformsLib.fog]),
   vertexShader:`attribute float alpha;varying float vA;
    #include <fog_pars_vertex>
    void main(){vA=alpha;vec4 mvPosition=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;
    #include <fog_vertex>
    }`,
   fragmentShader:`varying float vA;
    #include <fog_pars_fragment>
    void main(){gl_FragColor=vec4(.035,.035,.04,vA);
    #include <fog_fragment>
    }`});
  this.mesh=new THREE.Mesh(g,this.mat);this.mesh.frustumCulled=false;this.mesh.renderOrder=2;scene.add(this.mesh);
  this.last=new Map();
 }
 // One call per wheel per tick: adds a quad from that wheel's previous point while `amount` > 0.
 mark(id,x,z,amount,width=.24){
  const prev=this.last.get(id);
  if(amount<=.02){this.last.delete(id);return;}
  if(!prev){this.last.set(id,{x,z,a:amount});return;}
  const dx=x-prev.x,dz=z-prev.z,l=Math.hypot(dx,dz);if(l<.25)return;if(l>3){this.last.set(id,{x,z,a:amount});return;}
  const nx=-dz/l*width/2,nz=dx/l*width/2,i=this.head;this.head=(this.head+1)%this.max;this.count=Math.min(this.max,this.count+1);
  const P=this.pos.array,A=this.al.array,y=.025;
  P.set([prev.x-nx,y,prev.z-nz,prev.x+nx,y,prev.z+nz,x-nx,y,z-nz,x+nx,y,z+nz],i*12);
  const a0=Math.min(.62,prev.a*.62),a1=Math.min(.62,amount*.62);A.set([a0,a0,a1,a1],i*4);
  this.pos.needsUpdate=this.al.needsUpdate=true;this.mesh.geometry.setDrawRange(0,this.count*6);
  this.last.set(id,{x,z,a:amount});
 }
 clear(){this.pos.array.fill(0);this.al.array.fill(0);this.count=0;this.head=0;this.last.clear();this.pos.needsUpdate=this.al.needsUpdate=true;}
}

// Wall sparks: short-lived bright points.
export class Sparks{
 constructor(scene,max=300){
  this.max=max;this.head=0;this.p=new Float32Array(max*3);this.v=new Float32Array(max*3);this.t=new Float32Array(max).fill(9);
  const g=new THREE.BufferGeometry();this.attr=new THREE.BufferAttribute(new Float32Array(max*3),3);this.attr.setUsage(THREE.DynamicDrawUsage);g.setAttribute('position',this.attr);
  this.points=new THREE.Points(g,new THREE.PointsMaterial({color:0xffc060,size:.12,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}));this.points.frustumCulled=false;scene.add(this.points);
 }
 burst(x,z,nx,nz,n){for(let k=0;k<n;k++){const i=this.head;this.head=(this.head+1)%this.max;this.p.set([x,.4+Math.random()*.5,z],i*3);
  this.v.set([nx*3+(Math.random()-.5)*7,1.5+Math.random()*3,nz*3+(Math.random()-.5)*7],i*3);this.t[i]=0;}}
 update(dt){const A=this.attr.array;for(let i=0;i<this.max;i++){if((this.t[i]+=dt)>.45){A[i*3+1]=-99;continue;}this.v[i*3+1]-=9.8*dt;for(let j=0;j<3;j++){this.p[i*3+j]+=this.v[i*3+j]*dt;A[i*3+j]=this.p[i*3+j];}}this.attr.needsUpdate=true;}
}
