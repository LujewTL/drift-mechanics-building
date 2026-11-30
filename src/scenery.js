// Builds the 3D scene for a layout (src/layouts.js). Everything is procedural: canvas textures, merged geometry,
// instanced trees and props. Returns {group, update(dt), cones?, sun}.
import * as THREE from 'three';

const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
function hash(x,z){const s=Math.sin(x*127.1+z*311.7)*43758.5453;return s-Math.floor(s);}
function vnoise(x,z){const xi=Math.floor(x),zi=Math.floor(z),xf=x-xi,zf=z-zi,u=xf*xf*(3-2*xf),v=zf*zf*(3-2*zf);
 return (hash(xi,zi)*(1-u)+hash(xi+1,zi)*u)*(1-v)+(hash(xi,zi+1)*(1-u)+hash(xi+1,zi+1)*u)*v;}
export function fbm(x,z){let s=0,a=.5,f=1;for(let k=0;k<5;k++){s+=a*vnoise(x*f,z*f);a*=.5;f*=2.03;}return s;}
function rng(seed){let s=seed>>>0||1;return()=>(s=(s*1664525+1013904223)>>>0)/4294967296;}

// ---------------------------------------------------------------- textures
let ANISO=8;
function canvasTex(w,h,draw,repeat=true){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);
 if(repeat){t.wrapS=t.wrapT=THREE.RepeatWrapping;}t.anisotropy=ANISO;t.colorSpace=THREE.SRGBColorSpace;return t;}
function speckle(g,w,h,base,spread,n,size=1){g.fillStyle=base;g.fillRect(0,0,w,h);for(let i=0;i<n;i++){const v=(Math.random()-.5)*spread;g.fillStyle=v>0?`rgba(255,255,255,${v})`:`rgba(0,0,0,${-v})`;g.fillRect(Math.random()*w,Math.random()*h,size,size);}}
const TEX={};
function textures(){
 if(TEX.asphalt)return TEX;
 TEX.asphalt=canvasTex(512,512,(g,w,h)=>{speckle(g,w,h,'#55585c',.22,60000,2);for(let i=0;i<40;i++){g.fillStyle=`rgba(0,0,0,${Math.random()*.05})`;g.beginPath();g.ellipse(Math.random()*w,Math.random()*h,20+Math.random()*80,10+Math.random()*40,Math.random()*3,0,7);g.fill();}});
 // Circuit road: full width across u, 16 m along v, white edge lines.
 TEX.track=canvasTex(512,512,(g,w,h)=>{speckle(g,w,h,'#4f5256',.2,70000,2);for(let i=0;i<30;i++){g.fillStyle=`rgba(0,0,0,${Math.random()*.06})`;g.fillRect(w*.3+Math.random()*w*.4-30,Math.random()*h,60,40+Math.random()*120);}
  g.fillStyle='#e9e9e4';g.fillRect(w*.025,0,w*.022,h);g.fillRect(w*.953,0,w*.022,h);});
 // Expressway: 24 m wide, edge lines + 5 lanes dashed.
 TEX.highway=canvasTex(512,512,(g,w,h)=>{speckle(g,w,h,'#57595d',.2,70000,2);g.fillStyle='#ecebe4';g.fillRect(w*.07,0,w*.012,h);g.fillRect(w*.918,0,w*.012,h);
  for(let k=1;k<5;k++){const x=w*(.07+.86*k/5);g.fillRect(x-3,0,6,h*.4);}});
 TEX.kerb=canvasTex(64,128,(g,w,h)=>{g.fillStyle='#d11f1f';g.fillRect(0,0,w,h/2);g.fillStyle='#f3f3f0';g.fillRect(0,h/2,w,h/2);speckle(g,0,0,'#000',0,0);});
 TEX.grass=canvasTex(512,512,(g,w,h)=>{speckle(g,w,h,'#7a9a52',.25,90000,2);for(let i=0;i<300;i++){g.fillStyle=`rgba(${60+Math.random()*60},${90+Math.random()*60},40,.08)`;g.beginPath();g.arc(Math.random()*w,Math.random()*h,8+Math.random()*30,0,7);g.fill();}});
 TEX.concrete=canvasTex(256,256,(g,w,h)=>{speckle(g,w,h,'#b5b2aa',.12,20000,2);g.strokeStyle='rgba(0,0,0,.18)';g.lineWidth=2;for(let k=0;k<=4;k++){g.beginPath();g.moveTo(k*w/4,0);g.lineTo(k*w/4,h);g.moveTo(0,k*h/4);g.lineTo(w,k*h/4);g.stroke();}});
 TEX.windows=canvasTex(256,256,(g,w,h)=>{g.fillStyle='#cfcac0';g.fillRect(0,0,w,h);const R=Math.random;
  for(let i=0;i<4;i++)for(let j=0;j<4;j++){const x=i*64,y=j*64;const lit=R();g.fillStyle=lit<.15?'#c9d7e0':lit<.6?'#2b3644':'#3b4a5c';g.fillRect(x+8,y+12,48,40);g.fillStyle='rgba(255,255,255,.18)';g.fillRect(x+8,y+12,48,6);g.fillStyle='rgba(0,0,0,.25)';g.fillRect(x,y+56,64,4);}});
 TEX.check=canvasTex(64,64,(g,w,h)=>{for(let i=0;i<8;i++)for(let j=0;j<8;j++){g.fillStyle=(i+j)%2?'#111':'#f4f4f4';g.fillRect(i*8,j*8,8,8);}});
 TEX.tyreWall=canvasTex(64,64,(g,w,h)=>{g.fillStyle='#161616';g.fillRect(0,0,w,h);g.fillStyle='#262626';for(let k=0;k<4;k++)g.fillRect(0,k*16+3,w,3);});
 return TEX;
}
function banner(text,bg,fg,w=1024,h=128){return canvasTex(w,h,(g)=>{g.fillStyle=bg;g.fillRect(0,0,w,h);g.fillStyle=fg;g.font=`italic 900 ${h*.62}px "Segoe UI",Arial,sans-serif`;g.textAlign='center';g.textBaseline='middle';
 const tw=g.measureText(text).width+h*1.2,reps=Math.max(1,Math.floor(w/tw));for(let k=0;k<reps;k++)g.fillText(text,w*(k+.5)/reps,h*.54);},true);}

