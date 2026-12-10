// 第一章的形狀、接口與冷卻。戰鬥時間以十分之一秒為單位。
'use strict';
const Rift = (() => {
  const dirs = [[0,-1],[1,0],[0,1],[-1,0]];
  const ranks = ['普通','高級','稀有','史詩','傳說'];
  const prices = [2,3,5,7,0];
  const oddsByRound = [
    [75,25,0,0],[70,27,3,0],[65,30,5,0],[60,31,8,1],
    [57,32,10,1],[54,33,11,2],[51,34,12,3],[48,35,13,4],
    [45,35,15,5],[42,35,17,6],[39,35,19,7],[36,35,21,8]
  ];
  const rollOdds=s=>oddsByRound[(s.region??0)*4+s.level];
  const ink = {steel:'#97bfd2',fire:'#f6a469',ice:'#8ed6de',earth:'#bcbb77',gem:'#a7d799',light:'#f6d583'};
  function skill(name,mark,element,shape,first,cd,values,desc,tag='',ports=[],min=0) {
    return {name,mark,color:ink[element],shape,first,cd,values,desc,tag,ports,min,gem:false};
  }
  function gem(name,mark,shape,tag,port,min,desc) {
    return {name,mark,color:ink.gem,shape,tag,ports:[port],min,desc,gem:true};
  }
  const defs = {
    slash:skill('輕斬','斬','steel',['#'],15,15,[3,5,6,8],'快速斬擊一名敵人。'),
    dodge:skill('側閃','閃','steel',['#'],18,50,[3,4,5,6],'接下來 2 秒內，減少首次來襲傷害。'),
    focus:skill('凝神','凝','light',['#'],0,0,[2,3,4,5],'開戰立即獲得護盾，每戰一次。'),
    fire:skill('火矢','火','fire',['##'],20,30,[5,7,9,11],'向一名敵人射出火矢。','投射',[[1,0,1]]),
    frost:skill('霜針','霜','ice',['##'],25,35,[3,4,5,6],'命中並施加一層冰結，使冷卻速度降低 10%。','投射',[[0,0,3]]),
    fissure:skill('地裂','裂','earth',['##','.#'],30,45,[0,4,5,6],'撕裂地面，打擊主目標與相鄰敵人。','',[],1),
    shield:skill('架盾','盾','ice',['##'],20,40,[5,6,8,10],'增加護盾，持續至吸收傷害或戰鬥結束。','防護',[[1,0,1]]),
    bash:skill('震擊','震','earth',['###'],25,55,[0,4,5,7],'優先攻擊蓄力中的敵人，取消該次蓄力。','打斷',[[2,0,1]],1),
    lava:skill('熔岩裂口','熔','fire',['###','.#.'],30,60,[0,0,0,0,5],'命中後 1.5 秒爆發，在目標位置再造成 4 傷害。','延時餘波',[[1,1,3],[1,1,2]],4),
    fist:skill('爆燃拳','拳','fire',['##','.#'],25,55,[0,0,0,0,6],'擊中蓄力者時向兩旁各打 3 傷害並打斷。','打斷',[[1,1,2]],4),
    mirror:skill('霜鏡','鏡','ice',['##','##'],20,60,[0,0,0,0,6],'獲得護盾。3 秒內首次用盾吸收傷害時回擊 4 傷害。','反擊',[[1,1,1]],4),
    relay:gem('續盾','續',['#'],'防護',[0,0,3],0,'架盾分兩次生效。立即獲得一半護盾（向上取整），1.5 秒後補上餘額。'),
    mend:gem('回春','春',['#'],'防護',[0,0,3],1,'每次架盾撥出 2 點用來回復生命，其餘照常給盾。滿血時仍會撥出這 2 點。'),
    fork:gem('分岔','岔',['#'],'投射',[0,0,3],0,'投射物分射至主目標與一名鄰敵，每支造成原傷害的 60%。'),
    trap:gem('伏擊','伏',['##'],'投射',[0,0,3],1,'埋伏 3 秒。敵人將出手時，先造成原傷害加 2。'),
    quake:gem('餘震','餘',['#','#'],'延時餘波',[0,0,1],1,'將餘波改為中心及兩側各 2 傷害。'),
    interrupt:gem('破勢','破',['#'],'延時餘波',[0,0,0],1,'餘波打斷一名蓄力中的敵人，每戰成功一次。'),
    early:gem('快啟','快',['#'],'延時餘波',[0,0,0],0,'首次施放提前 0.6 秒，後續維持原 CD。'),
    echo:gem('迴響','迴',['#'],'反擊',[0,0,3],0,'反擊改為對攻擊者和相鄰敵人各造成 2 傷害。'),
    turn:gem('倒戈','倒',['##'],'打斷',[0,0,0],2,'將一次被打斷的單體攻擊轉向鄰敵，每戰一次。'),
    watch:{...gem('候勢','候',['#'],'打斷',[0,0,3],1,'技能就緒後最多等候 2 秒。敵人蓄力時立即出手，逾時照常施放。下次冷卻由出手時計算。'),fromRegion:1}
  };
  const pets={moss:{name:'苔燈靈',guard:4},cloud:{name:'雲羽靈',guard:5}};
  const shieldLimit=15;
  const relayDelay=15;
  function wardCast(value,gems){
    if(gems.includes('relay')){
      const later=Math.floor(value/2);
      return {now:value-later,later,heal:0};
    }
    if(gems.includes('mend'))return {now:value-2,later:0,heal:2};
    return {now:value,later:0,heal:0};
  }
  function openingShield(run){
    const focus=run.items.filter(i=>i.id==='focus'&&i.x!=null)
      .reduce((n,i)=>n+strength(i.id,i.rank),0);
    return Math.min(shieldLimit,(run.guard||0)+focus);
  }
  const attacks=new Set(['slash','fire','frost','bash','fist','fissure','lava']);
  const strength=(id,rank,power=0)=>defs[id].values[rank]+(attacks.has(id)?power:0);
  const recipes = [['fire','fissure','lava'],['fire','bash','fist'],['frost','shield','mirror']];
  const formulas = recipes.map(([a,b,id])=>({id,rank:4,inputs:[a,b],tier:1,legend:true}));
  for(const [id,skill] of Object.entries(defs)){
    if(skill.gem)continue;
    for(let tier=skill.min;tier<3;tier++)formulas.push({id,rank:tier+1,inputs:[id,id],tier,legend:false});
  }
  function accepts(formula,id,item){
    return item.id===id&&(formula.legend?item.rank>=formula.tier:item.rank===formula.tier);
  }
  const pages = [['fire','shield','fork','fissure'],['fire','bash','quake','early'],['frost','shield','trap','interrupt'],['echo','turn','dodge','focus']];
  const encounters = [
    {name:'晶甲蟲',hint:'甲殼撞擊',units:[['晶甲蟲',1,16,26,32,3]]},
    {name:'地窟蝠群',hint:'雙翼突襲',units:[['礦甲蝠',1,15,28,40,4],['左晶屑',0,2,40,42,4],['右晶屑',2,2,42,42,4]]},
    {name:'裂甲像',hint:'裂岩重擊',units:[['裂甲像',1,24,14,60,3,34,8,70,9]]},
    {name:'苔門石衛',hint:'石衛重擊',units:[['苔門石衛',1,28,12,72,4,40,10,80,12],['右晶屑',2,2,48,48,6]]}
  ];
  const regions=[
    {name:'苔門地窟',foes:encounters},
    {name:'沉鐘迴廊',foes:[
      {name:'鐘殼蟲',units:[['鐘殼蟲',1,23,24,32,4],['鈴晶',0,5,46,58,3]]},
      {name:'殘響蝠群',units:[['殘響蝠',1,24,25,35,4],['左鈴晶',0,5,34,45,3],['右鈴晶',2,5,43,45,3]]},
      {name:'鳴鐘像',units:[['鳴鐘像',1,34,18,55,4,33,12,65,11]]},
      {name:'守鐘人',units:[['守鐘人',1,40,19,62,5,40,14,72,13],['回聲晶',2,8,42,52,4]]}
    ]},
    {name:'白枝祭壇',foes:[
      {name:'白枝甲蟲',units:[['白枝甲蟲',1,30,24,34,5],['芽晶',2,7,43,48,4]]},
      {name:'棲枝夜蝠',units:[['棲枝夜蝠',1,32,23,35,5],['左芽晶',0,6,35,43,4],['右芽晶',2,6,47,43,4]]},
      {name:'裂根古像',units:[['裂根古像',1,44,16,51,5,32,13,68,13],['根晶',0,6,47,52,4]]},
      {name:'白枝祭守',units:[['白枝祭守',1,52,20,62,5,36,15,72,15],['左根晶',0,7,42,52,4],['右根晶',2,7,49,52,4]]}
    ]}
  ];
  const clockPassCell='3,0';
  const clockRoutes=[
    {id:'gate',name:'鐘樓正門',hint:'單體 · 4.5 秒重擊 11',encounter:regions[1].foes[2]},
    {id:'side',name:'修鐘側道',hint:'雙敵 · 3.8 秒重擊 8',encounter:{name:'修鐘側道',units:[
      ['敲鐘衛',1,24,20,50,4,29,9,70,8],['左銅鈴',0,12,29,35,4]
    ]}}
  ];
  const openingRegion={...regions[0],foes:[encounters[1],encounters[0],...encounters.slice(2)]};
  const opening=s=>!!s.guided&&s.region===0&&s.level<2&&!s.challenge;
  const region=s=>s.guided&&s.region===0&&!s.challenge?openingRegion:regions[s.region??0];
  const routes=s=>s.region===1&&s.level===2&&!s.challenge&&!s.watchTrial&&!s.rangerTrial?clockRoutes:null;
  function currentRoute(s){
    const choices=routes(s);
    return choices&&(choices.find(route=>route.id===s.route)||choices[0]);
  }
  const encounter=s=>s.rangerTrial?.encounter||s.challenge?.encounter||currentRoute(s)?.encounter||region(s).foes[s.level];
  function selectRoute(s,id){
    if(s.phase!=='shop'||!routes(s)?.some(route=>route.id===id))return false;
    s.route=id;
    return true;
  }
  const key=(x,y)=>x+','+y;
  function geometry(id,rot=0) {
    const d=defs[id]; let w=d.shape[0].length,h=d.shape.length;
    let cells=d.shape.flatMap((row,y)=>Array.from(row,(c,x)=>c==='#'?[x,y]:null).filter(Boolean));
    let ports=d.ports.map(p=>p.slice());
    for(let n=0;n<rot;n++) {
      cells=cells.map(([x,y])=>[h-1-y,x]);
      ports=ports.map(([x,y,dir])=>[h-1-y,x,(dir+1)%4]);
      [w,h]=[h,w];
    }
    return {cells,ports,w,h};
  }
  function page(level,region=0) {
    const stock=pages[level].slice();
    if(region===0&&level===2)stock[2]='mend';
    if(region===0&&level===3)stock[1]='relay';
    if(region===1&&level===1)stock[3]='watch';
    return stock.map(id=>{
      const floor=level===2&&['frost','shield'].includes(id)?1:defs[id].min;
      return offer(id,defs[id].gem?floor:Math.max(floor,region));
    });
  }
  function offer(id,rank,sale=false) {
    return {id,rank,price:sale?Math.floor(prices[rank]/2):prices[rank],sale};
  }
  const reserveLimit=10;
  const starterCells=['0,0','1,0','2,0','0,1','1,1','2,1'];
  const reserveCount=(s,except=[])=>s.items.filter(i=>i.x==null&&!except.includes(i.uid)).length;
  function fresh(region=0,level=0) {
    return {region,level,hp:30,gold:8,energy:5,phase:'shop',nextId:2,
      open:starterCells.slice(),items:[{uid:1,id:'slash',rank:0,rot:0,x:0,y:0,resale:0,locked:false}],shop:page(level,region)};
  }
  function guidedStart(){
    const s=fresh();
    s.guided=true;s.gold=4;s.shop=[];
    s.items[0].y=1;
    s.items.push({uid:2,id:'fire',x:0,y:0,rank:0,rot:0,resale:1,locked:false},
      {uid:3,id:'fork',x:null,y:null,rank:0,rot:0,resale:1,locked:false});
    s.nextId=4;
    return s;
  }
  const gateRound=s=>s.guided&&s.region===0&&s.level>=2&&!s.challenge;
  function guidedShop(level){
    const stock=level===2?['fire','shield','fissure','focus']:['interrupt','dodge','relay','fork'];
    return stock.map(id=>offer(id,defs[id].min));
  }
  function gateStart(){
    return {...guidedStart(),level:2,gold:14,shop:guidedShop(2)};
  }
  function debugStart(round){
    const region=Math.floor((round-1)/4),level=(round-1)%4;
    const s=guidedStart();
    s.region=region;s.level=level;
    if(round===2)s.gold=9;
    if(round>=3){s.gold=14;s.shop=region===0?guidedShop(level):page(level,region);}
    if(round>=4){
      const rank=region===0?0:region+1;
      s.items[0].rank=rank;
      s.items[1].rank=rank;
      s.items.push({uid:s.nextId++,id:region===0?'fire':'shield',rank,rot:0,x:1,y:1,resale:1,locked:false});
    }
    rememberBossShop(s);
    return s;
  }
  function rememberBossShop(s){
    if((s.region??0)!==0||s.level!==3||s.phase!=='shop'||s.challenge||s.rangerTrial||s.watchTrial||s.bossEntry)return;
    const {hp,maxHP,gold,energy,items,shop,nextId,open}=s;
    s.bossEntry=JSON.parse(JSON.stringify({hp,maxHP,gold,energy,items,shop,nextId,open}));
  }
  function retryBoss(s){
    if(s.phase!=='battle'||(s.region??0)!==0||s.level!==3||s.challenge||!s.bossEntry)return false;
    Object.assign(s,JSON.parse(JSON.stringify(s.bossEntry)),{phase:'shop',maxHP:s.bossEntry.maxHP??30});
    return true;
  }
  function occupies(i,x,y) {
    return i.x!=null&&geometry(i.id,i.rot).cells.some(([a,b])=>i.x+a===x&&i.y+b===y);
  }
  function canLeaveStep(s,skill){
    if(s.heroClass!=='ranger'||skill.id!=='dodge'||skill.rank!==0||skill.x==null)return false;
    const [dx,dy]=dirs[skill.rot],x=skill.x+dx,y=skill.y+dy;
    return s.open.includes(key(x,y))&&!s.items.some(item=>occupies(item,x,y));
  }
  function fits(s,i,x,y,rot,except=[]) {
    const others=s.items.filter(j=>j.uid!==i.uid&&!except.includes(j.uid)&&j.x!=null);
    if(!defs[i.id].gem&&others.filter(j=>j.id===i.id).length >= (i.id==='focus'?1:2)) return false;
    return geometry(i.id,rot).cells.every(([a,b])=>s.open.includes(key(x+a,y+b))&&!others.some(j=>occupies(j,x+a,y+b)));
  }
  function locate(s,i,except=[]) {
    for(let k=0;k<4;k++) {
      const rot=(i.rot+k)%4;
      for(let y=0;y<5;y++) for(let x=0;x<5;x++) if(fits(s,i,x,y,rot,except)) return {x,y,rot};
    }
    if(reserveCount(s,[i.uid,...except])<reserveLimit) return {x:null,y:null,rot:i.rot};
    return null;
  }
  function buy(s,n,at,rotation=0) {
    const o=s.shop[n];
    if(s.phase!=='shop'||!o||s.gold<o.price) return false;
    const item={uid:s.nextId,id:o.id,rank:o.rank,rot:rotation,locked:false,resale:Math.floor(o.price/2)};
    const pos=at || locate(s,item);
    if(!pos || (pos.x!=null&&!fits(s,item,pos.x,pos.y,pos.rot)) || (pos.x==null&&reserveCount(s)>=reserveLimit)) return false;
    Object.assign(item,pos); s.nextId++; s.gold-=o.price; s.shop[n]=null;s.items.push(item);return item;
  }
  function roll(s) {
    if(s.phase!=='shop'||s.gold<1||s.shop.every(o=>o?.pinned)) return false;
    const slots=s.shop.map((o,n)=>o?.pinned?-1:n).filter(n=>n>=0);
    const sale=Math.random()<0.15?slots[Math.floor(Math.random()*slots.length)]:-1;
    s.shop=s.shop.map((old,n)=>{
      if(old?.pinned)return old;
      let p=Math.random()*100;
      const rank=rollOdds(s).findIndex(weight=>(p-=weight)<0);
      const pool=Object.keys(defs).filter(id=>{
        const d=defs[id];
        return (s.region??0)>=(d.fromRegion??0)&&(d.gem?d.min===rank:d.min<=rank);
      });
      return offer(pool[Math.floor(Math.random()*pool.length)],rank,n===sale);
    });
    s.gold--;return true;
  }
  function combinations(s) {
    const list=[];
    for(let n=0;n<s.items.length;n++) for(const b of s.items.slice(n+1)) {
      const a=s.items[n];
      if(a.locked||b.locked||defs[a.id].gem||defs[b.id].gem) continue;
      const f=formulas.find(f=>{
        const [u,v]=f.inputs;
        return (accepts(f,u,a)&&accepts(f,v,b))||(accepts(f,u,b)&&accepts(f,v,a));
      });
      if(f)list.push({a,b,id:f.id,rank:f.rank});
    }
    return list;
  }
  function fusionPosition(s,{a,b,id}){
    return locate(s,{id,rot:0},[a.uid,b.uid]);
  }
  function merge(s,au,bu) {
    if(s.phase!=='shop')return false;
    const c=combinations(s).find(v=>v.a.uid===au&&v.b.uid===bu);
    if(!c)return false;
    const out={id:c.id,rank:c.rank,uid:s.nextId,rot:0,locked:false,resale:c.a.resale+c.b.resale};
    const pos=fusionPosition(s,c);if(!pos)return false;
    s.items=s.items.filter(i=>i.uid!==au&&i.uid!==bu);s.nextId++;
    Object.assign(out,pos);s.items.push(out);return out;
  }
  function shopIngredient(s,n) {
    const o=s.shop[n];
    return {...o,uid:s.nextId,rot:0,x:null,y:null,resale:Math.floor(o.price/2)};
  }
  function shopPairs(s,n) {
    if(s.phase!=='shop'||!s.shop[n])return [];
    const incoming=shopIngredient(s,n);
    return combinations({...s,items:[...s.items,incoming]})
      .filter(c=>c.b.uid===incoming.uid).map(c=>({...c,slot:n}));
  }
  function buyMerged(s,n,uid) {
    const o=s.shop[n];
    if(!o||s.gold<o.price||!shopPairs(s,n).some(c=>c.a.uid===uid))return false;
    const incoming=shopIngredient(s,n);
    const draft={...s,items:[...s.items,incoming],nextId:s.nextId+1};
    const out=merge(draft,uid,incoming.uid);
    if(!out)return false;
    s.items=draft.items;s.nextId=draft.nextId;s.shop[n]=null;s.gold-=o.price;
    return out;
  }
  function links(s) {
    const map=new Map();
    const items=s.items.filter(i=>i.x!=null);
    for(const i of items.filter(i=>!defs[i.id].gem)) {
      const gems=[];
      for(const [a,b,dir] of geometry(i.id,i.rot).ports) {
        const [dx,dy]=dirs[dir], x=i.x+a+dx,y=i.y+b+dy;
        const g=items.find(g=>defs[g.id].gem&&defs[g.id].tag===defs[i.id].tag&&
          geometry(g.id,g.rot).ports.some(([u,v,d])=>g.x+u===x&&g.y+v===y&&d===(dir+2)%4));
        if(g&&!gems.some(j=>j.id===g.id))gems.push(g);
      }
      map.set(i.uid,gems);
    }
    return map;
  }
  function adjacent(a,b){
    if(a.x==null||b.x==null)return false;
    return geometry(a.id,a.rot).cells.some(([x,y])=>dirs.some(([dx,dy])=>occupies(b,a.x+x+dx,a.y+y+dy)));
  }
  function total(s,won,hp) {
    if(s.phase!=='battle')return;
    s.hp=Math.max(0,hp);
    if(!won){s.phase='lost';delete s.bossEntry;return;}
    s.gold+=s.level===3?8:5;
    const max=s.maxHP||30;
    s.hp=s.level===3?max:Math.min(max,s.hp+6);
    if(s.level===3){s.phase='won';delete s.bossEntry;return;}
    delete s.route;
    s.level++;
    const stock=opening(s)?[]:gateRound(s)?guidedShop(s.level):page(s.level,s.region);
    s.shop=stock.map((next,n)=>s.shop[n]?.pinned?s.shop[n]:next);
    s.phase='shop';
    rememberBossShop(s);
  }
  function delve(s){
    const next=(s.region??0)+1;
    if(s.phase!=='won'||s.level!==3||next>=regions.length)return false;
    s.region=next;s.level=0;s.energy=5;
    s.shop=page(0,next).map((o,n)=>s.shop[n]?.pinned?s.shop[n]:o);
    s.phase='shop';
    return true;
  }
  return {defs,dirs,ranks,pets,strength,shieldLimit,openingShield,wardCast,relayDelay,prices,rollOdds,recipes,formulas,accepts,encounters,regions,region,encounter,routes,currentRoute,selectRoute,clockPassCell,delve,key,fresh,guidedStart,gateStart,debugStart,opening,gateRound,rememberBossShop,retryBoss,geometry,occupies,canLeaveStep,fits,locate,buy,roll,combinations,fusionPosition,merge,shopPairs,buyMerged,links,adjacent,reserveLimit,reserveCount,starterCells,total};
})();
