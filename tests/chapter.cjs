// Run with node --test tests/chapter.cjs. Use the browser's actual rule and battle code.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = ['rules.js','battle.js','opening.js','forge-study.js'].map(name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8')).join('\n');
const {Rift:R,Battle,Opening,ForgeStudy}=vm.runInNewContext(source+'\n;({Rift,Battle,Opening,ForgeStudy})');
const J=vm.runInNewContext(source+'\n'+fs.readFileSync(path.join(__dirname,'..','journal.js'),'utf8')+'\n;Journal');
const item=(uid,id,x,y,rot=0,rank=R.defs[id].min)=>({uid,id,x,y,rot,rank,locked:false,resale:0});
function preset(level, items) {
  const s=R.fresh(); s.level=level;s.items=items;s.open=Array.from({length:25},(_,n)=>R.key(n%5,Math.floor(n/5)));
  for(const i of items)if(i.x!=null)assert.ok(R.fits(s,i,i.x,i.y,i.rot),i.id);
  return s;
}
function until(s,time=700){
  const b=new Battle(s);
  while(b.tick<time&&!b.done)b.step();
  return b;
}
test('Debug encounters use the main route order and legal starting boards',()=>{
  for(let round=1;round<=12;round++){
    const s=R.debugStart(round);
    assert.equal(s.region*4+s.level+1,round);
    assert.equal(R.encounter(s),R.region(s).foes[s.level]);
    for(const i of s.items.filter(i=>i.x!=null))assert.ok(R.fits(s,i,i.x,i.y,i.rot));
  }
  assert.equal(R.debugStart(1).shop.length,0);
  assert.equal(R.debugStart(3).shop[0].id,'fire');
  assert.equal(R.debugStart(4).bossEntry.items.length,4);
  assert.equal(R.currentRoute(R.debugStart(7)).id,'gate');
});
test('Shop and owned fusion previews agree with committed positions and actual casts',()=>{
  const s=R.gateStart(),original=JSON.stringify(s),pair=ForgeStudy.firePair(s);
  const {keep,merge,price}=ForgeStudy.compare(s,pair);
  assert.equal(JSON.stringify(s),original);assert.equal(price,2);
  assert.deepEqual([keep.cells,keep.used,keep.casts,keep.duration],[4,5,3,50]);
  assert.deepEqual([merge.cells,merge.used,merge.casts,merge.duration],[2,3,2,60]);
  const incoming=R.buy(s,pair.slot);assert.equal(s.gold,12);assert.deepEqual(s.items,keep.state.items);
  const owned=ForgeStudy.firePair(s);assert.equal(owned.b.uid,incoming.uid);
  const again=ForgeStudy.compare(s,owned);assert.equal(again.price,0);assert.equal(again.merge.casts,merge.casts);
  const out=R.merge(s,owned.a.uid,owned.b.uid),actual=until(s);
  assert.deepEqual(s.items,merge.state.items);assert.equal(actual.stats.get(out.uid).casts,merge.casts);
  assert.equal(s.gold,12);assert.equal(ForgeStudy.firePair(s),null);
});
test('Preview handles reserve pieces, rotated sockets and a full destination',()=>{
  const s=R.gateStart();Opening.change(s);
  const p=R.buy(s,0,{x:null,y:null,rot:0}),owned=ForgeStudy.firePair(s);
  let result=ForgeStudy.compare(s,owned);
  assert.equal(result.keep.cells,2);assert.equal(result.keep.gems[0].id,'fork');
  const fire=owned.a;Object.assign(fire,{x:1,y:1,rot:2});Object.assign(s.items[0],{x:2,y:0});
  Object.assign(s.items.find(i=>i.id==='fork'),{x:0,y:1,rot:2});
  result=ForgeStudy.compare(s,owned);assert.equal(result.keep.gems.length,1);assert.equal(result.merge.gems.length,0);
  assert.equal(p.x,null);p.locked=true;assert.equal(R.combinations(s).length,0);
  const full=R.gateStart();full.items.push(item(10,'shield',1,1),item(11,'focus',2,0));
  for(let n=0;n<9;n++)full.items.push(item(12+n,'fork',null,null));
  full.nextId=25;
  const blocked=ForgeStudy.compare(full,ForgeStudy.firePair(full));
  assert.equal(blocked.keep,null);assert.equal(blocked.merge.cells,2);
});
test('A formal boss retry restores pre-shopping resources repeatedly and victory settles once',()=>{
  const s=R.gateStart();R.buy(s,0);s.phase='battle';
  const third=until(s);R.total(s,true,third.hp);
  assert.deepEqual(Array.from(s.shop,o=>o.id),['interrupt','dodge','relay','fork']);
  const entry=JSON.stringify(s.bossEntry);
  for(let attempt=0;attempt<2;attempt++){
    assert.ok(R.buy(s,1));s.items.forEach(i=>i.x=i.y=null);
    R.rememberBossShop(s);assert.equal(JSON.stringify(s.bossEntry),entry);
    s.phase='battle';const failed=until(s);assert.ok(!failed.won);
    assert.match(ForgeStudy.keyEvent(failed),/5.0 秒.*重擊/);
    assert.ok(R.retryBoss(s));assert.equal(s.gold,17);assert.equal(s.hp,24);
    assert.equal(s.energy,5);assert.equal(s.shop[1].price,2);assert.equal(s.nextId,5);
    assert.equal(s.items.length,4);assert.equal(JSON.stringify(s.bossEntry),entry);
    assert.equal(R.retryBoss(s),false);
  }
  const win=until(s);assert.ok(win.won);s.phase='battle';R.total(s,true,win.hp);
  assert.equal(s.bossEntry,undefined);assert.equal(s.gold,25);assert.equal(s.hp,30);
  R.total(s,true,win.hp);assert.equal(s.gold,25);assert.equal(R.retryBoss(s),false);
});
test('The six-cell opening previews actual projectile targets, including socket direction',()=>{
  const s=R.guidedStart(),preview=()=>Opening.preview(s,Opening.layout(s));
  assert.equal(s.open.length,6);assert.equal(s.gold,4);assert.equal(s.shop.length,0);
  assert.equal(R.roll(s),false);assert.equal(R.buy(s,0),false);
  assert.equal(preview().damage,5);assert.deepEqual(Array.from(preview().targets,e=>e.pos),[1]);
  assert.ok(Opening.change(s));assert.equal(preview().damage,3);
  assert.deepEqual(Array.from(preview().targets,e=>e.pos),[1,0]);
  const events=[],b=new Battle(s,event=>events.push(event));while(b.tick<20)b.step();
  assert.deepEqual(events.filter(e=>e.kind==='fire').map(e=>[e.target,e.damage]),[[1,3],[0,2]]);
  s.items.find(i=>i.id==='fork').rot=1;assert.equal(preview().damage,5);
  assert.ok(Opening.change(s));assert.equal(preview().damage,3);
  assert.ok(Opening.change(s));assert.equal(R.reserveCount(s),1);
  const fire=s.items.find(i=>i.id==='fire');Object.assign(fire,{x:1,y:0,rot:2});
  assert.ok(Opening.change(s));assert.equal(Opening.layout(s).linked,true);
  assert.equal(s.items.find(i=>i.id==='fork').rot,2);
});
test('Opening reports and the third shop reflect both independent loadout decisions',()=>{
  for(const batsFork of [true,false])for(const beetleFork of [true,false]){
    const s=R.guidedStart();if(batsFork)Opening.change(s);
    const bats=until(s);assert.equal(bats.hp,batsFork?22:18);
    assert.match(Opening.keyEvent(s,bats),batsFork?/2.0 秒，火矢擊破左晶屑.*4.0 秒/:/4.0 秒.*扣了 4/);
    s.phase='battle';R.total(s,true,bats.hp);
    assert.equal(s.gold,9);assert.equal(s.shop.length,0);assert.equal(Opening.layout(s).linked,batsFork);
    assert.equal(R.encounter(s).name,'晶甲蟲');
    if(beetleFork!==batsFork)Opening.change(s);
    const shot=Opening.preview(s,Opening.layout(s));assert.equal(shot.targets.length,1);assert.equal(shot.damage,beetleFork?3:5);
    const beetle=until(s);assert.equal(beetle.hp,s.hp-(beetleFork?6:3));
    assert.match(Opening.keyEvent(s,beetle),beetleFork?/5.8 秒.*扣了 3/:/5.0 秒.*5.8 秒/);
    s.phase='battle';R.total(s,true,beetle.hp);R.total(s,true,beetle.hp);
    assert.equal(R.opening(s),false);assert.equal(R.encounter(s).name,'裂甲像');assert.equal(s.gold,14);
    assert.deepEqual(Array.from(s.shop,o=>o.id),['fire','shield','fissure','focus']);
    assert.deepEqual(Array.from(s.shop,o=>o.price),[2,2,3,2]);assert.ok(R.buy(s,0));
  }
  const old=R.fresh();assert.equal(R.encounter(old).name,'晶甲蟲');assert.equal(old.gold,8);assert.equal(old.shop.length,4);
});
function loadout(s,positions){
  const next=s.items.map(i=>{
    const p=positions[i.id];
    return {...i,x:p?p[0]:null,y:p?p[1]:null,rot:p?.[2]||0};
  });
  for(const i of next)if(i.x!=null)assert.ok(R.fits({...s,items:next},i,i.x,i.y,i.rot),i.id);
  assert.ok(next.filter(i=>i.x==null).length<=2);
  s.items=next;
}
function battleAndCollect(s,expectedHP){
  s.phase='battle';const battle=until(s);
  assert.ok(battle.won);assert.equal(battle.hp,expectedHP);
  R.total(s,battle.won,battle.hp);
}
test('Five boss socket configurations reproduce the chapter at 5 seconds',()=>{
  for(const [ids,hp] of [[[],13],[['quake'],19],[['interrupt'],25],[['quake','interrupt'],26],[['early','interrupt'],13]]){
    const s=preset(3,[item(1,'slash',0,2),item(2,'shield',0,0,1),item(3,'lava',1,0),
      ...ids.map((id,n)=>id==='interrupt'?item(5,id,2,2):item(4,id,1,1,id==='early'?1:0))]);
    assert.equal(R.links(s).get(3).length,ids.length);
    assert.equal(until(s,50).hp,hp);
  }
});
for(const fast of [false,true])test('Four fixed shops through victory: '+(fast?'early cast':'block'),()=>{
  const s=R.fresh();
  assert.ok(R.buy(s,0));if(!fast)assert.ok(R.buy(s,1));assert.ok(R.buy(s,3));
  const base={slash:[0,0],fire:[1,0]};
  if(!fast)base.shield=[0,1];
  loadout(s,base);battleAndCollect(s,fast?27:30);
  const journal=J.restore(s);assert.ok(J.unlockBoard(journal));J.applyBoard(s,journal);
  assert.ok(R.buy(s,0));
  let c=R.combinations(s).find(c=>c.id==='fire');assert.ok(R.merge(s,c.a.uid,c.b.uid));
  c=R.combinations(s).find(c=>c.id==='lava');assert.ok(R.merge(s,c.a.uid,c.b.uid));
  assert.ok(R.buy(s,2));if(fast)assert.ok(R.buy(s,3));
  const mid={lava:[0,0],quake:[0,1],slash:[2,1]}; if(fast)mid.early=[1,2];
  loadout(s,mid);battleAndCollect(s,fast?26:18);
  assert.ok(J.unlockBoard(journal));J.applyBoard(s,journal);
  if(fast)assert.ok(R.buy(s,1));assert.ok(R.buy(s,3));
  const boss={lava:[1,0],shield:[0,0,1],slash:[0,2],interrupt:[2,2]};
  if(fast)boss.early=[1,1,1];
  loadout(s,boss);battleAndCollect(s,fast?27:17);
  delete boss.early;boss.quake=[1,1];loadout(s,boss);battleAndCollect(s,fast?26:19);
  assert.equal(s.phase,'won');assert.equal(s.gold,fast?13:16);assert.equal(s.hp,30);
});
test('Projection sockets enforce orientation and modify actual targets or timing',()=>{
  const list=[item(1,'fire',0,0),item(2,'fork',2,0)];
  assert.equal(until(preset(1,list),20).enemies[1].hp,0);
  list[1].rot=2;assert.equal(until(preset(1,list),20).enemies[1].hp,2);
  const b=until(preset(0,[item(1,'fire',0,0),item(2,'trap',2,0)]),20);
  assert.equal(b.enemies[0].hp,16);while(b.tick<26)b.step();assert.equal(b.enemies[0].hp,9);
});
test('Reflection, frost, opening guard, dodge and redirect use their own triggers',()=>{
  const mirror=until(preset(3,[item(1,'mirror',0,0),item(2,'echo',2,1)]),48);
  assert.equal(mirror.enemies[0].hp,26);assert.equal(mirror.enemies[1].hp,0);
  const ice=until(preset(1,[item(1,'frost',1,0),item(2,'fork',0,0,2)]),25);
  assert.equal(ice.enemies[0].ice,1);assert.equal(ice.enemies[1].hp,0);
  assert.equal(until(preset(0,[item(1,'focus',0,0),item(2,'dodge',1,0)]),26).hp,30);
  const b=new Battle(preset(3,[item(1,'fist',0,0),item(2,'turn',1,2)]));
  b.enemies[1].hp=14;b.skills[0].next=45;
  while(b.tick<50)b.step();
  assert.equal(b.enemies[1].hp,0);assert.ok(b.log.some(r=>r.text.startsWith('倒戈')));
});
test('Locked materials and a purchase into closed cells preserve state',()=>{
  const s=R.fresh();assert.equal(R.buy(s,3,{x:4,y:4,rot:0}),false);assert.equal(s.gold,8);
  s.items.push(item(2,'slash',1,0));s.items[0].locked=true;assert.equal(R.combinations(s).length,0);
});

