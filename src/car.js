// The player's car: an original four-door sports sedan, lofted from cross-sections (plan taper, tumblehome, wheel arches).
// Local frame: forward = -z, right = +x, up = +y; the centre of mass sits at z = 0 (front axle 1.555 m ahead, rear 1.43 m behind,
// matching the physics model).
import * as THREE from 'three';

export const AXLE_FRONT=1.5548,AXLE_REAR=1.43,TRACK=1.58,WHEEL_R=.335;

// Smooth interpolation through a table of [s, value] knots.
const curve=(tab,s)=>{if(s<=tab[0][0])return tab[0][1];for(let i=1;i<tab.length;i++)if(s<=tab[i][0]){const [a,va]=tab[i-1],[b,vb]=tab[i],t=(s-a)/(b-a),u=t*t*(3-2*t);return va+(vb-va)*u;}return tab[tab.length-1][1];};
// Body lines, s = metres forward of the centre of mass.
const TOP=[[-2.33,.6],[-2.29,.8],[-2.2,.93],[-1.9,.99],[-1.25,1.0],[.8,.985],[1.5,.93],[2.05,.84],[2.33,.72],[2.4,.56]];
const BOT=[[-2.33,.38],[-2.2,.28],[2.2,.27],[2.4,.36]];
const HALF=[[-2.33,.8],[-2.15,.905],[-1.6,.925],[1.3,.925],[2.0,.895],[2.3,.82],[2.4,.72]];
const ROOF=[[-1.27,1.0],[-1.05,1.13],[-.62,1.36],[-.2,1.415],[.25,1.405],[.55,1.25],[.93,.985]];
const ARCH_R=.445,ARCH_Y=WHEEL_R+.035;
// Lofts closed cross-sections (from section(s) -> half outline bottom-centre..top-centre as [x,y]) along s, with end caps.
function loft(s0,s1,n,section){
 // Mirror every point that is off the centre line (x = 0), so open half outlines (the roof skin starts at the side)
 // come out symmetrical too (owner 2026-11-30: the roof panel used to miss its left edge).
 const rows=[];for(let i=0;i<=n;i++){const s=s0+(s1-s0)*i/n,h=section(s),ring=h.concat(h.slice().reverse().filter(([x])=>Math.abs(x)>1e-9).map(([x,y])=>[-x,y]));rows.push({s,ring});}
 const M=rows[0].ring.length,pos=[],idx=[];
 rows.forEach(r=>r.ring.forEach(([x,y])=>pos.push(x,y,-r.s)));
 for(let i=0;i<n;i++)for(let j=0;j<M;j++){const a=i*M+j,b=i*M+(j+1)%M,c=a+M,d=b+M;idx.push(a,c,b,b,c,d);}
 const base=pos.length/3;
 for(const [k,flip] of [[0,true],[n,false]]){const r=rows[k];let cx=0,cy=0;r.ring.forEach(([x,y])=>{cx+=x;cy+=y;});cx/=M;cy/=M;const c0=pos.length/3;pos.push(cx,cy,-r.s);
  r.ring.forEach(([x,y])=>pos.push(x,y,-r.s));for(let j=0;j<M;j++){const a=c0+1+j,b=c0+1+(j+1)%M;flip?idx.push(c0,a,b):idx.push(c0,b,a);}}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();return g;
}
function bodyGeometry(){
 return loft(-2.33,2.4,96,s=>{
  const hw=curve(HALF,s),yt=curve(TOP,s);let yb=curve(BOT,s);
  for(const ax of [AXLE_FRONT,-AXLE_REAR]){const d=Math.abs(s-ax);if(d<ARCH_R)yb=Math.max(yb,ARCH_Y+Math.sqrt(ARCH_R*ARCH_R-d*d));}
  const H=Math.max(.05,yt-yb);
  return [[0,yb],[hw-.16,yb],[hw-.035,yb+Math.min(.06,H*.3)],[hw,yb+H*.22],[hw+.012,yb+H*.48],[hw-.008,yb+H*.76],[hw-.07,yt-.035],[hw-.2,yt],[hw*.5,yt+.022],[0,yt+.026]];
 });
}
function greenhouse(s0=-1.27,s1=.93,skin=0){
 return loft(s0,s1,40,s=>{
  const yg=curve(TOP,s)-.01,top=Math.max(yg,curve(ROOF,s))+skin,wb=curve(HALF,s)-.1,wt=.62+skin;
  const pts=[[0,yg],[wb,yg],[wb-.02,Math.min(top,yg+.05)],[wt+.05,Math.max(yg,top-.08)],[wt-.04,Math.max(yg,top-.012)],[wt*.5,top+.012],[0,top+.016]];
  return skin?pts.slice(3):pts;
 });
}

