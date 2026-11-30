// Drift tuning panel (T while driving): physics sliders that change DRIFT live, a "?" on each explaining it, saved in the
// browser. "Copy settings" puts the values on the clipboard so they can be made the defaults in src/physics.js.
import {DRIFT,DRIFT_DEFAULTS} from './physics.js';

export const DRIFT_INFO=[
 ['counterAssist','Hands-off counter-steer',0,1,.05,'',
  'What the front wheels do in the brief moments you are NOT pressing a steering key mid-drift (between taps): they swing towards the slide on their own, like a real steering wheel spinning through loose hands (caster), which helps hold and catch the drift. Press a key and your key takes over completely. After a longer let-go, Let-go wheel follow takes over so the car keeps facing where it points.'],
 ['maxLock','Counter-steer lock',20,70,1,'°',
  'How far the wheels turn when you press the key AGAINST the slide (counter-steer) while drifting. Real drift cars run 50-70° with angle kits. More = you can catch deeper angles and save near-spins. Less = once the car is very sideways, the wheels cannot catch it.'],
 ['intoLock','Into-the-turn lock',4,30,.5,'°',
  'How far the wheels turn when you press the key INTO the turn while drifting. This is the "more angle" key: it swings the nose further in. Higher = big, fast angle changes but easy to over-rotate and spin. Lower = small, careful adjustments.'],
 ['steerAtSpeed','Steering at speed',3,20,.5,'°',
  'How far the keys turn the wheels when you are driving normally (not drifting) at 100 km/h; at 200 km/h it is 80% of this. Low = calm and stable on straights. High = sharp turn-in that throws the car into a drift easily, but twitchy at speed.'],
 ['steerSpeed','Steering speed',2,15,.5,'',
  'How fast the wheels move when you press or switch keys. Low = smooth, a quick tap only turns the wheels a little (good for fine corrections). High = instant full lock on every tap (snappy but harder to be precise).'],
 ['frontGrip','Front grip',.7,1.3,.01,'×',
  'Grip of the front tyres. They pull the nose around, both turning in and counter-steering. More = sharper turn-in and stronger counter-steer. Too much compared with the rear = the car over-rotates and feels nervous.'],
 ['rearGrip','Rear grip',.7,1.3,.01,'×',
  'Grip of the rear tyres. Lower = the rear breaks loose easily (easy entries, but spins more easily). Higher = planted, needs more gas, a harder flick or the handbrake to start a drift.'],
 ['slideGrip','Grip while sliding',.4,1,.01,'',
  'How much grip the rear tyres keep once they are sliding (1 = none lost). The main ice-vs-glue setting. Low = icy, the rear slides wide and keeps rotating. High = glued, slides are short and hard to keep going.'],
 ['breakaway','Breakaway angle',2,12,.25,'°',
  'The slip angle where a tyre reaches maximum grip before it starts to slide. Small = lets go early and suddenly (twitchy). Large = the tyre twists further before letting go, so slides build up gently with more warning.'],
 ['yawInertia','Car weight (rotation)',600,3500,50,'',
  'How heavy the car feels when it rotates (yaw inertia, kg·m²; a real 1300 kg car is about 1500-2500). Low = the car flicks around instantly and spins fast. High = rotations build up slowly and carry more momentum, so drifts feel weighty and transitions take longer.'],
 ['yawDamping','Rotation damping',0,6,.1,'',
  'How much the car resists spinning faster (like angular drag in many drift games). It slows the rotation down, but never holds the angle for you. 0 = pure physics: once it starts rotating, it keeps going. Higher = spins build up slower, giving you time to catch them.'],
 ['speedLoss','Speed loss in drift',0,4,.1,'×',
  'How much speed the car loses while it is sideways (tyre scrub). Only the sideways part of the motion drains speed, and it grows with the square of it: a shallow slide barely slows you (you can speed up mid-drift), a deep 60-90° slide scrubs hard. Low = long fast drifts. High = drifts slow down quickly.'],
 ['power','Engine power',.4,1.8,.05,'×',
  'Engine power compared with stock (380 kW). More power spins the rear tyres more easily, pushing the back out so you can hold the angle with the gas. Less power = drifts are harder to keep going.'],
 ['lowGearPunch','Low-gear punch',0,5,.05,'',
  'Extra engine torque in 1st and 2nd gear (a quarter of it in 3rd; higher gears unchanged). 3 = four times stock torque. It works while the car roughly faces where it is going (full below 30° of slide, gone by 60°), so it blasts you out of corners and drift exits, but does not spin the tyres up while you are saving a deep slide. 0 = stock torque.'],
 ['tractionGrip','Traction grip',1,2,.05,'×',
  'Extra forward grip for the rear tyres while they are NOT sliding sideways and you are NOT steering (launches, straight-line acceleration, corner exits). It fades out as you turn in or the car goes sideways, so turning in with gas still kicks the rear out. Higher = faster 0-100 km/h.'],
 ['lowGearTraction','Low-gear traction',0,2.5,.05,'',
  'Extra traction in 1st and 2nd gear on top of Traction grip (same rules: straight ahead, not sliding). Makes launches and exits from slow corners hook up harder. 0 = same traction as the other gears.'],
 ['dampFrom','Damping starts at',0,30,1,'°',
  'The slide angle where Rotation damping starts to work (it reaches full strength 20° later). Higher = small slides and turn-ins rotate freely, so drifts are easier to start without the handbrake, but normal corners get looser. Lower = the car is calmer in normal corners, but harder to throw into a drift.'],
  ['lowGearDrive','Low-gear drive',0,3,.05,'',
  'In 1st and 2nd, how much a spinning rear tyre pushes the car the way it is FACING instead of the way it is sliding. Higher = dropping to a low gear mid-drift drives the car forward out of the slide. The tyre does not get more grip, only its push is pointed more along the nose. 0 = normal tyre behaviour.'],
  ['driftExit','Drift exit help',0,2,.05,'',
  'At low speed (full below 80 km/h, gone by 140), when the car is mostly facing where it is going and you are not steering into the slide, the rear wheelspin is eased back so the tyres hook up: the slide fades away smoothly and the power goes into accelerating. 0 = off (the slide only ends when you catch it).'],
 ['exitAngle','Exit help below',15,90,1,'°',
  'Drift exit help starts working once the rear is sliding less than this angle (full strength at half of it). Higher = the car straightens and accelerates out of deeper slides on its own. Lower = only small leftover slides fade by themselves.'],
 ['firstGearPunch','1st gear punch',0,3,.05,'',
  'Extra torque in 1st gear only, on top of Low-gear punch. Makes the throttle in 1st much more powerful for launches and slow hairpins.'],
 ['firstGearTraction','1st gear traction',0,1.5,.05,'',
  'Extra forward grip in 1st gear only (straight ahead, not sliding), on top of the other traction settings. Higher = harder launches without wheelspin.'],
 ['firstGearGrip','1st gear grip',.8,1.5,.01,'×',
  'Rear tyre grip in 1st gear (sideways too). Higher = the car sticks better in slow corners and hairpins in 1st; lower = 1st gear slides more easily.'],
  ['lowGearGrip','Low-gear grip',.8,2,.01,'×',
  'Rear tyre grip in 1st and 2nd gear (sideways too). This is the save button: if a fast drift is sliding out, counter-steer and drop to 1st or 2nd, and the rear bites, pulls the car straight and drives it forward. Higher = stronger saves and more grip in slow corners, but low-speed drifts in 2nd need more gas or handbrake.'],
  ['reverseLock','Reverse steering lock',15,60,1,'°',
  'How far the front wheels turn in reverse gear, at any speed. Higher = tighter reverse turns and J-turns.'],
 ['reverseFrontGrip','Reverse front grip',.2,1,.01,'×',
  'Front tyre grip while reversing. Lower = turning hard in reverse swings the nose round into a J-turn (a spinning 180); higher = reverse just turns tightly.'],
  ['deepRotRate','Deep-angle rotation speed',30,300,5,'°/s',
  'Past about 70° of slide (fully from 100°) the keys control how fast the car rotates: right = clockwise, left = anticlockwise, at up to this speed; no key = the rotation eases to a stop and the car holds its angle. There is no limit on how far round you can go. Higher = faster rotation (easier 180s and 360s); lower = slower and easier to manage.'],
 ['deepRotResp','Deep-angle response',.5,12,.1,'',
  'How quickly the rotation reacts to your keys at deep angles. Low = smooth and floaty, the car eases into and out of rotating. High = the rotation follows your keys almost instantly.'],
 ['deepGrip','Grip past 90°',.1,1,.01,'',
  'How much grip the tyres keep while the car is sideways or backwards (fades in gradually from 90° to 150°, and back as you straighten up). Low = the car glides on its momentum and keeps more speed through big rotations. 1 = full grip, big rotations scrub off speed fast.'],
  ['driftSteerRate','Drift steering speed',0,200,5,'°/s',
  'How fast the arrow keys rotate the car while it is drifting (from about 10° of slide up to 70°; past that the deep-angle control takes over). Pressing into the turn swings the nose further in, counter-steer swings it back out, on top of what the front tyres do. Only works while a key is pressed, so hands-off you still hold the drift yourself. 0 = tyres only (slow, heavy steering mid-drift).'],
 ['driftSteerResp','Drift steering response',.5,12,.1,'',
  'How quickly the drift steering reacts to a key press. Low = smooth and gradual. High = snappy, the car follows your taps almost instantly (easier to over-rotate).'],
  ['releaseHold','Let-go rotation stop',0,30,.5,'',
  'When you let go of left/right (for more than about 0.1 s) mid-drift, how strongly the car stops rotating, so it keeps facing where it points and then drives off that way. 0 = off (the car swings back towards its old direction of travel). Higher = it locks onto its heading almost instantly.'],
 ['releaseCaster','Let-go wheel follow',0,1,.05,'',
  'After you let go of the steering for more than about 0.15 s, how much the front wheels still swing to follow the slide (as a share of Hands-off counter-steer). Low = the wheels point nearly straight, so the car holds the direction it faces. 1 = the wheels keep following the slide and the car swings back towards its direction of travel.'],
  ['driftCarve','Drift carve',0,2.5,.05,'',
  'How strongly a drift carries the car round the turn: while sliding, the direction of travel swings towards where the nose points (faster the bigger the slide), without losing speed. 0 = pure tyre physics (at speed the car slides sideways along its old line until it slows and grips). Higher = the drift pulls you round the corner more, but the slide angle shrinks faster (hold it with the keys).'],
];