test('Held offers survive refresh and round rewards until bought',()=>{
  const s=R.fresh(),held=s.shop[0];
  held.pinned=true;assert.ok(R.roll(s));assert.equal(s.shop[0],held);
  s.phase='battle';R.total(s,true,29);assert.equal(s.shop[0],held);
  assert.ok(R.buy(s,0));
  assert.equal(s.shop[0],null);
});
test('Shop fusion can consume its target on a full board and charges only once',()=>{
  const s=R.fresh();s.items=[item(1,'fire',0,0),item(2,'slash',null,null),item(3,'shield',null,null)];
  s.open=['0,0','1,0'];s.nextId=4;s.items[0].locked=true;
  assert.equal(R.shopPairs(s,0).length,0);s.items[0].locked=false;
  s.gold=1;const before=JSON.stringify(s);assert.equal(R.buyMerged(s,0,1),false);assert.equal(JSON.stringify(s),before);
  s.gold=2;const out=R.buyMerged(s,0,1);
  assert.equal(out.rank,1);assert.equal(s.gold,0);assert.equal(s.shop[0],null);assert.equal(s.items.length,3);
  assert.equal(R.buyMerged(s,0,1),false);
});
test('Combat report attributes delayed effects and excludes overkill and guard overflow',()=>{
  const b=new Battle(preset(0,[item(1,'lava',0,0),item(2,'shield',0,2)]));
  b.enemies[0].hp=7;b.block=13;
  assert.equal(b.lightWard(),true);assert.equal(b.lightWard(),false);
  assert.equal(b.stats.get('苔燈靈').guard,2);assert.equal(b.energy,4);
  while(!b.done)b.step();
  assert.equal(b.stats.get(1).damage,7);assert.equal(b.stats.get(1).casts,1);
});
test('Legacy first-region victory continues across all twelve encounters',()=>{
  const s=R.fresh();delete s.region;s.energy=0;
  for(let area=0;area<3;area++){
    for(let room=0;room<4;room++){
      assert.equal(R.region(s),R.regions[area]);assert.equal(R.encounter(s),R.regions[area].foes[room]);
      assert.equal(R.rollOdds(s).reduce((sum,n)=>sum+n,0),100);
      s.phase='battle';R.total(s,true,20);
    }
    assert.equal(s.phase,'won');assert.equal(R.delve(s),area<2);
    if(area<2){assert.equal(s.energy,5);assert.equal(s.phase,'shop');}
  }
});

