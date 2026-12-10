'use strict';
class Battle {
  constructor(run,onEffect=null) {
    this.onEffect=onEffect;
    this.tick=0;this.hp=run.hp;this.block=0;this.dodge=null;this.mirrors=[];this.waves=[];this.traps=[];
    this.maxHP=run.maxHP||30;this.wards=[];this.wardTicks=[];
    this.defense={absorbed:0,lost:0,healed:0};
    this.log=[];this.done=false;this.won=false;this.firstHeavyEvent=null;
    const encounter=Rift.encounter(run);
    this.duration=encounter.duration??Infinity;
    this.enemies=encounter.units.map(([name,pos,hp,first,cd,hit,start,wind,period,heavy])=>({
      firstHits:[],
      name,pos,hp,max:hp,first,cd,hit,remaining:first==null?Infinity:first*10,cool:start==null?Infinity:start*10,wind,period,heavy,charge:null,redirect:null,ice:0,thaw:0
    }));
    this.skills=Battle.prepareSkills(run);
    this.stats=new Map(this.skills.map(s=>[s.uid,{id:s.id,name:Rift.defs[s.id].name,rank:s.rank,damage:0,guard:0,casts:0}]));
    this.energy=run.energy??5;this.power=run.power||0;this.pet=run.pet||'moss';
    this.record('戰鬥開始');if(run.guard)this.shield(run.guard,'護盾訓練');this.resolve();
  }
  static prepareSkills(run){
    const connections=Rift.links(run);
    const anchor=i=>Math.min(...Rift.geometry(i.id,i.rot).cells.map(([x,y])=>(y+i.y)*5+x+i.x));
    return run.items.filter(i=>i.x!=null&&!Rift.defs[i.id].gem).map(i=>{
      const gems=connections.get(i.uid).map(g=>g.id);
      const d=Rift.defs[i.id],first=d.first-(gems.includes('early')?6:0);
      return {...i,anchor:anchor(i),gems,first,next:first,last:-1,firstCast:null,waitUntil:null,spent:false,leaveStep:Rift.canLeaveStep(run,i)};
    }).sort((a,b)=>a.anchor-b.anchor);
  }
  record(text){this.log.push({t:this.tick,text});}
  effect(kind,target,details={}){
    this.onEffect?.({tick:this.tick,kind,target,...details});
  }
  target(interrupt=false) {
    const alive=this.enemies.filter(e=>e.hp>0);
    return (interrupt&&alive.find(e=>e.charge!==null&&e.redirect===null))||alive[0];
  }
  neighbors(e){return this.enemies.filter(j=>j.hp>0&&Math.abs(j.pos-e.pos)===1).sort((a,b)=>a.pos-b.pos);}
  static projectile(enemies,primary,value,fork){
    const neighbor=fork&&primary&&enemies.filter(e=>e.hp>0&&Math.abs(e.pos-primary.pos)===1).sort((a,b)=>a.pos-b.pos)[0];
    return {targets:[primary,neighbor].filter(Boolean),damage:fork?Math.round(value*.6):value};
  }
  tally(source,metric,amount){
    const key=source?.uid??source;
    if(!this.stats.has(key))this.stats.set(key,{name:key,damage:0,guard:0,casts:0});
    const row=this.stats.get(key);
    row[metric]=(row[metric]??0)+amount;
  }
  lightWard(){
    if(this.done||this.energy<1||this.block>=Rift.shieldLimit)return false;
    const pet=Rift.pets[this.pet];
    this.energy--;this.wardTicks.push(this.tick);this.tally(pet.name,'casts',1);
    this.record(pet.name+' · 護身');this.shield(pet.guard,pet.name);return true;
  }
  harm(e,n,label,source,kind=source?.id,origin='hero') {
    if(!e||e.hp<=0)return;
    const damage=Math.min(e.hp,n);
    this.tally(source??label,'damage',damage);
    e.hp-=damage;this.record(label+' → '+e.name+' −'+damage);
    if(e.hp===0)e.defeat={tick:this.tick,label};
    this.effect(kind,e.pos,{origin,damage});
  }
  freeze(e){if(e.hp>0){e.ice=Math.min(3,e.ice+1);e.thaw=this.tick+30;}}
  stop(e,s,redirect) {
    if(!e||e.hp<=0||e.charge===null||e.redirect!==null)return false;
    const neighbor=this.neighbors(e)[0];
    if(redirect&&!s.spent&&neighbor) {
      e.redirect=neighbor;e.redirectSkill=s;s.spent=true;this.record('倒戈 · '+e.name+' 轉向 '+neighbor.name);
    }else{
      this.firstHeavyEvent??={tick:this.tick,name:e.name,interrupt:Rift.defs[s.id].name};
      e.charge=null;e.cool=e.period*10;this.tally(s,'interrupts',1);this.record('打斷 · '+e.name);this.effect('interrupt',e.pos);
    }
    return true;
  }
  shield(n,source){
    const guard=Math.min(Rift.shieldLimit-this.block,n);
    if(!guard)return;
    this.tally(source,'guard',guard);this.block+=guard;
    this.record((Rift.defs[source?.id]?.name||source)+' · 護盾 +'+guard);
    this.effect('guard','hero',{guard});
  }
  heal(amount){
    const healed=Math.min(this.maxHP-this.hp,amount);
    if(healed<=0)return;
    this.hp+=healed;this.defense.healed+=healed;
    this.record('回春 · 生命 +'+healed);this.effect('heal','hero',{healed});
  }
  cast(s) {
    const d=Rift.defs[s.id],val=Rift.strength(s.id,s.rank,this.power),has=id=>s.gems.includes(id);
    const e=this.target(['bash','fist'].includes(s.id));
    if(!e)return;
    if(has('watch')&&(e.charge===null||e.redirect!==null)){
      if(s.waitUntil===null){
        s.waitUntil=this.tick+20;
        this.record(d.name+' · 候勢，等候蓄力');
      }
      if(this.tick<s.waitUntil)return;
      this.record(d.name+' · 候勢期滿');
    }
    s.waitUntil=null;s.firstCast??=this.tick;
    this.tally(s,'casts',1);
    s.last=this.tick;s.next=d.cd?this.tick+d.cd:Infinity;
    switch(s.id) {
      case 'focus':this.shield(val,s);break;
      case 'shield':{
        const {now,later,heal}=Rift.wardCast(val,s.gems);
        this.shield(now,s);
        if(later)this.wards.push({at:this.tick+Rift.relayDelay,s,amount:later});
        if(heal)this.heal(heal);
        break;
      }
      case 'dodge':{
        const value=s.leaveStep?2:val;
        const current=this.dodge;
        const guard=current?.value>value?current:{value,uses:s.leaveStep?2:1,leaveStep:s.leaveStep};
        this.dodge={...guard,until:this.tick+20};
        this.record(s.leaveStep?'留步就緒 · 兩次各減 2':'側閃就緒');break;
      }
      case 'mirror':
        this.shield(6,s);this.mirrors.push({s,until:this.tick+30});break;
      case 'fire':case 'frost':
        if(has('trap')) {
          this.traps=this.traps.filter(v=>v.s.uid!==s.uid);
          this.traps.push({s,e,n:val+2,until:this.tick+30});this.record(d.name+' · 設下伏擊');this.effect('set-trap',e.pos);
        }else{
          const shot=Battle.projectile(this.enemies,e,val,has('fork'));
          for(const j of shot.targets){this.harm(j,shot.damage,d.name,s);if(s.id==='frost')this.freeze(j);}
        }
        break;
      case 'lava':
        this.harm(e,val,d.name,s);this.waves.push({at:this.tick+15,s,e});break;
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
  attack(e,n,redirect,heavy=false) {
    if(e.hp<=0||this.hp<=0)return;
    for(const trap of this.traps.filter(t=>t.e===e)) {
      if(e.hp<=0)break;
      this.traps=this.traps.filter(t=>t!==trap);
      this.harm(e,trap.n,'伏擊',trap.s,'trap','ground');if(trap.s.id==='frost')this.freeze(e);
    }
    if(e.hp<=0)return;
    if(redirect){
      if(heavy)this.firstHeavyEvent??={tick:this.tick,name:e.name,redirect:redirect.name};
      this.harm(redirect,n,'倒戈',e.redirectSkill,'redirect',e.pos);return;
    }
    const dodge=this.dodge;
    const damage=Math.max(0,n-(dodge?.value||0));
    if(dodge){
      const uses=(dodge.uses??1)-1;
      this.dodge=uses>0?{...dodge,uses}:null;
    }
    const absorbed=Math.min(this.block,damage);
    const lost=Math.min(this.hp,damage-absorbed);
    if(e.firstHits.length<2)e.firstHits.push({tick:this.tick,lost});
    this.block-=absorbed;this.hp-=lost;
    this.defense.absorbed+=absorbed;this.defense.lost+=lost;
    const evaded=n-damage,broken=absorbed>0&&this.block===0;
    if(heavy)this.firstHeavyEvent??={tick:this.tick,name:e.name,lost,absorbed,evaded};
    const result=[evaded&&(dodge.leaveStep?'留步 ':'側閃 ')+evaded,absorbed&&'護盾吸收 '+absorbed,broken&&'破盾',lost&&'生命 −'+lost].filter(Boolean);
    this.record(e.name+' → '+result.join(' · '));
    this.effect(heavy?'heavy':'enemy','hero',{origin:e.pos,damage:lost,absorbed,evaded,broken});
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
      for(const j of targets)this.harm(j,area?2:4,'裂口餘波',w.s,'wave','ground');
      if(w.s.gems.includes('interrupt')&&!w.s.spent)
        w.s.spent=targets.some(e=>this.stop(e,w.s,false));
    }
    this.waves=this.waves.filter(w=>w.at>t);
    for(const ward of this.wards.filter(w=>w.at===t))this.shield(ward.amount,ward.s);
    this.wards=this.wards.filter(w=>w.at>t);
    for(const s of this.skills)if(s.next<=t)this.cast(s);
    for(const e of this.enemies) {
      if(e.hp<=0||this.hp<=0)continue;
      if(e.remaining<=0){this.attack(e,e.hit,null);e.remaining=e.cd*10;}
      if(e.hp<=0||this.hp<=0)continue;
      if(e.charge===t){this.attack(e,e.heavy,e.redirect,true);e.charge=null;e.redirect=null;e.cool=e.period*10;}
      else if(e.cool<=0&&e.charge===null){e.charge=t+e.wind;this.record(e.name+' · 開始蓄力');}
    }
    if(t>450&&t%10===0&&this.target()&&this.hp>0){
      const fatigue=(t-450)/10,lost=Math.min(this.hp,fatigue);this.hp-=lost;
      this.defense.lost+=lost;this.record('疲勞 · 生命 −'+lost);
      this.effect('fatigue','hero',{damage:lost});
      for(const e of this.enemies)this.harm(e,fatigue,'疲勞',null,'fatigue','ground');
    }
    this.done=this.hp<=0||!this.target()||t>=this.duration;
    this.won=this.done&&this.hp>0;
    if(this.done)this.record(t>=this.duration&&this.won?'試演完成':this.won?'戰鬥勝利':'戰鬥失敗');
  }
  step(){if(!this.done){this.tick++;this.resolve();}}
}
