// Writes tuned values (JSON file) into CAR_DRIVE in src/physics.js, 5 significant digits. node test/apply-tune.mjs best.json
import fs from 'node:fs';
const vals=JSON.parse(fs.readFileSync(process.argv[2],'utf8')),f=new URL('../src/physics.js',import.meta.url);let t=fs.readFileSync(f,'utf8');
const a=t.indexOf('const CAR_DRIVE={'),b=t.indexOf('};',a);let block=t.slice(a,b);
for(const [k,v] of Object.entries(vals)){
 const s=String(+(+v).toPrecision(5)).replace(/^0\./,'.');
 const re=new RegExp('([,{ ])'+k+':[^,}\\n]+');
 if(!re.test(block))throw new Error('no key '+k);
 block=block.replace(re,'$1'+k+':'+s);
}
fs.writeFileSync(f,t.slice(0,a)+block+t.slice(b));console.log('applied',Object.keys(vals).length,'values');