test('Every book entry crafts with the displayed ranks and two unlocked materials',()=>{
  assert.equal(R.formulas.length,25);
  assert.equal(new Set(R.formulas.map(f=>f.id+'-'+f.rank)).size,25);
  for(const f of R.formulas){
    const [a,b]=f.inputs.map((id,n)=>item(n+1,id,null,null,0,f.tier));
    const s=R.fresh();s.nextId=3;s.items=[a,b];
    const matching=()=>R.combinations(s).find(c=>c.id===f.id&&c.rank===f.rank);
    assert.ok(matching());
    b.locked=true;assert.ok(!matching());b.locked=false;
    if(f.legend){b.rank=3;assert.ok(matching());b.rank=0;assert.ok(!matching());}
    else{b.rank=f.tier+1;assert.ok(!matching());}
    b.rank=f.tier;
    const out=R.merge(s,a.uid,b.uid);
    assert.equal(out.id,f.id);assert.equal(out.rank,f.rank);
    assert.equal(s.items.length,1);
  }
});

test('Hit cues report the resolved target, time and actual damage for fork, trap and aftershock',()=>{
  function capture(s,t){
    const events=[],b=new Battle(s,e=>events.push(e));
    while(b.tick<t&&!b.done)b.step();
    return events;
  }
  const shots=capture(preset(1,[item(1,'fire',0,0),item(2,'fork',2,0)]),20);
  assert.deepEqual(shots.filter(e=>e.kind==='fire').map(e=>[e.tick,e.target,e.damage]),[[20,1,3],[20,0,2]]);
  const trap=capture(preset(0,[item(1,'fire',0,0),item(2,'trap',2,0)]),26);
  assert.deepEqual(trap.map(e=>[e.kind,e.tick,e.damage]),[['set-trap',20,undefined],['trap',26,7],['enemy',26,3]]);
  const lava=capture(preset(0,[item(1,'lava',0,0)]),45);
  assert.deepEqual(lava.filter(e=>e.target===1).map(e=>[e.kind,e.tick,e.damage]),[['lava',30,5],['wave',45,4]]);
});