// ---------------------------------------------------------------- geometry helpers
function ribbon(F,d0,d1,y,closed,vLen,{y1=y}={}){
 const n=F.length+(closed?1:0),pos=new Float32Array(n*6),uv=new Float32Array(n*4),nor=new Float32Array(n*6),idx=[];let dist=0;
 for(let i=0;i<n;i++){const f=F[i%F.length];if(i){const p=F[(i-1)%F.length];dist+=Math.hypot(f.x-p.x,f.z-p.z);}
  pos.set([f.x+f.rx*d0,y,f.z+f.rz*d0,f.x+f.rx*d1,y1,f.z+f.rz*d1],i*6);uv.set([0,dist/vLen,1,dist/vLen],i*4);nor.set([0,1,0,0,1,0],i*6);
  if(i<n-1)idx.push(i*2,i*2+1,i*2+2,i*2+1,i*2+3,i*2+2);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('uv',new THREE.BufferAttribute(uv,2));g.setAttribute('normal',new THREE.BufferAttribute(nor,3));g.setIndex(idx);return g;
}
// Vertical wall strip along a polyline of [x,z] points.
function wallStrip(pts,y0,y1,closed,uLen=4){
 const n=pts.length+(closed?1:0),pos=[],uv=[],idx=[];let d=0;
 for(let i=0;i<n;i++){const p=pts[i%pts.length];if(i){const q=pts[(i-1)%pts.length];d+=Math.hypot(p[0]-q[0],p[1]-q[1]);}pos.push(p[0],y0,p[1],p[0],y1,p[1]);uv.push(d/uLen,0,d/uLen,1);if(i<n-1)idx.push(i*2,i*2+1,i*2+2,i*2+1,i*2+3,i*2+2);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
}
// Batches flat rectangles (markings, pads) into one coloured mesh.
class Flat{constructor(){this.p=[];this.c=[];}
 rect(cx,cz,w,l,yaw,y,color){const c=new THREE.Color(color),s=Math.sin(yaw),k=Math.cos(yaw),hw=w/2,hl=l/2;
  const pt=(a,b)=>[cx+a*k-b*s,y,cz+a*s+b*k];const P=[pt(-hw,-hl),pt(hw,-hl),pt(hw,hl),pt(-hw,hl)];
  for(const i of [0,2,1,0,3,2])this.p.push(...P[i]),this.c.push(c.r,c.g,c.b);}
 box(x0,z0,x1,z1,y,color){this.rect((x0+x1)/2,(z0+z1)/2,x1-x0,z1-z0,0,y,color);}
 mesh(mat){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));g.setAttribute('color',new THREE.Float32BufferAttribute(this.c,3));g.computeVertexNormals();
  // Normals of flat pieces point up whatever the winding.
  const n=g.attributes.normal;for(let i=0;i<n.count;i++)n.setXYZ(i,0,1,0);const m=new THREE.Mesh(g,mat);m.receiveShadow=true;return m;}}