const KEY='slip-angle-drift-v18';
export function loadDrift(){try{const s=JSON.parse(localStorage.getItem(KEY)||'{}');for(const k in DRIFT_DEFAULTS)if(typeof s[k]==='number')DRIFT[k]=s[k];}catch{}}
const saveDrift=()=>{try{localStorage.setItem(KEY,JSON.stringify(DRIFT));}catch{}};

export function buildTuner(root,toast){
 root.innerHTML=`<div class="tn-head"><b>DRIFT SETTINGS</b><span class="tn-sub">changes apply instantly · T to hide</span></div><div class="tn-rows"></div>
  <div class="tn-btns"><button class="tn-copy">COPY SETTINGS</button><button class="tn-reset">RESET</button></div>`;
 const rows=root.querySelector('.tn-rows'),inputs={};
 const fmt=(v,step,unit)=>(step<1?v.toFixed(step<.05?2:step<.5?2:1):String(v))+unit;
 for(const [k,label,min,max,step,unit,info] of DRIFT_INFO){
  const r=document.createElement('div');r.className='tn-row';
  r.innerHTML=`<div class="tn-top"><span class="tn-label">${label}</span><button class="tn-q" title="What does this do?">?</button><span class="tn-val"></span></div>
   <input type="range" min="${min}" max="${max}" step="${step}"><div class="tn-info">${info}<br><i>Default: ${fmt(DRIFT_DEFAULTS[k],step,unit)}</i></div>`;
  const inp=r.querySelector('input'),val=r.querySelector('.tn-val');
  const show=()=>{val.textContent=fmt(DRIFT[k],step,unit);val.classList.toggle('changed',DRIFT[k]!==DRIFT_DEFAULTS[k]);};
  inp.value=DRIFT[k];show();
  inp.oninput=()=>{DRIFT[k]=+inp.value;show();saveDrift();};
  inp.onchange=()=>inp.blur(); // hand the arrow keys back to the car
  inp.onpointerup=()=>inp.blur();
  r.querySelector('.tn-q').onclick=e=>{e.currentTarget.blur();r.classList.toggle('open');};
  inputs[k]={inp,show};rows.appendChild(r);
 }
 root.querySelector('.tn-copy').onclick=e=>{e.currentTarget.blur();const t=JSON.stringify(DRIFT);
  (navigator.clipboard?.writeText(t)||Promise.reject()).then(()=>toast('SETTINGS COPIED'),()=>{prompt('Copy these settings:',t);});};
 root.querySelector('.tn-reset').onclick=e=>{e.currentTarget.blur();Object.assign(DRIFT,DRIFT_DEFAULTS);saveDrift();for(const k in inputs){inputs[k].inp.value=DRIFT[k];inputs[k].show();}toast('DRIFT SETTINGS RESET');};
}