test('The opening guard and a fully defended strike never show phantom HP loss',()=>{
  const events=[],s=preset(0,[item(1,'focus',0,0),item(2,'dodge',1,0)]);
  const b=new Battle(s,e=>events.push(e));
  assert.equal(events[0].kind,'guard');assert.equal(events[0].tick,0);
  while(b.tick<26)b.step();
  const hit=events.find(e=>e.kind==='enemy');assert.equal(hit.target,'hero');assert.equal(hit.damage,0);assert.equal(hit.evaded,3);
  b.attack(b.enemies[0],4,null,true);
  assert.equal(events.at(-1).absorbed,2);assert.equal(events.at(-1).damage,2);assert.equal(events.at(-1).kind,'heavy');
});

test('Legacy progress, one-time milestones and permanent training survive a fresh expedition',()=>{
  const s=R.fresh();s.region=1;s.level=1;
  const j=J.restore(s);assert.equal(j.best,5);
  assert.ok(J.claim(j,4));assert.ok(!J.claim(j,4));assert.ok(!J.claim(j,6));
  for(const key of ['life','power','guard'])assert.ok(J.train(j,key));
  J.equip(s,j);assert.equal(s.hp,35);s.hp=29;J.equip(s,j);assert.equal(s.hp,29);
  const b=new Battle(s);assert.equal(b.block,2);while(b.tick<15)b.step();assert.equal(b.stats.get(1).damage,4);
  s.phase='battle';R.total(s,true,34);assert.equal(s.hp,35);
  const next=R.fresh();next.journal=j;const restored=J.restore(next);J.equip(next,restored);
  assert.equal(restored.best,5);assert.equal(next.maxHP,35);
});
test('Dungeon rewards respect unlocks and floors, leave the main run intact, and unlock a working pet',()=>{
  const s=R.fresh(),j=J.restore(s),snapshot=JSON.stringify(s);
  assert.equal(J.challenge(s,j,J.sites[2]),null);
  const copy=J.challenge(s,j,J.sites[1]);assert.equal(R.encounter(copy).name,'苔球精');
  assert.equal(copy.hp,30);const b=until(copy);assert.ok(b.won);assert.ok(J.clear(j,copy.challenge));
  assert.ok(!J.clear(j,copy.challenge));assert.equal(j.stars,12);
  assert.equal(JSON.stringify(s),snapshot);j.pet='cloud';J.equip(s,j);
  const next=J.challenge(s,j,J.sites[1]);assert.equal(next.challenge.floor,2);
  const challenger=new Battle(next);challenger.lightWard();assert.equal(challenger.block,5);
});