// Merged boxes with side UVs in metres (for window textures) and a separate roof group.
function mergedBoxes(list,uScale,vScale){
 const pos=[],uv=[],col=[],nor=[],sideIdx=[],roofIdx=[];let v=0;
 const quad=(a,b,c,d,n,u0,u1,v0,v1,color,roof)=>{for(const p of [a,b,c,d])pos.push(...p);for(let k=0;k<4;k++){nor.push(...n);col.push(color.r,color.g,color.b);}
  uv.push(u0,v0,u1,v0,u1,v1,u0,v1);(roof?roofIdx:sideIdx).push(v,v+1,v+2,v,v+2,v+3);v+=4;};
 for(const b of list){const {x0,x1,z0,z1,h}=b,c=b.color,y0=b.y0||0,w=x1-x0,d=z1-z0;
  quad([x0,y0,z1],[x1,y0,z1],[x1,h,z1],[x0,h,z1],[0,0,1],0,w/uScale,0,(h-y0)/vScale,c);
  quad([x1,y0,z0],[x0,y0,z0],[x0,h,z0],[x1,h,z0],[0,0,-1],0,w/uScale,0,(h-y0)/vScale,c);
  quad([x1,y0,z1],[x1,y0,z0],[x1,h,z0],[x1,h,z1],[1,0,0],0,d/uScale,0,(h-y0)/vScale,c);
  quad([x0,y0,z0],[x0,y0,z1],[x0,h,z1],[x0,h,z0],[-1,0,0],0,d/uScale,0,(h-y0)/vScale,c);
  quad([x0,h,z1],[x1,h,z1],[x1,h,z0],[x0,h,z0],[0,1,0],0,w/8,0,d/8,b.roof||c,true);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));
 g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.setIndex(sideIdx.concat(roofIdx));g.addGroup(0,sideIdx.length,0);g.addGroup(sideIdx.length,roofIdx.length,1);return g;
}
function instanced(geo,mat,items,fn){const m=new THREE.InstancedMesh(geo,mat,items.length);const o=new THREE.Object3D(),c=new THREE.Color();
 items.forEach((it,i)=>{c.set(0xffffff);fn(o,it,c);o.updateMatrix();m.setMatrixAt(i,o.matrix);m.setColorAt(i,c);});m.castShadow=true;m.receiveShadow=true;return m;}

// ---------------------------------------------------------------- shared: sky, terrain, trees
function sky(top,horizon,sunDir){
 const m=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,uniforms:{top:{value:new THREE.Color(top)},hor:{value:new THREE.Color(horizon)},sun:{value:sunDir.clone().normalize()}},
  vertexShader:'varying vec3 vD;void main(){vD=normalize(position);vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}',
  fragmentShader:`uniform vec3 top,hor,sun;varying vec3 vD;void main(){float h=max(vD.y,0.);vec3 c=mix(hor,top,pow(h,.55));
   float s=max(dot(vD,sun),0.);c+=vec3(1.,.95,.85)*(pow(s,600.)*3.+pow(s,12.)*.18);
   // soft clouds
   vec2 q=vD.xz/(vD.y+.12)*1.6;float n=sin(q.x*1.3+sin(q.y*.7))*.5+sin(q.y*1.7+q.x*.4)*.5;float cl=smoothstep(.35,1.,n*.6+.4)*smoothstep(.0,.25,vD.y)*.45;c=mix(c,vec3(1.),cl);
   c=mix(c,hor*.85,smoothstep(0.,-.2,vD.y));gl_FragColor=vec4(c,1.);}`});
 const s=new THREE.Mesh(new THREE.SphereGeometry(4000,32,16),m);s.renderOrder=-10;s.frustumCulled=false;return s;
}
function terrain(size,seg,heightAt,colorAt,tex){
 const g=new THREE.PlaneGeometry(size,size,seg,seg);g.rotateX(-Math.PI/2);const p=g.attributes.position,col=new Float32Array(p.count*3),c=new THREE.Color();
 for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),h=heightAt(x,z);p.setY(i,h);colorAt(x,z,h,c);col.set([c.r,c.g,c.b],i*3);}
 g.setAttribute('color',new THREE.BufferAttribute(col,3));g.computeVertexNormals();
 const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,p.getX(i)/10,p.getZ(i)/10);
 const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({map:tex,vertexColors:true,roughness:.95}));m.receiveShadow=true;return m;
}
function pineTrees(list){
 const grp=new THREE.Group();
 const trunk=new THREE.CylinderGeometry(.18,.28,2.4,6);trunk.translate(0,1.2,0);
 const crown=new THREE.ConeGeometry(2.1,7.5,8);crown.translate(0,5.6,0);
 const crown2=new THREE.ConeGeometry(1.5,4.5,8);crown2.translate(0,8.2,0);
 const tm=new THREE.MeshStandardMaterial({color:0x5a4330,roughness:1});
 const cm=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.9,flatShading:true});
 const place=(o,t,c)=>{o.position.set(t.x,t.y,t.z);o.scale.setScalar(t.s);o.rotation.y=t.r;c.setHSL(.27+t.hue*.06,.42,.2+t.hue*.08);};
 grp.add(instanced(trunk,tm,list,place),instanced(crown,cm,list,place),instanced(crown2,cm,list,place));return grp;
}
function roundTrees(list){
 const grp=new THREE.Group();
 const trunk=new THREE.CylinderGeometry(.16,.24,2.8,6);trunk.translate(0,1.4,0);
 const crown=new THREE.IcosahedronGeometry(2.4,1);crown.translate(0,4.2,0);
 const tm=new THREE.MeshStandardMaterial({color:0x5b4632,roughness:1}),cm=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.9,flatShading:true});
 const place=(o,t,c)=>{o.position.set(t.x,t.y||0,t.z);o.scale.setScalar(t.s);o.rotation.y=t.r||0;c.setHSL(.23+(t.hue||0)*.08,.45,.24+(t.hue||0)*.08);};
 grp.add(instanced(trunk,tm,list,place),instanced(crown,cm,list,place));return grp;
}

