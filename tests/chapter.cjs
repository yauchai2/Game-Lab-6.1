// Run with node --test tests/chapter.cjs. Use the browser's actual rule and battle code.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = ['rules.js','battle.js'].map(name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8')).join('\n');
const {Rift:R,Battle}=vm.runInNewContext(source+'\n;({Rift,Battle})');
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
  assert.ok(R.expand(s,0,2));assert.ok(R.expand(s,1,2));
  assert.ok(R.buy(s,0));
  let c=R.combinations(s).find(c=>c.id==='fire');assert.ok(R.merge(s,c.a.uid,c.b.uid));
  c=R.combinations(s).find(c=>c.id==='lava');assert.ok(R.merge(s,c.a.uid,c.b.uid));
  assert.ok(R.buy(s,2));if(fast)assert.ok(R.buy(s,3));
  const mid={lava:[0,0],quake:[0,1],slash:[2,1]}; if(fast)mid.early=[1,2];
  loadout(s,mid);battleAndCollect(s,fast?26:18);
  assert.ok(R.expand(s,3,0));assert.ok(R.expand(s,2,2));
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
test('Locked materials, disconnected expansion and an invalid purchase preserve state',()=>{
  const s=R.fresh();assert.equal(R.buy(s,3,{x:4,y:4,rot:0}),false);assert.equal(s.gold,8);
  s.items.push(item(2,'slash',1,0));s.items[0].locked=true;assert.equal(R.combinations(s).length,0);
  s.phase='expand';s.expansion=2;assert.equal(R.expand(s,4,4),false);assert.equal(s.expansion,2);
});