test('Only camp talents open board cells and previously unlocked cells carry into new runs',()=>{
  const s=R.fresh(),journal=J.restore(s);
  s.phase='battle';R.total(s,true,30);
  assert.equal(s.phase,'shop');assert.equal(s.open.length,6);
  assert.equal(J.unlockBoard(journal),3);assert.equal(journal.stars,5);
  J.applyBoard(s,journal);assert.equal(s.open.length,9);
  assert.equal(J.unlockBoard(journal),4);assert.equal(journal.stars,0);
  assert.equal(J.unlockBoard(journal),false);
  const newRun=R.fresh();J.applyBoard(newRun,journal);assert.equal(newRun.open.length,13);
  const oldRun=R.fresh();oldRun.open.push('0,2','3,0');
  J.applyBoard(newRun,J.restore(oldRun));assert.ok(newRun.open.includes('3,0'));
});
test('The reserve stops at ten and a fusion can reclaim its two material slots',()=>{
  const s=R.fresh();s.open=[];s.gold=100;
  s.items=Array.from({length:9},(_,n)=>item(n+1,'slash',null,null));
  s.nextId=10;assert.ok(R.buy(s,0));assert.equal(R.reserveCount(s),10);
  const full=JSON.stringify(s);assert.equal(R.buy(s,1),false);assert.equal(JSON.stringify(s),full);
  assert.ok(R.merge(s,1,2));assert.equal(R.reserveCount(s),9);assert.ok(R.buy(s,1));
});
test('Only shared edges count as neighboring fusion candidates',()=>{
  const a=item(1,'fire',0,0), b=item(2,'fissure',2,1);
  assert.equal(R.adjacent(a,b),false);
  b.y=0;assert.equal(R.adjacent(a,b),true);
  a.rot=1;b.x=1;b.y=1;assert.equal(R.adjacent(a,b),true);
  b.x=null;assert.equal(R.adjacent(a,b),false);
});