// A small sky + ground scene for the reflection environment (car paint, glass).
export function envScene(kind){const s=new THREE.Scene();const sk=sky(kind==='city'?0x4d8fe0:0x3d7fd6,kind==='city'?0xd9e6ef:0xcfe1ee,new THREE.Vector3(-.45,.75,.4).normalize());sk.geometry=new THREE.SphereGeometry(50,32,16);s.add(sk);
 const g=new THREE.Mesh(new THREE.CircleGeometry(48,32),new THREE.MeshBasicMaterial({color:kind==='city'?0x5a5d62:0x56703a}));g.rotation.x=-Math.PI/2;g.position.y=-2;s.add(g);return s;}

// ---------------------------------------------------------------- maps
export function buildScenery(L,renderer){
 ANISO=Math.min(8,renderer.capabilities.getMaxAnisotropy());
 const T=textures(),root=new THREE.Group();
 const sunDir=new THREE.Vector3(-.45,.75,.4).normalize();
 if(L.kind==='circuit')buildCircuit(L,root,T);else if(L.kind==='city')buildCity(L,root,T);else buildSkidpad(L,root,T);
 root.add(sky(L.kind==='city'?0x4d8fe0:0x3d7fd6,L.kind==='city'?0xd9e6ef:0xcfe1ee,sunDir));
 return {group:root,sunDir,fog:L.kind==='city'?[0xd2e0ea,350,2200]:[0xc9dbe8,300,2600]};
}

