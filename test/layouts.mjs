// Map sanity: the circuit never comes near itself, its rails never fold over in corners, every spawn is clear of walls.
import {LAYOUTS} from '../src/layouts.js';
let fail=0;const ok=(c,m)=>{console.log((c?'ok   ':'FAIL ')+m);if(!c)fail++;};
const segX=(a,b,c,d)=>{const o=(p,q,r)=>Math.sign((q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]));return o(a,b,c)!==o(a,b,d)&&o(c,d,a)!==o(c,d,b);};
const selfCross=(segs)=>{let n=0;for(let i=0;i<segs.length;i++)for(let j=i+2;j<segs.length;j++){if(i===0&&j===segs.length-1)continue;const s=segs[i],t=segs[j];if(segX([s.x1,s.z1],[s.x2,s.z2],[t.x1,t.z1],[t.x2,t.z2]))n++;}return n;};
for(const id of Object.keys(LAYOUTS)){
 const L=LAYOUTS[id]();const w=L.world;
 const c=w.contact(L.spawn.x,L.spawn.z,4);ok(!c,`${id}: spawn clear of walls`);ok(!w.offroadAt(L.spawn.x,L.spawn.z),`${id}: spawn on the road`);
 console.log(`     ${id}: ${w.segs.length} wall segments`);
 if(id==='circuit'){
  const C=L.center,n=C.length;console.log(`     length ${(L.length/1000).toFixed(2)} km`);
  let minR=1e9;C.forEach(f=>{if(Math.abs(f.ks)>1e-6)minR=Math.min(minR,1/Math.abs(f.ks));});ok(minR>L.railOff+4,`circuit: tightest corner radius ${minR.toFixed(1)} m > rail offset ${L.railOff}+4`);
  let minGap=1e9;for(let i=0;i<n;i+=2)for(let j=i+40;j<n;j+=2){if(n-(j-i)<40)continue;minGap=Math.min(minGap,Math.hypot(C[i].x-C[j].x,C[i].z-C[j].z));}
  ok(minGap>2*L.railOff+8,`circuit: closest approach of separate parts ${minGap.toFixed(1)} m`);
  const rails=[w.segs.slice(0,n),w.segs.slice(n,2*n)];rails.forEach((r,k)=>ok(selfCross(r)===0,`circuit: rail ${k} has no folds`));
 }
}
process.exit(fail?1:0);