export function makeCar(color=0x2f45d8){
 const root=new THREE.Group(),body=new THREE.Group();root.add(body);
 const paint=new THREE.MeshPhysicalMaterial({color,metalness:.6,roughness:.3,clearcoat:1,clearcoatRoughness:.06});
 const black=new THREE.MeshStandardMaterial({color:0x111214,roughness:.6,metalness:.2});
 const trim=new THREE.MeshStandardMaterial({color:0x17181b,roughness:.35,metalness:.5});
 const glass=new THREE.MeshPhysicalMaterial({color:0x0a0d12,metalness:.1,roughness:.04,clearcoat:1,clearcoatRoughness:.02});
 const chrome=new THREE.MeshStandardMaterial({color:0xcfd3d8,metalness:1,roughness:.18});
 const tailMat=new THREE.MeshPhysicalMaterial({color:0x8a0c0c,emissive:0xff1a10,emissiveIntensity:.35,roughness:.12,clearcoat:1});
 const headMat=new THREE.MeshPhysicalMaterial({color:0xdfe6ee,emissive:0xd8e6ff,emissiveIntensity:.25,roughness:.08,metalness:.5,clearcoat:1});
 const revMat=new THREE.MeshStandardMaterial({color:0xdddddd,emissive:0xffffff,emissiveIntensity:0,roughness:.3});
 const add=(g,m,x=0,y=0,z=0,parent=body)=>{const o=new THREE.Mesh(g,m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;};

 add(bodyGeometry(),paint);
 add(greenhouse(),glass);
 add(greenhouse(-.66,.36,.008),paint);
 // Front: grille, intake, headlights.
 add(new THREE.BoxGeometry(1.0,.17,.08),trim,0,.6,-2.36);
 add(new THREE.BoxGeometry(1.36,.15,.1),black,0,.4,-2.36);
 for(const sx of [-1,1]){const h=add(new THREE.BoxGeometry(.42,.11,.16),headMat,sx*.6,.71,-2.27);h.rotation.set(.45,sx*.3,0);}
 // Rear: lights, plate, diffuser, exhausts.
 for(const sx of [-1,1]){const l=add(new THREE.BoxGeometry(.5,.13,.12),tailMat,sx*.56,.79,2.23);l.rotation.x=-.55;l.rotation.y=-sx*.12;
  add(new THREE.BoxGeometry(.08,.11,.3),tailMat,sx*.86,.79,2.06);add(new THREE.BoxGeometry(.13,.05,.05),revMat,sx*.3,.79,2.27).rotation.x=-.55;}
 add(new THREE.BoxGeometry(.5,.12,.02),new THREE.MeshStandardMaterial({color:0xf2f2ea,roughness:.6}),0,.52,2.335);
 add(new THREE.BoxGeometry(1.5,.12,.32),black,0,.31,2.18);
 for(const sx of [-1,1]){const e=add(new THREE.CylinderGeometry(.05,.05,.2,14),chrome,sx*.5,.32,2.3);e.rotation.x=Math.PI/2;}
 // Wing on two stands.
 add(new THREE.BoxGeometry(1.6,.035,.3),paint,0,1.17,1.98).rotation.x=-.1;
 for(const sx of [-.5,.5])add(new THREE.BoxGeometry(.04,.18,.1),trim,sx,1.07,2.0);
 for(const sx of [-.81,.81])add(new THREE.BoxGeometry(.03,.13,.34),trim,sx,1.17,1.98);
 // Mirrors, side skirts.
 for(const sx of [-1,1]){add(new THREE.BoxGeometry(.2,.11,.13),paint,sx*.96,1.03,-.72);add(new THREE.BoxGeometry(.04,.08,2.1),black,sx*.92,.3,-.05);}

 // Wheels.
 const tyreG=new THREE.CylinderGeometry(WHEEL_R,WHEEL_R,.25,28);tyreG.rotateZ(Math.PI/2);
 const sideG=new THREE.CylinderGeometry(WHEEL_R*.995,WHEEL_R*.995,.255,28,1,true);sideG.rotateZ(Math.PI/2);
 const rimG=new THREE.CylinderGeometry(.215,.215,.05,24);rimG.rotateZ(Math.PI/2);
 const hubG=new THREE.CylinderGeometry(.05,.05,.07,10);hubG.rotateZ(Math.PI/2);
 const spokeG=new THREE.BoxGeometry(.035,.2,.04);
 const tyreMat=new THREE.MeshStandardMaterial({color:0x151515,roughness:.92});
 const rimMat=new THREE.MeshStandardMaterial({color:0x9da3aa,metalness:.85,roughness:.28});
 const caliper=new THREE.MeshStandardMaterial({color:0xd0141a,roughness:.4});
 const wheels=[];
 for(const [z,front] of [[-AXLE_FRONT,true],[AXLE_REAR,false]])for(const side of [-1,1]){
  const pivot=new THREE.Group();pivot.position.set(side*TRACK/2,WHEEL_R,z);root.add(pivot);
  const cal=new THREE.Mesh(new THREE.BoxGeometry(.06,.14,.2),caliper);cal.position.set(-side*.02,.1,front?.08:-.08);pivot.add(cal);
  const spin=new THREE.Group();pivot.add(spin);
  const t=new THREE.Mesh(tyreG,tyreMat);t.castShadow=true;spin.add(t);
  const r=new THREE.Mesh(rimG,rimMat);r.position.x=side*.105;spin.add(r);
  const hb=new THREE.Mesh(hubG,chrome);hb.position.x=side*.13;spin.add(hb);
  for(let k=0;k<5;k++){const sp=new THREE.Mesh(spokeG,rimMat);sp.position.x=side*.12;sp.rotation.x=k/5*Math.PI*2;sp.translateY(.1);spin.add(sp);}
  wheels.push({pivot,spin,front,side});
 }
 // Soft contact shadow under the car (helps when the sun shadow is far away).
 const sh=new THREE.Mesh(new THREE.PlaneGeometry(2.3,5),new THREE.MeshBasicMaterial({map:blobTexture(),transparent:true,depthWrite:false,opacity:.55}));
 sh.rotation.x=-Math.PI/2;sh.position.y=.03;sh.renderOrder=1;root.add(sh);

 const state={pitch:0,roll:0};
 return {root,body,wheels,paint,setColor(c){paint.color.set(c);},
  // Visual update. phys = physics output, S = sim state, dt seconds.
  update(dt,{steerAngle,frontSpeed,rearW,ax,ay,braking,reverse}){
   for(const w of wheels){if(w.front)w.pivot.rotation.y=-steerAngle;w.spin.rotation.x-=(w.front?frontSpeed:rearW)/WHEEL_R*dt;}
   // Body pitch/roll from accelerations (springs, purely visual).
   const tp=THREE.MathUtils.clamp(ax*.0085,-.06,.06),tr=THREE.MathUtils.clamp(ay*.0115,-.1,.1),k=1-Math.exp(-dt*5);
   state.pitch+=(tp-state.pitch)*k;state.roll+=(tr-state.roll)*k;body.rotation.x=state.pitch;body.rotation.z=state.roll;
   tailMat.emissiveIntensity=braking?2.6:.35;revMat.emissiveIntensity=reverse?2:0;
  }};
}
function blobTexture(){
 const c=document.createElement('canvas');c.width=64;c.height=128;const g=c.getContext('2d');
 const grd=g.createRadialGradient(32,64,4,32,64,62);grd.addColorStop(0,'rgba(0,0,0,.9)');grd.addColorStop(.6,'rgba(0,0,0,.45)');grd.addColorStop(1,'rgba(0,0,0,0)');
 g.setTransform(1,0,0,2,0,-64);g.fillStyle=grd;g.fillRect(0,0,64,128);const t=new THREE.CanvasTexture(c);return t;
}