function buildCircuit(L,root,T){
 const C=L.center,coarse=C.filter((_,i)=>i%8===0);
 const distAt=(x,z)=>{let d=1e9;for(const f of coarse){const e=(f.x-x)**2+(f.z-z)**2;if(e<d)d=e;}return Math.sqrt(d);};
 const heightAt=(x,z)=>{const d=distAt(x,z);if(d<48)return 0;const a=smooth(48,260,d)*(8+70*smooth(260,1100,d));return a*fbm(x/260+3,z/260+7)-0.0;};
 root.add(terrain(3600,240,heightAt,(x,z,h,c)=>{const n=fbm(x/60,z/60);c.setRGB(.55+n*.25,.68+n*.25,.4+n*.15);if(h>25)c.multiplyScalar(.82);},T.grass));
 const road=new THREE.Mesh(ribbon(C,-L.halfW,L.halfW,.03,true,16),new THREE.MeshStandardMaterial({map:T.track,roughness:.86}));road.receiveShadow=true;root.add(road);
 // Kerbs on corners (each side), in runs.
 const km=new THREE.MeshStandardMaterial({map:T.kerb,roughness:.7});
 const runs=[];let cur=null;C.forEach((f,i)=>{if(f.kerb){if(!cur)runs.push(cur=[]);cur.push(f);}else cur=null;});
 if(runs.length>1&&C[0].kerb&&C[C.length-1].kerb){runs[0]=runs.pop().concat(runs[0]);}
 for(const r of runs)for(const side of [-1,1]){const a=side*L.halfW,b=side*(L.halfW+L.kerbW),g=ribbon(r,Math.min(a,b),Math.max(a,b),.045,false,4);const m=new THREE.Mesh(g,km);m.receiveShadow=true;root.add(m);}
 // Guardrails: W-beam strip + posts.
 const railMat=new THREE.MeshStandardMaterial({color:0xc2c7cc,metalness:.75,roughness:.35,side:THREE.DoubleSide});
 const postGeo=new THREE.BoxGeometry(.12,.8,.12);postGeo.translate(0,.4,0);const posts=[];
 for(const side of [-1,1]){const pts=C.map(f=>[f.x+f.rx*side*L.railOff,f.z+f.rz*side*L.railOff]);
  const m=new THREE.Mesh(wallStrip(pts,.42,.78,true),railMat);m.castShadow=true;m.receiveShadow=true;root.add(m);
  const m2=new THREE.Mesh(wallStrip(pts.map((p,i)=>[p[0]+C[i].rx*side*.05,p[1]+C[i].rz*side*.05]),.5,.7,true),railMat);root.add(m2);
  pts.forEach((p,i)=>{if(i%2===0)posts.push({x:p[0]+C[i].rx*side*.15,z:p[1]+C[i].rz*side*.15});});}
 root.add(instanced(postGeo,new THREE.MeshStandardMaterial({color:0x8a9096,metalness:.6,roughness:.5}),posts,(o,t)=>o.position.set(t.x,0,t.z)));
 // Start/finish: checkered line, gantry, pit building, grandstand, banners.
 const s0=C[0],yaw0=Math.atan2(s0.fx,-s0.fz);
 const line=new THREE.Mesh(new THREE.PlaneGeometry(L.halfW*2,1.6),new THREE.MeshStandardMaterial({map:T.check,roughness:.7}));T.check.repeat.set(L.halfW*2/1.6,1);
 line.rotation.x=-Math.PI/2;line.rotation.z=-yaw0;line.position.set(s0.x,.05,s0.z);root.add(line);
 const steel=new THREE.MeshStandardMaterial({color:0x2a2d33,metalness:.6,roughness:.4});
 const gantry=new THREE.Group();gantry.position.set(s0.x,0,s0.z);gantry.rotation.y=-yaw0;root.add(gantry);
 for(const sx of [-1,1]){const p=new THREE.Mesh(new THREE.BoxGeometry(.6,7.5,.6),steel);p.position.set(sx*(L.halfW+2.5),3.75,0);p.castShadow=true;gantry.add(p);}
 const beam=new THREE.Mesh(new THREE.BoxGeometry(L.halfW*2+6,1.4,.8),new THREE.MeshStandardMaterial({map:banner('SLIP ANGLE · RIDGEBACK RACEWAY','#13161b','#ffb020',1024,80),roughness:.6}));beam.position.y=7;beam.castShadow=true;gantry.add(beam);
 const out=L.railOff+2,mats=[new THREE.MeshStandardMaterial({color:0xe9e6df,roughness:.8}),new THREE.MeshStandardMaterial({map:T.windows,vertexColors:true,roughness:.6})];
 const pit=[],stand=[];
 for(let i=-60;i<=90;i+=2){const f=C[(i+C.length)%C.length];if(i>-40&&i<70)pit.push(f);}
 // Pit building: a long low block behind the outside rail.
 const pA=pit[0],pB=pit[pit.length-1],px=(pA.x+pB.x)/2+s0.rx*(out+8),pz=(pA.z+pB.z)/2+s0.rz*(out+8),plen=Math.hypot(pB.x-pA.x,pB.z-pA.z);
 const pitTex=T.windows.clone();pitTex.repeat.set(plen/16,.5);pitTex.needsUpdate=true;const pitG=new THREE.Mesh(new THREE.BoxGeometry(plen,7,12),new THREE.MeshStandardMaterial({map:pitTex,roughness:.6,color:0xf0ede6}));
 pitG.position.set(px,3.5,pz);pitG.rotation.y=-yaw0+Math.PI/2;pitG.castShadow=pitG.receiveShadow=true;root.add(pitG);
 const roofG=new THREE.Mesh(new THREE.BoxGeometry(plen+2,.5,14),new THREE.MeshStandardMaterial({color:0xd84a1b,roughness:.6}));roofG.position.set(px,7.2,pz);roofG.rotation.y=pitG.rotation.y;roofG.castShadow=true;root.add(roofG);
 // Grandstand: stepped seating on the inside of the straight.
 const gx=s0.x-s0.rx*(out+10),gz=s0.z-s0.rz*(out+10);const gs=new THREE.Group();gs.position.set(gx,0,gz);gs.rotation.y=-yaw0+Math.PI/2;root.add(gs);
 for(let k=0;k<8;k++){const st=new THREE.Mesh(new THREE.BoxGeometry(110,.9,1.6),new THREE.MeshStandardMaterial({color:k%2?0x2b5fb8:0x3b6fc8,roughness:.8}));st.position.set(0,.45+k*.9,-k*1.6);st.castShadow=st.receiveShadow=true;gs.add(st);}
 const canopy=new THREE.Mesh(new THREE.BoxGeometry(112,.3,14),steel);canopy.position.set(0,10,-6);canopy.castShadow=true;gs.add(canopy);
 for(const sx of [-54,0,54]){const c=new THREE.Mesh(new THREE.BoxGeometry(.5,10,.5),steel);c.position.set(sx,5,-12.5);gs.add(c);}
 // Advertising boards along the rails at a few places.
 const boardTex=[banner('SLIP ANGLE','#ffb020','#16181c'),banner('TORQUE & TYRES','#1b2a8f','#ffffff'),banner('RIDGEBACK RACEWAY','#ffffff','#c8201a'),banner('FULL LOCK OIL','#121212','#4fe06a')];
 for(let i=0;i<C.length;i+=45){const f=C[i];for(const side of [-1,1]){if((i/45+side)%3)continue;const b=new THREE.Mesh(new THREE.PlaneGeometry(12,1.1),new THREE.MeshStandardMaterial({map:boardTex[(i/45|0)%4],roughness:.6,side:THREE.DoubleSide}));
  b.position.set(f.x+f.rx*side*(L.railOff+.6),1.4,f.z+f.rz*side*(L.railOff+.6));b.rotation.y=Math.atan2(f.fx,f.fz)+Math.PI/2+(side<0?Math.PI:0);root.add(b);}}
 // Pines: clear of the track and buildings.
 const R=rng(42),trees=[];
 while(trees.length<3200){const x=(R()-.5)*2600,z=(R()-.5)*2600,d=distAt(x,z);if(d<L.railOff+8||(d<80&&R()<.6))continue;if(Math.hypot(x-px,z-pz)<70||Math.hypot(x-gx,z-gz)<70)continue;
  trees.push({x,z,y:heightAt(x,z)-.2,s:.8+R()*.8,r:R()*6,hue:R()});}
 root.add(pineTrees(trees));
}

