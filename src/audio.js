// Synthesized sound: a four-cylinder engine following the model's RPM and throttle, tyre squeal from slip,
// wind, gear-shift pops and crash thuds. Starts on the first user gesture.
export class CarAudio{
 constructor(){this.ctx=null;this.muted=false;this.vol=.8;}
 start(){
  if(this.ctx){this.ctx.resume();return;}
  const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
  const c=this.ctx=new AC();
  this.master=c.createGain();this.master.gain.value=this.muted?0:this.vol;
  const comp=c.createDynamicsCompressor();comp.threshold.value=-14;comp.ratio.value=4;this.master.connect(comp).connect(c.destination);
  // Engine: two detuned saws at the firing frequency + a sub square, shaped, through a throttle-dependent low-pass.
  this.eng=c.createGain();this.eng.gain.value=0;
  this.engLP=c.createBiquadFilter();this.engLP.type='lowpass';this.engLP.Q.value=4;
  const shaper=c.createWaveShaper();const curve=new Float32Array(1024);for(let i=0;i<1024;i++){const x=i/511.5-1;curve[i]=Math.tanh(x*2.6);}shaper.curve=curve;
  this.oscs=[['sawtooth',1,.38],['sawtooth',1.006,.3],['square',.5,.28],['sawtooth',2,.1]].map(([type,mul,g])=>{const o=c.createOscillator();o.type=type;const gn=c.createGain();gn.gain.value=g;o.connect(gn).connect(shaper);o.start();return {o,mul};});
  shaper.connect(this.engLP).connect(this.eng).connect(this.master);
  // Rumble wobble (uneven firing).
  this.lfo=c.createOscillator();this.lfo.frequency.value=9;const lg=c.createGain();lg.gain.value=.08;this.lfo.connect(lg).connect(this.eng.gain);this.lfo.start();
  // Noise source shared by tyres and wind.
  const nb=c.createBuffer(1,c.sampleRate*2,c.sampleRate),d=nb.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;this.noiseBuf=nb;
  const noise=()=>{const s=c.createBufferSource();s.buffer=nb;s.loop=true;s.start();return s;};
  this.tyre=c.createGain();this.tyre.gain.value=0;const bp=c.createBiquadFilter();bp.type='bandpass';bp.frequency.value=1100;bp.Q.value=7;this.tyreBP=bp;
  const bp2=c.createBiquadFilter();bp2.type='bandpass';bp2.frequency.value=2300;bp2.Q.value=9;this.tyreBP2=bp2;
  const n1=noise();n1.connect(bp).connect(this.tyre);n1.connect(bp2).connect(this.tyre);this.tyre.connect(this.master);
  this.wind=c.createGain();this.wind.gain.value=0;const wl=c.createBiquadFilter();wl.type='lowpass';wl.frequency.value=600;noise().connect(wl).connect(this.wind).connect(this.master);
  this.rpmS=900;
 }
 setMuted(m){this.muted=m;if(this.master)this.master.gain.setTargetAtTime(m?0:this.vol,this.ctx.currentTime,.05);}
 update(o){
  if(!this.ctx)return;const c=this.ctx,t=c.currentTime;
  const rpm=o.rpm||900,f=rpm/60*2;// firing frequency of a four-cylinder
  for(const {o:osc,mul} of this.oscs)osc.frequency.setTargetAtTime(f*mul,t,.012);
  const load=o.throttle?1:.25,limiter=rpm>7450&&o.throttle;
  this.engLP.frequency.setTargetAtTime(380+rpm*.22+(o.throttle?rpm*.35:0),t,.03);
  this.eng.gain.setTargetAtTime((.16+.2*load+rpm/7600*.18)*(limiter?(Math.random()<.5?.45:1):1)*(o.paused?0:1),t,.02);
  this.lfo.frequency.setTargetAtTime(f*.25,t,.05);
  const sq=Math.min(1,Math.max(0,o.squeal))*(o.paused?0:1);
  this.tyre.gain.setTargetAtTime(sq*.32,t,.05);this.tyreBP.frequency.setTargetAtTime(900+sq*500+Math.random()*80,t,.05);
  this.wind.gain.setTargetAtTime(Math.min(.25,(o.kmh/250)**2*.3)*(o.paused?0:1),t,.1);
 }
 pop(){ // shift / backfire
  if(!this.ctx)return;const c=this.ctx,s=c.createBufferSource();s.buffer=this.noiseBuf;const g=c.createGain(),lp=c.createBiquadFilter();lp.type='lowpass';lp.frequency.value=700;
  g.gain.setValueAtTime(.5,c.currentTime);g.gain.exponentialRampToValueAtTime(.001,c.currentTime+.12);s.connect(lp).connect(g).connect(this.master);s.start(c.currentTime,Math.random());s.stop(c.currentTime+.15);
 }
 crash(strength){
  if(!this.ctx)return;const c=this.ctx,s=c.createBufferSource();s.buffer=this.noiseBuf;const g=c.createGain(),lp=c.createBiquadFilter();lp.type='lowpass';lp.frequency.value=420+strength*60;
  const v=Math.min(1,strength/12);g.gain.setValueAtTime(v*.9,c.currentTime);g.gain.exponentialRampToValueAtTime(.001,c.currentTime+.35);s.connect(lp).connect(g).connect(this.master);s.start(c.currentTime,Math.random());s.stop(c.currentTime+.4);
  const o=c.createOscillator();o.type='sine';o.frequency.setValueAtTime(90,c.currentTime);o.frequency.exponentialRampToValueAtTime(40,c.currentTime+.2);const og=c.createGain();og.gain.setValueAtTime(v*.6,c.currentTime);og.gain.exponentialRampToValueAtTime(.001,c.currentTime+.25);o.connect(og).connect(this.master);o.start();o.stop(c.currentTime+.3);
 }
 ding(){if(!this.ctx)return;const c=this.ctx,o=c.createOscillator(),g=c.createGain();o.frequency.value=880;o.type='triangle';g.gain.setValueAtTime(.18,c.currentTime);g.gain.exponentialRampToValueAtTime(.001,c.currentTime+.4);o.connect(g).connect(this.master);o.start();o.stop(c.currentTime+.45);}
}