test('Opening shield preview matches training and equipped focus, and resets each fight',()=>{
  const r=preset(0,[item(1,'focus',0,0),item(2,'focus',null,null)]);
  r.guard=4;
  const b=new Battle(r);
  assert.equal(R.openingShield(r),6);assert.equal(b.block,R.openingShield(r));
  b.attack(b.enemies[0],8,null);
  assert.equal(b.hp,28);assert.equal(b.defense.absorbed,6);assert.equal(b.defense.lost,2);
  assert.equal(new Battle(r).block,6);
  r.guard=14;assert.equal(R.openingShield(r),R.shieldLimit);assert.equal(new Battle(r).block,R.shieldLimit);
});

test('A socketed relay divides each cast, including when the first installment hits the cap',()=>{
  const make=rot=>preset(0,[item(1,'shield',0,0),item(2,'relay',2,0,rot)]);
  const battle=until(make(0),20);
  assert.equal(battle.block,3);
  while(battle.tick<34)battle.step();
  assert.equal(battle.block,0);assert.equal(battle.defense.absorbed,3);
  battle.step();assert.equal(battle.block,2);assert.equal(battle.stats.get(1).guard,5);
  const capped=make(0);capped.guard=15;
  const b=until(capped,35);
  assert.equal(b.block,14);assert.equal(b.stats.get(1).guard,2);
  assert.equal(until(make(2),20).block,5);
});

test('Mending exchanges two points of protection for actual healing up to maximum life',()=>{
  const r=preset(0,[item(1,'shield',0,0),item(2,'mend',2,0)]);
  for(const [start,actual] of [[30,0],[29,1],[23,2]]){
    r.hp=start;const b=until(r,20);
    assert.equal(b.hp,start+actual);assert.equal(b.defense.healed,actual);assert.equal(b.block,3);
  }
});

test('Defense totals distinguish evasion, full absorption, shield break, HP overflow and fatigue',()=>{
  const events=[],b=new Battle(preset(0,[]),e=>events.push(e));
  b.block=5;b.dodge={value:3,until:20};
  b.attack(b.enemies[0],3,null);assert.equal(events.at(-1).broken,false);assert.equal(b.block,5);
  b.attack(b.enemies[0],2,null);assert.equal(events.at(-1).broken,false);
  b.attack(b.enemies[0],3,null);assert.equal(events.at(-1).broken,true);assert.equal(b.hp,30);
  b.block=1;b.attack(b.enemies[0],4,null);assert.equal(b.hp,27);
  assert.equal(b.defense.absorbed,6);assert.equal(b.defense.lost,3);
  b.enemies[0].remaining=Infinity;b.block=12;b.tick=459;b.step();
  assert.equal(b.block,12);assert.equal(b.hp,26);assert.equal(b.defense.lost,4);
  b.attack(b.enemies[0],100,null);assert.equal(b.defense.lost,30);assert.equal(b.hp,0);
});

test('Both ward supports appear in the first district and can be bought into a working socket',()=>{
  for(const [id,level] of [['mend',2],['relay',3]]){
    const r=preset(level-1,[item(1,'shield',0,0)]);r.nextId=2;
    r.phase='battle';R.total(r,true,20);
    const n=r.shop.findIndex(o=>o.id===id);
    assert.ok(n>=0);assert.ok(R.buy(r,n,{x:2,y:0,rot:0}));
    assert.equal(R.links(r).get(1)[0].id,id);
  }
});