function buildCity(L,root,T){
 const {half,W,EX,EW,blocks,roads}=L;
 // Land + hills, harbour water beyond the expressway.
 const heightAt=(x,z)=>{const d=L.sd(x,z);if(d<40)return 0;return smooth(40,420,d)*(fbm(x/300+11,z/300+2)*150-55);};
 const water=new THREE.Mesh(new THREE.PlaneGeometry(8000,8000),new THREE.MeshStandardMaterial({color:0x2f6d8c,roughness:.18,metalness:.25}));water.rotation.x=-Math.PI/2;water.position.y=-1.2;root.add(water);
 root.add(terrain(3600,220,heightAt,(x,z,h,c)=>{const n=fbm(x/50,z/50);c.setRGB(.55+n*.2,.66+n*.2,.42+n*.1);if(h<-.3)c.setRGB(.8,.76,.6);},T.grass));
 // City floor (asphalt), connectors, expressway.
 const asphaltMat=new THREE.MeshStandardMaterial({map:T.asphalt,roughness:.88});T.asphalt.repeat.set(1,1);
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(half*2,half*2),asphaltMat);floor.rotation.x=-Math.PI/2;floor.position.y=.02;floor.receiveShadow=true;
 const fuv=floor.geometry.attributes.uv;for(let i=0;i<fuv.count;i++)fuv.setXY(i,fuv.getX(i)*half/8,fuv.getY(i)*half/8);root.add(floor);
 for(const [x,z,w,l] of [[0,-(half+EX)/2,W,EX-half],[0,(half+EX)/2,W,EX-half],[-(half+EX)/2,0,EX-half,W],[(half+EX)/2,0,EX-half,W]]){
  const m=new THREE.Mesh(new THREE.PlaneGeometry(w,l),asphaltMat);m.rotation.x=-Math.PI/2;m.position.set(x,.025,z);m.receiveShadow=true;const u=m.geometry.attributes.uv;for(let i=0;i<u.count;i++)u.setXY(i,u.getX(i)*w/16,u.getY(i)*l/16);root.add(m);}
 const hw=new THREE.Mesh(ribbon(L.ring,-EW-1.4,EW+1.4,.03,true,20),new THREE.MeshStandardMaterial({map:T.highway,roughness:.85}));hw.receiveShadow=true;root.add(hw);
 // Barriers (concrete, jersey-ish: two strips).
 const conc=new THREE.MeshStandardMaterial({color:0xc9c5bc,roughness:.85,side:THREE.DoubleSide});
 const strip=(pts,closed)=>{const a=new THREE.Mesh(wallStrip(pts,0,1.05,closed,6),conc);a.castShadow=a.receiveShadow=true;root.add(a);};
 strip(L.outer,true);
 {let run=[];const flush=()=>{if(run.length>1)strip(run,false);run=[];};for(let k=0;k<=L.inner.length;k++){const p=L.inner[k%L.inner.length];if(Math.min(Math.abs(p[0]),Math.abs(p[1]))<W/2+2)flush();else run.push(p);}flush();}
 // Blocks: sidewalks, parks, lots, buildings.
 const flat=new Flat(),marks=new Flat(),bld=[],trees=[];
 const tones=[0xd8d2c4,0xb9c2c9,0xc9b7a2,0x9fa9b5,0xe4ddd0,0x8d98a3].map(c=>new THREE.Color(c));
 for(const b of blocks){
  flat.box(b.x0,b.z0,b.x1,b.z1,.035,0xb3afa6);
  flat.box(b.x0+.4,b.z0+.4,b.x1-.4,b.z1-.4,.04,0xa8a49b);
  if(b.kind==='park'){flat.box(b.x0+5,b.z0+5,b.x1-5,b.z1-5,.045,0x5f8a3a);for(const t of b.trees)trees.push({x:t.x,z:t.z,s:t.s,r:t.x,hue:hash(t.x,t.z)});}
  else if(b.kind==='lot'){flat.box(b.x0+3,b.z0+3,b.x1-3,b.z1-3,.045,0x4a4c50);for(let k=0;k<12;k++){const x=b.x0+8+k*5.5;for(const z of [b.z0+9,b.z1-9])marks.rect(x,z,.15,5,0,.05,0xe8e8e0);}}
  for(const h of b.buildings)bld.push({...h,color:tones[h.tone],roof:new THREE.Color(0x55585d)});
 }
 // Lane markings: dashed white centre lines on every avenue between crossings, zebra crossings at each crossing.
 for(const c of roads){for(let i=0;i<roads.length-1;i++){const a=roads[i]+W/2+4,b=roads[i+1]-W/2-4;for(let s=a;s<b;s+=7){marks.rect(c,s+1.5,.18,3,0,.05,0xe6e6dc);marks.rect(s+1.5,c,3,.18,0,.05,0xe6e6dc);}}
  for(const d of roads){for(let k=-3;k<=3;k++){marks.rect(c+k*2,d-W/2-1.6,.9,2.6,0,.05,0xe6e6dc);marks.rect(c+k*2,d+W/2+1.6,.9,2.6,0,.05,0xe6e6dc);marks.rect(d-W/2-1.6,c+k*2,2.6,.9,0,.05,0xe6e6dc);marks.rect(d+W/2+1.6,c+k*2,2.6,.9,0,.05,0xe6e6dc);}}}
 root.add(flat.mesh(new THREE.MeshStandardMaterial({vertexColors:true,map:T.concrete,roughness:.9})));
 root.add(marks.mesh(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.7})));
 T.windows.repeat.set(1,1);
 const bm=new THREE.Mesh(mergedBoxes(bld,16,14),[new THREE.MeshStandardMaterial({map:T.windows,vertexColors:true,roughness:.55,metalness:.1}),new THREE.MeshStandardMaterial({vertexColors:true,roughness:.9})]);
 bm.castShadow=bm.receiveShadow=true;root.add(bm);
 // Rooftop units.
 const roofBits=new Flat();const ru=[];const R=rng(5);for(const h of bld)for(let k=0;k<3;k++)ru.push({x0:h.x0+3+R()*(h.x1-h.x0-9),z0:h.z0+3+R()*(h.z1-h.z0-9),h:h.h+1.2+R()*1.6,y0:h.h,color:new THREE.Color(0x8b9097)});
 ru.forEach(u=>{u.x1=u.x0+3+R()*3;u.z1=u.z0+2+R()*3;});
 const rm=new THREE.Mesh(mergedBoxes(ru,4,4),[new THREE.MeshStandardMaterial({vertexColors:true,roughness:.8}),new THREE.MeshStandardMaterial({vertexColors:true,roughness:.8})]);rm.castShadow=true;root.add(rm);
 // Trees between the city and the expressway are scenery behind the grass; give each a collision post.
 const RT=rng(77);for(let k=0;k<420;k++){const x=(RT()-.5)*EX*2,z=(RT()-.5)*EX*2;const m=Math.max(Math.abs(x),Math.abs(z));if(m<half+8||L.sd(x,z)>-EW-8||Math.min(Math.abs(x),Math.abs(z))<W/2+6)continue;trees.push({x,z,s:.8+RT()*.7,r:RT()*6,hue:RT()});L.world.addBox(x-.45,z-.45,x+.45,z+.45,'tree');}
 // Far hills: pines.
 const RP=rng(91),pines=[];for(let k=0;k<1800;k++){const x=(RP()-.5)*3000,z=(RP()-.5)*3000;const d=L.sd(x,z),h=heightAt(x,z);if(d<60||h<1)continue;pines.push({x,z,y:h-.2,s:.9+RP()*.8,r:RP()*6,hue:RP()});}
 root.add(roundTrees(trees),pineTrees(pines));
 // Expressway lights outside the outer barrier (unreachable).
 const poleG=new THREE.CylinderGeometry(.12,.16,10,6);poleG.translate(0,5,0);const armG=new THREE.BoxGeometry(3.4,.18,.3);armG.translate(-1.6,9.9,0);const lampG=new THREE.BoxGeometry(.9,.18,.4);lampG.translate(-3.1,9.78,0);
 const poles=[];for(let k=0;k<L.ring.length;k+=22){const f=L.ring[k];const out=L.outer[k];const dx=out[0]-f.x,dz=out[1]-f.z,l=Math.hypot(dx,dz);poles.push({x:out[0]+dx/l*1.2,z:out[1]+dz/l*1.2,r:Math.atan2(-dz,dx)});}
 const pm=new THREE.MeshStandardMaterial({color:0x7a8088,metalness:.6,roughness:.45});
 for(const g of [poleG,armG,lampG])root.add(instanced(g,pm,poles,(o,t)=>{o.position.set(t.x,0,t.z);o.rotation.y=t.r;}));
}

