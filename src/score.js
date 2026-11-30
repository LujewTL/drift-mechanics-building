// Drift scoring. A chain starts when the car slides (angle > 12 degrees at > 20 km/h, moving forward); points flow
// with angle x speed; the multiplier climbs while the chain lasts; bonuses pop up for entries, angle, speed and
// transitions. A chain banks 1.6 s after the last slide; hitting a wall hard loses it.
export const DRIFT_MIN_DEG=12,DRIFT_MIN_KMH=20,BANK_DELAY=1.6,MULT_MAX=5;
export class DriftScore{
 constructor(onEvent){this.on=onEvent;this.reset();}
 reset(){this.chain=0;this.mult=1;this.active=false;this.idle=0;this.time=0;this.side=0;this.flags={};this.bigT=0;this.fastT=0;this.lastAngle=0;}
 // angle: signed slip in degrees (> 0 nose right of travel), kmh, offroad flag. Called every physics tick.
 tick(dt,angle,kmh,forward,offroad){
  const a=Math.abs(angle),sliding=forward&&kmh>DRIFT_MIN_KMH&&a>DRIFT_MIN_DEG;
  if(sliding){
   if(!this.active){this.active=true;this.idle=0;if(this.chain===0){this.time=0;this.flags={};if(kmh>75)this.bonus('ENTRY SPEED',250);}}
   this.idle=0;this.time+=dt;
   const side=Math.sign(angle);if(this.side&&side!==this.side&&a>DRIFT_MIN_DEG)this.bonus('TRANSITION',300);this.side=side;
   const pts=Math.min(a,75)*Math.min(2.6,kmh/55)*5.2*(offroad?.35:1);
   this.chain+=pts*dt;
   this.mult=Math.min(MULT_MAX,1+Math.floor(this.time/1.4)*.25);
   this.bigT=a>45?this.bigT+dt:0;this.fastT=kmh>110?this.fastT+dt:0;
   if(this.bigT>.8&&!this.flags.big){this.flags.big=1;this.bonus('DEEP ANGLE',500);}
   if(a>62&&!this.flags.max&&kmh>35){this.flags.max=1;this.bonus('MAX LOCK',1000);}
   if(this.fastT>1&&!this.flags.fast){this.flags.fast=1;this.bonus('HIGH SPEED',400);}
   if(offroad&&!this.flags.dirt){this.flags.dirt=1;this.on({type:'note',text:'OFF TRACK'});}
  }else if(this.chain>0){
   this.active=false;this.idle+=dt;
   if(this.side&&a<4)this.side=0;
   if(this.idle>BANK_DELAY)this.bank();
  }
 }
 bonus(text,pts){this.chain+=pts;this.on({type:'bonus',text,pts});}
 bank(){const total=Math.round(this.chain*this.mult);if(total>0)this.on({type:'bank',pts:total,mult:this.mult,time:this.time});this.reset();}
 crash(){if(this.chain>50){this.on({type:'lost',pts:Math.round(this.chain*this.mult)});}this.reset();}
}
// Driver levels from total points: 15k for level 2, then +25% each level.
export function levelInfo(total){let need=15000,lvl=1,base=0;while(total>=base+need){base+=need;need=Math.round(need*1.25/500)*500;lvl++;}return {lvl,into:total-base,need};}