const WatchTrial=vm.runInNewContext(source+'\n'+fs.readFileSync(path.join(__dirname,'..','watch-trial.js'),'utf8')+'\n;WatchTrial');
const RangerTrial=vm.runInNewContext(source+'\n'+fs.readFileSync(path.join(__dirname,'..','ranger-trial.js'),'utf8')+'\n;RangerTrial');
test('Ranger trial resolves both attack scripts against the real side-step and Fire split',()=>{
  const trial=new RangerTrial();
  for(const [pattern,fork,damage,hits] of [
    ['single',false,4,[[28,2,4]]],['single',true,3,[[28,3,3]]],
    ['combo',false,4,[[28,2,2],[32,2,2]]],['combo',true,5,[[28,3,1],[32,0,4]]]
  ]){
    trial.pattern=pattern;trial.fork=fork;
    const s=trial.loadout(),events=[];
    for(const rune of s.items)if(rune.x!==null)assert.ok(R.fits(s,rune,rune.x,rune.y,rune.rot));
    const b=new Battle(s,event=>events.push(event));
    assert.equal(b.lightWard(),false);
    while(!b.done)b.step();
    assert.equal(b.tick,38);assert.equal(b.hp,30-damage);
    assert.equal(b.defense.lost,damage);assert.equal(b.dodge,null);
    assert.deepEqual(events.filter(e=>e.target==='hero').map(e=>[e.tick,e.evaded,e.damage]),hits);
    assert.equal(events.filter(e=>e.kind==='fire').length,pattern==='combo'&&fork?2:1);
    assert.equal(b.skills.find(skill=>skill.id==='dodge').firstCast,18);
    trial.record(s,b);
    assert.equal(trial.results.get(pattern+'/'+fork),damage);
  }
});
test('Side-step requires a usable empty tile in the direction of the basic Ranger skill',()=>{
  const trial=new RangerTrial();
  trial.fork=true;
  const s=trial.loadout(),dodge=s.items.find(rune=>rune.id==='dodge');
  for(const [rot,active] of [[0,false],[1,false],[2,false],[3,true]]){
    dodge.rot=rot;
    assert.equal(new Battle(s).skills.find(skill=>skill.id==='dodge').leaveStep,active);
  }
  dodge.rank=1;assert.equal(new Battle(s).skills.find(skill=>skill.id==='dodge').leaveStep,false);
  dodge.rank=0;s.heroClass='fighter';
  assert.equal(new Battle(s).skills.find(skill=>skill.id==='dodge').leaveStep,false);
});
function seventhRound(){
  const s=R.fresh(1,2);
  s.items=[
    item(1,'slash',0,1),item(2,'fire',0,0),item(3,'shield',1,1),item(4,'fork',2,0)
  ];
  return s;
}
test('Round seven previews share the shop and gear, then both routes return to the same boss',()=>{
  for(const [route,name,hp] of [['gate','鳴鐘像',20],['side','修鐘側道',16]]){
    const s=seventhRound();
    assert.equal(R.encounter(s).name,'鳴鐘像');
    const shop=s.shop,items=s.items;
    s.shop[0].pinned=true;
    assert.ok(R.selectRoute(s,route));assert.equal(R.encounter(s).name,name);
    assert.equal(s.shop,shop);assert.equal(s.items,items);assert.equal(s.gold,8);
    const checkpoint=JSON.parse(JSON.stringify(s));
    assert.equal(R.encounter(checkpoint).name,name);
    s.phase='battle';
    assert.equal(R.selectRoute(s,'side'),false);
    const battle=until(s);
    assert.ok(battle.won);assert.equal(battle.hp,hp);
    R.total(s,battle.won,battle.hp);
    assert.equal(R.encounter(s).name,'守鐘人');assert.equal(s.route,undefined);
    assert.equal(s.gold,13);assert.equal(s.hp,hp+6);assert.equal(s.shop[0],shop[0]);
  }
});
test('Side route rewards D1 once and joins the permanent board, with a one-star alternative',()=>{
  for(const alreadyOpen of [false,true]){
    const s=seventhRound(),j=J.restore(s);
    if(alreadyOpen){J.unlockBoard(j);J.unlockBoard(j);}
    const stars=j.stars;
    assert.ok(R.selectRoute(s,'side'));
    assert.equal(J.clearClockPass(j,s),null);
    s.phase='battle';
    const won=until(s).won;
    assert.ok(won);assert.equal(J.clearClockPass(j,s),alreadyOpen?'stars':'cell');
    R.total(s,won,16);J.applyBoard(s,j);
    assert.ok(s.open.includes(R.clockPassCell));
    s.journal=j;
    const restored=J.restore(JSON.parse(JSON.stringify(s)));
    const nextRun=R.fresh();
    J.applyBoard(nextRun,restored);
    assert.ok(nextRun.open.includes(R.clockPassCell));
    assert.equal(restored.stars,stars+(alreadyOpen?1:0));
    assert.equal(J.clockPassReward(restored),null);
    const replay=seventhRound();
    R.selectRoute(replay,'side');replay.phase='battle';
    assert.equal(J.clearClockPass(restored,replay),null);
    if(!alreadyOpen){
      J.unlockBoard(restored);
      assert.equal(J.nextBoard(restored).cost,4);
      assert.equal(J.nextBoard(restored).cells.length,3);
    }
  }
  const isolated=seventhRound(),j=J.restore(isolated);
  isolated.phase='battle';
  assert.equal(J.clearClockPass(j,isolated),null);
  isolated.route='side';isolated.watchTrial=true;
  assert.equal(J.clearClockPass(j,isolated),null);
  assert.equal(R.encounter(isolated).name,'鳴鐘像');
});
test('Sixth shop sells Watch for 3 gold in slot four and honors a pinned offer',()=>{
  const shop=pinned=>{
    const r=R.fresh();r.region=1;r.phase='battle';r.shop[3].pinned=pinned;
    R.total(r,true,30);return r;
  };
  const s=shop(false);
  assert.equal(s.level,1);assert.equal(s.shop[3].id,'watch');assert.equal(s.shop[3].price,3);
  assert.equal(s.shop[3].rank,1);assert.ok(R.buy(s,3));assert.equal(shop(true).shop[3].id,'fissure');
});
test('Watch enters refreshes from district two',()=>{
  // Select high grade and the last entry of its pool for every offer.
  const math=Object.create(Math);
  const ruleSource=fs.readFileSync(path.join(__dirname,'..','rules.js'),'utf8');
  const local=vm.runInNewContext(ruleSource+'\n;Rift',{Math:math});
  for(const region of [0,1,2]){
    const s=local.fresh();s.region=region;
    const [ordinary,high]=local.rollOdds(s),highRoll=(ordinary+high/2)/100;
    const draws=[1,...Array.from({length:4},()=>[highRoll,.99999]).flat()];
    math.random=()=>draws.shift();
    local.roll(s);
    assert.equal(s.shop.some(o=>o.id==='watch'),region>0);
  }
});
test('Both Watch trial presets reproduce the two rounds with real sockets and fresh resources',()=>{
  const trial=new WatchTrial();
  for(const [round,connected,hp,time,first,interrupts] of [
    [6,false,20,13.5,2.5,0],[6,true,16,15,4.5,0],[7,false,11,13.5,2.5,0],[7,true,26,13.5,3.4,2]
  ]){
    trial.round=round;trial.connected=connected;
    const s=trial.loadout();
    for(const i of s.items)if(i.x!==null)assert.ok(R.fits(s,i,i.x,i.y,i.rot));
    assert.equal(R.links(s).get(1).some(g=>g.id==='watch'),connected);
    const b=until(s);trial.record(s,b);
    assert.deepEqual({...trial.results.get(round+'/'+connected)},{hp,time,first,interrupts});
    assert.equal(s.hp,30);
  }
});
test('Waiting checks live charge state, yields to previous skills, and starts CD on release',()=>{
  const s=preset(3,[item(1,'bash',0,0),item(2,'fist',0,1),item(3,'watch',1,3,1)]);
  const b=new Battle(s);
  b.enemies[0].hp=50;
  b.enemies[0].charge=45;b.enemies[0].cool=Infinity;
  while(b.tick<25)b.step();
  const fist=b.skills.find(i=>i.id==='fist');
  assert.equal(fist.waitUntil,45);assert.equal(fist.firstCast,null); // Bash interrupted first this tick.
  b.enemies[0].charge=90;b.enemies[0].redirect=b.enemies[1];b.step();
  assert.equal(fist.firstCast,null);
  b.enemies[1].charge=50;b.enemies[1].hp=0;b.step();assert.equal(fist.firstCast,null);
  b.enemies[0].redirect=null;b.step();
  assert.equal(fist.firstCast,28);assert.equal(fist.waitUntil,null);
  assert.equal(fist.next,28+R.defs.fist.cd);
  assert.ok(b.log.some(e=>e.t===28&&e.text.startsWith('打斷')));
});