function buildSkidpad(L,root,T){
 const H=L.H;
 const heightAt=(x,z)=>{const d=Math.max(Math.abs(x),Math.abs(z))-H;if(d<40)return 0;return smooth(40,500,d)*(10+80*smooth(400,1200,d))*fbm(x/280+4,z/280+9);};
 root.add(terrain(3600,200,heightAt,(x,z,h,c)=>{const n=fbm(x/60,z/60);c.setRGB(.56+n*.25,.69+n*.22,.42+n*.12);},T.grass));
 const pad=new THREE.Mesh(new THREE.PlaneGeometry(H*2+8,H*2+8),new THREE.MeshStandardMaterial({map:T.asphalt,roughness:.85}));pad.rotation.x=-Math.PI/2;pad.position.y=.02;pad.receiveShadow=true;
 const u=pad.geometry.attributes.uv;for(let i=0;i<u.count;i++)u.setXY(i,u.getX(i)*(H*2+8)/16,u.getY(i)*(H*2+8)/16);root.add(pad);
 const lineMat=new THREE.MeshStandardMaterial({color:0xf0f0e8,roughness:.7});
 for(const c of L.circles){const r=new THREE.Mesh(new THREE.RingGeometry(c.r-.15,c.r+.15,128),lineMat);r.rotation.x=-Math.PI/2;r.position.set(c.x,.035,c.z);r.receiveShadow=true;root.add(r);}
 const fl=new Flat();for(let k=-3;k<=3;k++){fl.rect(k*50,60,.25,40,0,.035,0xf2c230);}fl.rect(0,110,250,.25,0,.035,0xf0f0e8);fl.rect(0,150,8,.4,0,.035,0xf0f0e8);
 root.add(fl.mesh(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.7})));
 // Tyre walls: stacks of three tyres every 0.72 m along the perimeter.
 const tyre=new THREE.CylinderGeometry(.42,.42,.28,10);const ts=[];
 for(const [ax,az,bx,bz] of [[-H,-H,H,-H],[H,-H,H,H],[H,H,-H,H],[-H,H,-H,-H]]){const l=Math.hypot(bx-ax,bz-az);for(let s=0;s<l;s+=.72)for(let k=0;k<2;k++)ts.push({x:ax+(bx-ax)*s/l,z:az+(bz-az)*s/l,y:.15+k*.29});}
 root.add(instanced(tyre,new THREE.MeshStandardMaterial({color:0x1a1a1a,roughness:.9}),ts,(o,t)=>o.position.set(t.x,t.y,t.z)));
 // Light towers and a control hut.
 const steel=new THREE.MeshStandardMaterial({color:0x6d737a,metalness:.6,roughness:.4});
 for(const [x,z] of [[-H-8,-H-8],[H+8,-H-8],[H+8,H+8],[-H-8,H+8]]){const p=new THREE.Mesh(new THREE.CylinderGeometry(.35,.5,22,8),steel);p.position.set(x,11,z);p.castShadow=true;root.add(p);const h=new THREE.Mesh(new THREE.BoxGeometry(4,2,.6),steel);h.position.set(x,22,z);h.lookAt(0,0,0);root.add(h);}
 const hut=new THREE.Mesh(new THREE.BoxGeometry(16,5,9),new THREE.MeshStandardMaterial({map:T.windows,roughness:.6}));hut.position.set(0,2.5,H+18);hut.castShadow=true;root.add(hut);
 const R=rng(3),trees=[];while(trees.length<2200){const x=(R()-.5)*2600,z=(R()-.5)*2600;if(Math.max(Math.abs(x),Math.abs(z))<H+30)continue;trees.push({x,z,y:heightAt(x,z)-.2,s:.8+R()*.8,r:R()*6,hue:R()});}
 root.add(pineTrees(trees));
}

