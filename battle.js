'use strict';
class Battle {
  constructor(run) {
    this.tick=0;this.hp=run.hp;this.block=0;this.dodge=null;this.mirrors=[];this.waves=[];this.traps=[];
    this.log=[];this.hits=[];this.done=false;this.won=false;
    this.enemies=Rift.encounter(run).units.map(([name,pos,hp,first,cd,hit,start,wind,period,heavy])=>({
      name,pos,hp,max:hp,first,cd,hit,remaining:first*10,cool: start==null?Infinity:start*10,wind,period,heavy,charge:null,redirect:null,ice:0,thaw:0
    }));
    const connections=Rift.links(run);
    const anchor=i=>Math.min(...Rift.geometry(i.id,i.rot).cells.map(([x,y])=>(y+i.y)*5+x+i.x));
    this.skills=run.items.filter(i=>i.x!=null&&!Rift.defs[i.id].gem).sort((a,b)=>anchor(a)-anchor(b)).map(i=>{
      const gems=connections.get(i.uid).map(g=>g.id);
      const d=Rift.defs[i.id],first=d.first-(gems.includes('early')?6:0);
      return {...i,gems,first,next:first,last:-1,spent:false};
    });
    this.stats=new Map(this.skills.map(s=>[s.uid,{id:s.id,name:Rift.defs[s.id].name,rank:s.rank,damage:0,guard:0,casts:0}]));
    this.energy=run.energy??5;this.lastWard=-Infinity;
    this.record('戰鬥開始');this.resolve();
  }
  record(text){this.log.push({t:this.tick,text});}
  target(interrupt=false) {
    const alive=this.enemies.filter(e=>e.hp>0);
    return (interrupt&&alive.find(e=>e.charge!==null&&e.redirect===null))||alive[0];
  }
  neighbors(e){return this.enemies.filter(j=>j.hp>0&&Math.abs(j.pos-e.pos)===1).sort((a,b)=>a.pos-b.pos);}
  tally(source,metric,amount){
    const key=source?.uid??source;
    if(!this.stats.has(key))this.stats.set(key,{name:key,damage:0,guard:0,casts:0});
    this.stats.get(key)[metric]+=amount;
  }
  lightWard(){
    if(this.done||this.energy<1||this.block>=15)return false;
    this.energy--;this.lastWard=this.tick;this.tally('苔燈靈','casts',1);
    this.record('苔燈靈 · 護身');this.shield(4,'苔燈靈');return true;
  }
  harm(e,n,label,source) {
    if(!e||e.hp<=0)return;
    this.tally(source??label,'damage',Math.min(e.hp,n));
    e.hp=Math.max(0,e.hp-n);this.record(label+' → '+e.name+' −'+n);
    this.hits.push({t:this.tick,pos:e.pos,n,label});
  }
  freeze(e){if(e.hp>0){e.ice=Math.min(3,e.ice+1);e.thaw=this.tick+30;}}
  stop(e,s,redirect) {
    if(!e||e.hp<=0||e.charge===null||e.redirect!==null)return false;
    const neighbor=this.neighbors(e)[0];
    if(redirect&&!s.spent&&neighbor) {
      e.redirect=neighbor;e.redirectSkill=s;s.spent=true;this.record('倒戈 · '+e.name+' 轉向 '+neighbor.name);
    }else{
      e.charge=null;e.cool=e.period*10;this.record('打斷 · '+e.name);
    }
    return true;
  }
  shield(n,source){this.tally(source,'guard',Math.min(15-this.block,n));this.block=Math.min(15,this.block+n);this.record('格擋 +'+n);}
  cast(s) {
    const d=Rift.defs[s.id],val=d.values[s.rank],has=id=>s.gems.includes(id);
    const e=this.target(['bash','fist'].includes(s.id));
    if(!e)return;
    this.tally(s,'casts',1);
    s.last=this.tick;s.next=d.cd?this.tick+d.cd:Infinity;
    switch(s.id) {
      case 'focus':case 'shield':this.shield(val,s);break;
      case 'dodge':
        this.dodge={value:Math.max(val,this.dodge?.value||0),until:this.tick+20};this.record('側閃就緒');break;
      case 'mirror':
        this.shield(6,s);this.mirrors.push({s,until:this.tick+30});break;
      case 'fire':case 'frost':
        if(has('trap')) {
          this.traps=this.traps.filter(v=>v.s.uid!==s.uid);
          this.traps.push({s,e,n:val+2,until:this.tick+30});this.record(d.name+' · 設下伏擊');
        }else{
          const targets=has('fork')?[e,...this.neighbors(e).slice(0,1)]:[e];
          for(const j of targets){this.harm(j,has('fork')?Math.round(val*.6):val,d.name,s);if(s.id==='frost')this.freeze(j);}
        }
        break;
      case 'lava':
        this.harm(e,5,d.name,s);this.waves.push({at:this.tick+15,s,e});break;
      case 'fissure':
        this.harm(e,val,d.name,s);for(const j of this.neighbors(e))this.harm(j,s.rank===3?3:2,d.name,s);break;
      case 'bash':case 'fist':{
        const charging=e.charge!==null&&e.redirect===null;
        this.harm(e,val,d.name,s);
        if(charging&&s.id==='fist')for(const j of this.neighbors(e))this.harm(j,3,d.name,s);
        if(charging)this.stop(e,s,has('turn'));break;
      }
      default:this.harm(e,val,d.name,s);
    }
  }
  attack(e,n,redirect) {
    if(e.hp<=0||this.hp<=0)return;
    for(const trap of this.traps.filter(t=>t.e===e)) {
      if(e.hp<=0)break;
      this.traps=this.traps.filter(t=>t!==trap);
      this.harm(e,trap.n,'伏擊',trap.s);if(trap.s.id==='frost')this.freeze(e);
    }
    if(e.hp<=0)return;
    if(redirect){this.harm(redirect,n,'倒戈',e.redirectSkill);return;}
    const damage=Math.max(0,n-(this.dodge?.value||0));
    this.dodge=null;
    const absorbed=Math.min(this.block,damage);
    this.block-=absorbed;this.hp=Math.max(0,this.hp-damage+absorbed);
    this.hits.push({t:this.tick,pos:-1,n:damage-absorbed});
    this.record(e.name+' → 英雄 −'+(damage-absorbed)+(absorbed?'（格擋 '+absorbed+'）':''));
    if(absorbed&&this.hp>0) {
      const mirrors=this.mirrors;this.mirrors=[];
      for(const {s} of mirrors) {
        const echo=s.gems.includes('echo');this.harm(e,echo?2:4,'霜鏡',s);
        if(echo)for(const j of this.neighbors(e))this.harm(j,2,'迴響',s);
      }
    }
  }
  resolve() {
    const t=this.tick;
    if(this.dodge?.until<=t)this.dodge=null;
    this.traps=this.traps.filter(v=>v.until>t);this.mirrors=this.mirrors.filter(v=>v.until>t);
    for(const e of this.enemies) {
      if(e.thaw<=t)e.ice=0;
      if(t&&e.hp>0){e.remaining-=10-e.ice;if(e.charge===null)e.cool-=10-e.ice;}
    }
    for(const w of this.waves.filter(w=>w.at===t)) {
      const area=w.s.gems.includes('quake');
      const targets=area?[w.e,...this.neighbors(w.e)]:[w.e];
      for(const j of targets)this.harm(j,area?2:4,'裂口餘波',w.s);
      if(w.s.gems.includes('interrupt')&&!w.s.spent)
        w.s.spent=targets.some(e=>this.stop(e,w.s,false));
    }
    this.waves=this.waves.filter(w=>w.at>t);
    for(const s of this.skills)if(s.next===t)this.cast(s);
    for(const e of this.enemies) {
      if(e.hp<=0||this.hp<=0)continue;
      if(e.remaining<=0){this.attack(e,e.hit,null);e.remaining=e.cd*10;}
      if(e.hp<=0||this.hp<=0)continue;
      if(e.charge===t){this.attack(e,e.heavy,e.redirect);e.charge=null;e.redirect=null;e.cool=e.period*10;}
      else if(e.cool<=0&&e.charge===null){e.charge=t+e.wind;this.record(e.name+' · 開始蓄力');}
    }
    if(t>450&&t%10===0&&this.target()&&this.hp>0){
      const fatigue=(t-450)/10;this.hp=Math.max(0,this.hp-fatigue);
      for(const e of this.enemies)this.harm(e,fatigue,'疲勞');
    }
    this.done=this.hp<=0||!this.target();this.won=this.done&&this.hp>0;
    if(this.done)this.record(this.won?'戰鬥勝利':'戰鬥失敗');
    this.hits=this.hits.filter(h=>t-h.t<9);
  }
  step(){if(!this.done){this.tick++;this.resolve();}}
}
