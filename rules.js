// 第一章的形狀、接口與冷卻。戰鬥時間以十分之一秒為單位。
'use strict';
const Rift = (() => {
  const dirs = [[0,-1],[1,0],[0,1],[-1,0]];
  const ranks = ['普通','高級','稀有','史詩','傳說'];
  const prices = [2,3,5,7,0];
  const ink = {steel:'#c1cbc3',fire:'#e49c69',ice:'#8fc2d3',earth:'#c8b886',gem:'#a8cfa4',light:'#d7ce88'};
  function skill(name,mark,element,shape,first,cd,values,desc,tag='',ports=[],min=0) {
    return {name,mark,color:ink[element],shape,first,cd,values,desc,tag,ports,min,gem:false};
  }
  function gem(name,mark,shape,tag,port,min,desc) {
    return {name,mark,color:ink.gem,shape,tag,ports:[port],min,desc,gem:true};
  }
  const defs = {
    slash:skill('輕斬','斬','steel',['#'],15,15,[3,5,6,8],'快速斬擊一名敵人。'),
    dodge:skill('側閃','閃','steel',['#'],18,50,[3,4,5,6],'接下來 2 秒內，減少首次來襲傷害。'),
    focus:skill('凝神','凝','light',['#'],0,0,[2,3,4,5],'開戰立即獲得格擋，每戰一次。'),
    fire:skill('火矢','火','fire',['##'],20,30,[5,7,9,11],'向一名敵人射出火矢。','投射',[[1,0,1]]),
    frost:skill('霜針','霜','ice',['##'],25,35,[3,4,5,6],'命中並施加一層冰結，使冷卻速度降低 10%。','投射',[[0,0,3]]),
    fissure:skill('地裂','裂','earth',['##','.#'],30,45,[0,4,5,6],'撕裂地面，打擊主目標與相鄰敵人。','',[],1),
    shield:skill('架盾','盾','ice',['##'],20,40,[5,6,8,10],'架起護盾，格擋會持續至抵消傷害。'),
    bash:skill('震擊','震','earth',['###'],25,55,[0,4,5,7],'優先攻擊蓄力中的敵人，取消該次蓄力。','打斷',[[2,0,1]],1),
    lava:skill('熔岩裂口','熔','fire',['###','.#.'],30,60,[0,0,0,0,5],'命中後 1.5 秒爆發，在目標位置再造成 4 傷害。','延時餘波',[[1,1,3],[1,1,2]],4),
    fist:skill('爆燃拳','拳','fire',['##','.#'],25,55,[0,0,0,0,6],'擊中蓄力者時向兩旁各打 3 傷害並打斷。','打斷',[[1,1,2]],4),
    mirror:skill('霜鏡','鏡','ice',['##','##'],20,60,[0,0,0,0,6],'獲得格擋。3 秒內首次成功格擋時回擊 4 傷害。','反擊',[[1,1,1]],4),
    fork:gem('分岔','岔',['#'],'投射',[0,0,3],0,'投射物分射至主目標與一名鄰敵，每支造成原傷害的 60%。'),
    trap:gem('伏擊','伏',['##'],'投射',[0,0,3],1,'埋伏 3 秒。敵人將出手時，先造成原傷害加 2。'),
    quake:gem('餘震','餘',['#','#'],'延時餘波',[0,0,1],1,'將餘波改為中心及兩側各 2 傷害。'),
    interrupt:gem('破勢','破',['#'],'延時餘波',[0,0,0],1,'餘波打斷一名蓄力中的敵人，每戰成功一次。'),
    early:gem('快啟','快',['#'],'延時餘波',[0,0,0],0,'首次施放提前 0.6 秒，後續維持原 CD。'),
    echo:gem('迴響','迴',['#'],'反擊',[0,0,3],0,'反擊改為對攻擊者和相鄰敵人各造成 2 傷害。'),
    turn:gem('倒戈','倒',['##'],'打斷',[0,0,0],2,'將一次被打斷的單體攻擊轉向鄰敵，每戰一次。')
  };
  const recipes = [['fire','fissure','lava'],['fire','bash','fist'],['frost','shield','mirror']];
  const pages = [['fire','shield','fork','fissure'],['fire','bash','quake','early'],['frost','shield','trap','interrupt'],['echo','turn','dodge','focus']];
  const encounters = [
    {name:'晶甲蟲',hint:'甲殼撞擊',units:[['晶甲蟲',1,16,26,32,3]]},
    {name:'地窟蝠群',hint:'雙翼突襲',units:[['礦甲蝠',1,15,28,40,4],['左晶屑',0,2,40,42,4],['右晶屑',2,2,42,42,4]]},
    {name:'裂甲像',hint:'裂岩重擊',units:[['裂甲像',1,24,14,60,3,34,8,70,9]]},
    {name:'苔門石衛',hint:'石衛重擊',units:[['苔門石衛',1,28,12,72,4,40,10,80,12],['右晶屑',2,2,48,48,6]]}
  ];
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
  function page(level) {
    return pages[level].map(id=>offer(id,level===2&&['frost','shield'].includes(id)?1:defs[id].min));
  }
  function offer(id,rank,sale=false) {
    return {id,rank,price:sale?Math.floor(prices[rank]/2):prices[rank],sale};
  }
  function fresh() {
    return {level:0,hp:30,gold:8,phase:'shop',expansion:0,nextId:2,
      open:['0,0','1,0','2,0','0,1','1,1','2,1'],items:[{uid:1,id:'slash',rank:0,rot:0,x:0,y:0,resale:0,locked:false}],shop:page(0)};
  }
  function occupies(i,x,y) {
    return i.x!=null&&geometry(i.id,i.rot).cells.some(([a,b])=>i.x+a===x&&i.y+b===y);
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
    if(s.items.filter(j=>j.x==null&&j.uid!==i.uid&&!except.includes(j.uid)).length<2) return {x:null,y:null,rot:i.rot};
    return null;
  }
  function buy(s,n,at,rotation=0) {
    const o=s.shop[n];
    if(s.phase!=='shop'||!o||s.gold<o.price) return false;
    const item={uid:s.nextId,id:o.id,rank:o.rank,rot:rotation,locked:false,resale:Math.floor(o.price/2)};
    const pos=at || locate(s,item);
    if(!pos || (pos.x!=null&&!fits(s,item,pos.x,pos.y,pos.rot)) || (pos.x==null&&s.items.filter(j=>j.x==null).length>=2)) return false;
    Object.assign(item,pos); s.nextId++; s.gold-=o.price; s.shop[n]=null;s.items.push(item);return item;
  }
  function roll(s) {
    if(s.phase!=='shop'||s.gold<1) return false;
    const sale=Math.random()<0.15?Math.floor(Math.random()*4):-1;
    s.shop=Array.from({length:4},(_,n)=>{
      const p=Math.random(), rank=p<.65?0:p<.95?1:2;
      const pool=Object.keys(defs).filter(id=>defs[id].gem?defs[id].min===rank:defs[id].min<=rank);
      return offer(pool[Math.floor(Math.random()*pool.length)],rank,n===sale);
    });
    if(s.level===0&&!s.shop.some(o=>o.price<=3&&['fire','frost','slash','fissure','bash'].includes(o.id))){
      s.shop[0]=offer('fire',0,sale===0);
    }
    s.gold--;return true;
  }
  function combinations(s) {
    const list=[];
    for(let n=0;n<s.items.length;n++) for(const b of s.items.slice(n+1)) {
      const a=s.items[n];
      if(a.locked||b.locked||defs[a.id].gem||defs[b.id].gem) continue;
      if(a.id===b.id&&a.rank===b.rank&&a.rank<3) list.push({a,b,id:a.id,rank:a.rank+1});
      else if(a.rank>=1&&b.rank>=1) {
        const r=recipes.find(([u,v])=>(a.id===u&&b.id===v)||(a.id===v&&b.id===u));
        if(r) list.push({a,b,id:r[2],rank:4});
      }
    }
    return list;
  }
  function merge(s,au,bu) {
    if(s.phase!=='shop')return false;
    const c=combinations(s).find(v=>v.a.uid===au&&v.b.uid===bu);
    if(!c)return false;
    const out={id:c.id,rank:c.rank,uid:s.nextId,rot:0,locked:false,resale:c.a.resale+c.b.resale};
    const pos=locate(s,out,[au,bu]);if(!pos)return false;
    s.items=s.items.filter(i=>i.uid!==au&&i.uid!==bu);s.nextId++;
    Object.assign(out,pos);s.items.push(out);return out;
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
  function expand(s,x,y) {
    const k=key(x,y);
    if(s.phase!=='expand'||s.expansion<1||x<0||y<0||x>4||y>4||s.open.includes(k)||!dirs.some(([a,b])=>s.open.includes(key(x+a,y+b))))return false;
    s.open.push(k);if(--s.expansion===0)s.phase='shop';return true;
  }
  function total(s,won,hp) {
    if(s.phase!=='battle')return;
    s.hp=Math.max(0,hp);
    if(!won){s.phase='lost';return;}
    s.gold+=s.level===3?8:5;
    s.hp=s.level===3?30:Math.min(30,s.hp+6);
    if(s.level===3){s.phase='won';return;}
    s.level++; s.shop=page(s.level);
    s.expansion=s.level<=2?2:0;s.phase=s.expansion?'expand':'shop';
  }
  return {defs,dirs,ranks,prices,recipes,encounters,key,fresh,geometry,occupies,fits,locate,buy,roll,combinations,merge,links,expand,total};
})();