// Traffic cones for the skidpad: simple pushable bodies. Returns {mesh, cones, update(dt, car), reset()}.
export function makeCones(list){
 const geo=new THREE.ConeGeometry(.22,.7,12);geo.translate(0,.35,0);const base=new THREE.BoxGeometry(.5,.05,.5);base.translate(0,.025,0);
 const mat=new THREE.MeshStandardMaterial({color:0xff6a10,roughness:.6});
 const m=new THREE.InstancedMesh(geo,mat,list.length),mb=new THREE.InstancedMesh(base,mat,list.length);m.castShadow=mb.castShadow=true;
 const cones=list.map(c=>({x0:c.x,z0:c.z,x:c.x,z:c.z,vx:0,vz:0,tilt:0,dir:0,spin:0}));
 const o=new THREE.Object3D();
 const write=()=>{cones.forEach((c,i)=>{o.position.set(c.x,c.tilt>.1?.18*Math.sin(c.tilt):0,c.z);o.rotation.set(0,0,0);o.rotateY(c.dir);o.rotateX(c.tilt);o.rotateY(c.spin);o.updateMatrix();m.setMatrixAt(i,o.matrix);mb.setMatrixAt(i,o.matrix);});m.instanceMatrix.needsUpdate=mb.instanceMatrix.needsUpdate=true;};
 write();const g=new THREE.Group();g.add(m,mb);
 return {group:g,cones,
  update(dt,car,circles){let hits=0;
   const fx=Math.sin(car.yaw),fz=-Math.cos(car.yaw);
   for(const c of cones){
    for(const off of circles){const cx=car.x+fx*off,cz=car.z+fz*off,dx=c.x-cx,dz=c.z-cz,d=Math.hypot(dx,dz);
     if(d<1.2&&d>1e-4){const nx=dx/d,nz=dz/d,r=car.yawRate||0,px=-(cz-car.z)*r,pz=(cx-car.x)*r,vx=car.vx+px,vz=car.vz+pz,vn=vx*nx+vz*nz;
      c.x=cx+nx*1.2;c.z=cz+nz*1.2;if(vn>0.3){c.vx=vx*1.1+nx*vn*.6;c.vz=vz*1.1+nz*vn*.6;if(vn>2&&c.tilt<.1){c.dir=Math.atan2(c.vx,c.vz);c.tilt=.01;}car.vx*=.997;car.vz*=.997;hits++;}}}
    if(c.tilt>0&&c.tilt<Math.PI/2)c.tilt=Math.min(Math.PI/2,c.tilt+dt*7);
    const sp=Math.hypot(c.vx,c.vz);if(sp>0){const ns=Math.max(0,sp-(c.tilt>0?9:6)*dt);c.vx*=ns/sp;c.vz*=ns/sp;c.x+=c.vx*dt;c.z+=c.vz*dt;c.spin+=sp*dt*.8;}
   }
   write();return hits;},
  reset(){for(const c of cones){c.x=c.x0;c.z=c.z0;c.vx=c.vz=0;c.tilt=0;c.spin=0;}write();}};
}
