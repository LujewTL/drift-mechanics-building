// Drives the game in headless Edge (muted, own profile, cleaned up afterwards) and saves screenshots + telemetry.
// node test/shots.mjs [maps=circuit,city,skidpad] [outDir=test/out]
import fs from 'node:fs';import path from 'node:path';import {spawn,execSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const maps=(process.argv[2]||'circuit,city,skidpad').split(','),out=path.resolve(process.argv[3]||path.join(root,'test/out'));fs.mkdirSync(out,{recursive:true});
const prof=path.join(root,'test/.edge-profile'),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const edge=['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(f=>fs.existsSync(f));
const httpPort=5191,cdpPort=9361,W=+(process.env.W||1280),H=+(process.env.H||720);
const server=spawn(process.execPath,[path.join(root,'serve.mjs'),String(httpPort)],{stdio:'ignore'});
const gpu=process.env.GPU?[]:['--use-angle=swiftshader','--enable-unsafe-swiftshader'];
const launch=()=>spawn(edge,['--headless=new',`--remote-debugging-port=${cdpPort}`,`--user-data-dir=${prof}`,'--no-first-run','--mute-audio','--hide-scrollbars','--autoplay-policy=no-user-gesture-required',...gpu,'about:blank'],{stdio:'ignore'});
let br=launch();
let fail=0;
try{
 let targets;for(let i=0;i<300&&!targets?.some?.(x=>x.type==='page');i++){if(i===100){try{br.kill();}catch{}await sleep(1500);br=launch();}try{targets=await (await fetch(`http://127.0.0.1:${cdpPort}/json`)).json();}catch{await sleep(200);}}
 if(!targets)throw new Error('Edge did not start');
 const ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise((a,b)=>{ws.onopen=a;ws.onerror=b;});
 let id=0;const pend=new Map(),errs=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pend.has(m.id)){pend.get(m.id)(m);pend.delete(m.id);}
  else if(m.method==='Runtime.exceptionThrown')errs.push((m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text).slice(0,400));
  else if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='log')console.log('  page: '+m.params.args.map(a=>a.value).join(' '));
  else if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')errs.push('console: '+m.params.args.map(a=>a.value||a.description).join(' ').slice(0,300));};
 const send=(method,params={})=>new Promise(r=>{const i=++id;pend.set(i,r);ws.send(JSON.stringify({id:i,method,params}));});
 const ev=async e=>{const r=await send('Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true});if(r.result?.exceptionDetails)throw new Error(r.result.exceptionDetails.exception?.description||'eval failed');return r.result?.result?.value;};
 const shot=async name=>{const s=await send('Page.captureScreenshot',{format:'jpeg',quality:82});fs.writeFileSync(path.join(out,name+'.jpg'),Buffer.from(s.result.data,'base64'));};
 await send('Page.enable');await send('Runtime.enable');
 await send('Emulation.setDeviceMetricsOverride',{width:W,height:H,deviceScaleFactor:1,mobile:false});
 if(maps[0]==='menu'){await send('Page.navigate',{url:`http://127.0.0.1:${httpPort}/?debug=1`});await sleep(15000);await shot('menu');maps.length=0;}
 for(const m of maps){
  errs.length=0;const t0=Date.now();
  await send('Page.navigate',{url:`http://127.0.0.1:${httpPort}/?autostart=1&debug=1&map=${m}`});
  for(let i=0;i<600;i++){await sleep(150);if(await ev('!!(window.__slip&&window.__slip.map()&&window.__slip.map().id===' + JSON.stringify(m)+')').catch(()=>false))break;}
  console.log(`${m}: loaded in ${((Date.now()-t0)/1000).toFixed(1)} s`);
  if(!(await ev('!!window.__slip').catch(()=>false)))throw new Error('page did not start: '+([...new Set(errs)].join(' | ')||'no errors reported')+' | readyState '+(await ev('document.readyState').catch(e=>e.message)));
  await ev('window.__slip.hold(true);1');
  // Scenario: launch, then a handbrake entry into a right-hand power slide, counter-steer, and a transition left.
  const plan=process.env.PLAN||'launch';
  await ev(`(()=>{const P=${JSON.stringify(plan)};let ph=0,n=0;const s=window.__slip;
   s.setAutopilot(()=>{const k=s.phys.kmh;n++;
    if(ph===0){if(k>(P==='donut'?25:85)||n>600){ph=1;n=0;}return {up:true};}
    if(P==='donut')return {up:true,right:true};
    if(ph===1){if(n>=20){ph=2;n=0;}return {up:true,right:true,handbrake:true};}
    if(ph===2){if(n>=80){ph=3;n=0;}return {up:true,right:true};}
    if(ph===3){if(n>=36){ph=4;n=0;}return {up:true,left:true};}
    if(ph===4){if(n>=70){ph=5;n=0;}return {up:true,left:true};}
    return {up:n%20<12,right:n%60<30,left:n%60>=30};});})();1`);
  const tele=[];
  const marks=[['a-start',1],['b-launch',150],['c-entry',40],['d-slide',35],['e-slide2',35],['f-switch',45],['g-after',60]];
  for(const [name,ticks] of marks){
   const r0=Date.now();await ev(`window.__slip.step(${ticks});window.__slip.render();1`);await ev('new Promise(r=>requestAnimationFrame(()=>r(1)))');
   const t=await ev(`(()=>{const p=window.__slip.phys,S=window.__slip.S;return {kmh:+p.kmh.toFixed(1),slip:+p.slipDeg.toFixed(1),gear:p.gear,rpm:p.rpm,x:+S.car.x.toFixed(1),z:+S.car.z.toFixed(1),chain:Math.round(window.__slip.score.chain),calls:window.__slip.info().calls,tris:window.__slip.info().triangles};})()`);
   tele.push(`${name}: ${JSON.stringify(t)} (${Date.now()-r0} ms)`);await shot(`${m}-${name}`);
  }
  console.log(tele.map(s=>'  '+s).join('\n'));
  if(errs.length){fail++;console.log('  ERRORS:\n   '+[...new Set(errs)].join('\n   '));}
 }
}catch(e){fail++;console.error('harness error',e);}
finally{
 try{br.kill();}catch{}server.kill();
 try{execSync(`powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \\"name='msedge.exe'\\" | Where-Object { $_.CommandLine -like '*edge-profile*' -and $_.CommandLine -like '*SlipAngle*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"`,{stdio:'ignore'});}catch{}
 await sleep(800);try{fs.rmSync(prof,{recursive:true,force:true});}catch{}
}
console.log(fail?'FAILED':'done',out);process.exit(fail?1:0);
