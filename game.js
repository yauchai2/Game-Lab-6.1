'use strict';
(()=>{
const $=id=>document.getElementById(id);
const {defs,ranks,geometry,encounters}=Rift;
const saveKey='rift-seal.chapter-one.v1';
function load(){
  try{const s=JSON.parse(localStorage.getItem(saveKey));if(s&&['shop','expand','won','lost'].includes(s.phase)&&encounters[s.level]&&Array.isArray(s.items)&&s.items.every(i=>defs[i.id]))return s;}catch{}
  return Rift.fresh();
}
let run=load(), battle=null, sel=null, paused=false, speed=1, dragging=false, grab=[0,0], modal='', accum=0;
let bookOpen=true, gesture=null, suppressClick=false, statusTimer, inspectOpen=false;
const compactLayout=matchMedia('(max-width: 700px), (max-width: 1100px) and (any-pointer: coarse)');
const inShop=()=>run.phase==='shop';
function setBook(open){
  bookOpen=open;
  $('workbench').classList.toggle('stowed',!open);
  $('workbench').inert=!open;
  $('bookToggle').setAttribute('aria-expanded',String(open));
  $('bookToggle').hidden=open&&!compactLayout.matches;
  $('bookToggle').setAttribute('aria-label',open?'收起符印冊':'打開符印冊');
  if(!open){sel=null;inspectOpen=false;renderInspector();}
}
function save(){if(run.phase==='battle')return;try{localStorage.setItem(saveKey,JSON.stringify(run));}catch{}}
function info(text){
  clearTimeout(statusTimer);
  $('status').textContent=text;$('status').classList.add('show');
  statusTimer=setTimeout(()=>$('status').classList.remove('show'),3300);
}
function selection(){
  if(!sel)return null;
  return sel.kind==='shop'?run.shop[sel.n]:run.items.find(i=>i.uid===sel.n);
}
function pick(kind,n){const i=kind==='shop'?run.shop[n]:run.items.find(i=>i.uid===n);sel=i?{kind,n,rot:i.rot||0}:null;}
function select(kind,n){
  pick(kind,n);inspectOpen=false;setBook(true);render();
  if(compactLayout.matches&&kind==='shop'&&!visibleInStage($('board'))) $('board').scrollIntoView({block:'center'});
}
function visibleInStage(el){
  const bounds=el.getBoundingClientRect(),stage=$('stage').getBoundingClientRect();
  return bounds.top>=stage.top&&bounds.bottom<=stage.bottom-$('action').offsetHeight-10;
}
function mini(id,rot=0){
  const {w,h,cells}=geometry(id,rot);
  let parts='';
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)parts+='<i class="'+(cells.some(c=>c[0]===x&&c[1]===y)?'':'blank')+'"></i>';
  return '<span class="tile-shape" style="color:'+defs[id].color+';grid-template-columns:repeat('+w+',7px)">'+parts+'</span>';
}
function paintIcons(root){root.querySelectorAll('canvas[data-icon]').forEach(c=>Art.icon(c,c.dataset.icon));}
function button(label,fn,disabled=false){const b=document.createElement('button');b.textContent=label;b.disabled=disabled;b.onclick=fn;return b;}
function showDialog(title,html,type='info'){
  modal=type;$('dialogTitle').textContent=title;$('dialogBody').innerHTML=html;$('overlay').hidden=false;
  $('overlay').querySelector('.dialog').scrollTop=0;$('close').focus({preventScroll:true});
}
function dismiss(){modal='';$('overlay').hidden=true;accum=0;}
function openHelp(){
  const controls=compactLayout.matches?'先點選拼塊，再點「旋轉」或「詳情」。可在詳情裡鎖定或出售。':'拿起拼塊後按 R 旋轉，或按 Esc 放回。點選拼塊可查看數值、鎖定或出售。';
  const fusion=compactLayout.matches?'可拖疊兩件相容材料，或依次點選兩件材料，預覽合成。':'把相容的兩件材料拖到一起，放手可預覽合成。';
  showDialog('操作說明','<ol class="how"><li>將攤上的符印拖入冊中購買。點價格可自動收納，也可先點符印再點空格。</li><li>'+controls+'兩個備用欄可暫存任意形狀。</li><li>將寶石切面對準相容技能的白色接口。接通的拼塊會亮起，選取它即可查看效果。</li><li>'+fusion+'兩件同名同階技能可升階。高級火矢配高級地裂可合成熔岩裂口，完整配方收錄在「合成」。</li><li>開戰後技能依 CD 自動施放。打贏前兩關可各選兩個相鄰格擴充。擊倒第四關的苔門石衛即通關。</li></ol><p>整備進度會儲存在此瀏覽器。戰鬥中重新開啟會回到戰前整備。</p>');
}
function openIntel(){
  const enc=encounters[run.level];
  const rows=enc.units.map(([name,pos,hp,first,cd,hit,start,wind,period,heavy])=>'<div class="enemy-row"><div><b>'+name+'</b><small>'+['左位','中位','右位'][pos]+'　生命 '+hp+'</small></div><div>首次 '+(first/10)+' 秒　／　攻擊 '+hit+'　／　CD '+(cd/10)+' 秒'+(start?'<small>'+(start/10)+' 秒開始蓄力，'+((start+wind)/10)+' 秒造成 '+heavy+' 傷害</small>':'')+'</div></div>').join('');
  showDialog('敵情 · '+enc.name,rows);
}
function openForge(pair=null){
  if(!inShop())return;
  const cs=pair?Rift.combinations(run).filter(c=>c.a.uid===pair.a.uid&&c.b.uid===pair.b.uid):Rift.combinations(run);
  let content='<h3>可合成</h3>';
  if(cs.length===0)content+='<p>兩枚同名同階技能可升階。異名配方需要兩件高級以上材料。鎖定中的技能需先解鎖。</p>';
  for(const c of cs){
    const d=defs[c.id];
    content+='<div class="recipe"><div><b>'+mini(c.id)+'　'+ranks[c.rank]+' '+d.name+'</b><small>'+defs[c.a.id].name+' #'+c.a.uid+' ＋ '+defs[c.b.id].name+' #'+c.b.uid+'　·　首次 '+(d.first/10)+' 秒　CD '+(d.cd?d.cd/10+' 秒':'每戰一次')+'</small><small>'+d.desc+'　效果值 '+d.values[c.rank]+'</small></div><button data-merge="'+c.a.uid+','+c.b.uid+'">確認合成</button></div>';
  }
  if(!pair)content+='<h3>傳說配方</h3>'+Rift.recipes.map(([a,b,out])=>'<div class="recipe"><div>'+defs[a].name+' ＋ '+defs[b].name+'<small>'+defs[out].desc+'</small></div><b>'+defs[out].name+'</b></div>').join('');
  showDialog(pair?'合成預覽':'合成工房',content,'forge');
  $('dialogBody').querySelectorAll('[data-merge]').forEach(b=>b.onclick=()=>{
    const ids=b.dataset.merge.split(',').map(Number),out=Rift.merge(run,...ids);
    if(!out){info('成品空間不足，請先騰出格位或備用欄。');dismiss();return;}
    dismiss();setBook(true);pick('item',out.uid);commit('已合成'+ranks[out.rank]+defs[out.id].name+'，可重新配置接口。');
  });
}
function commit(msg){save();render();if(msg)info(msg);}
function purchase(n,at){
  const offer=run.shop[n];
  if(!offer)return;
  if(run.gold<offer.price){info('金幣不足。');return;}
  const i=Rift.buy(run,n,at,sel?.kind==='shop'&&sel.n===n?sel.rot:0);
  if(!i){info('無法放入這個位置。請檢查空格、備用欄及同名上限。');return;}
  pick('item',i.uid);commit('已購買'+defs[i.id].name+'，放入'+(i.x==null?'備用欄':'技能盤')+'。');
}
function place(x,y){
  const i=selection();
  if(!inShop()||!i)return;
  const at={x,y,rot:sel.rot};
  if(sel.kind==='shop'){purchase(sel.n,at);return;}
  if(x==null&&run.items.filter(j=>j.x==null&&j.uid!==i.uid).length>=2){info('兩個備用欄都已使用。');return;}
  if(x!=null&&!Rift.fits(run,i,x,y,sel.rot)){info('放置失敗，請檢查重疊、邊界與同名技能上限。');return;}
  Object.assign(i,at);commit(x==null?'已放入備用欄。':'已放置'+defs[i.id].name+'。');
}
function rotate(){
  const i=selection();if(!inShop()||!i)return;
  const previous=geometry(i.id,sel.rot);
  sel.rot=(sel.rot+1)%4;
  if(dragging){
    grab=[previous.h-1-grab[1],grab[0]];
    drawCarry();trackPointer(gesture.lastX,gesture.lastY);return;
  }
  if(sel.kind==='item'&&(i.x==null||Rift.fits(run,i,i.x,i.y,sel.rot))){
    i.rot=sel.rot;save();info('已順時針旋轉。');
  }else info('已旋轉預覽，點空格放置。');
  if(!dragging)render();
}
function clearGhost(){
  $('app').querySelectorAll('.merge-ready').forEach(el=>el.classList.remove('merge-ready'));
  $('board').querySelectorAll('.good,.bad,.resonance').forEach(b=>b.classList.remove('good','bad','resonance'));
  document.querySelector('.reserve-row').classList.remove('drop-target');
}
function ghost(x,y){
  clearGhost();
  const i=selection();if(!inShop()||!i)return;
  const legal=Rift.fits(run,i,x,y,sel.rot)&&(sel.kind!=='shop'||run.gold>=i.price);
  function mark(piece,cls){
    for(const [a,b] of geometry(piece.id,piece.rot).cells)
      $('board').querySelector('[data-cell="'+(piece.x+a)+','+(piece.y+b)+'"]')?.classList.add(cls);
  }
  const probe={...i,x,y,rot:sel.rot,uid:i.uid??-1};
  mark(probe,legal?'good':'bad');
  if(!legal)return sel.kind==='shop'&&run.gold<i.price?'金幣不足':'位置不合';
  const items=run.items.filter(j=>j.uid!==probe.uid).concat(probe);
  let hint=sel.kind==='shop'?'放開購買 · '+i.price+' 金':'放開放置';
  for(const [host,gems] of Rift.links({...run,items})){
    const matched=host===probe.uid?gems:gems.filter(g=>g.uid===probe.uid);
    if(matched.length){
      const skill=items.find(j=>j.uid===host);
      mark(skill,'resonance');matched.forEach(g=>mark(g,'resonance'));
      hint+=' · '+defs[skill.id].name+'＋'+matched.map(g=>defs[g.id].name).join('、');
    }
  }
  return hint;
}
function drawCarry(){
  const i=selection(),carrier=$('carry'),tiles=$('carriedTiles');tiles.replaceChildren();
  const cell=$('board').firstElementChild,{columnGap,rowGap}=getComputedStyle($('board'));
  const w=cell.offsetWidth,h=cell.offsetHeight;
  const g=geometry(i.id,sel.rot);
  carrier.style.setProperty('--tile',defs[i.id].color);
  for(const [idx,[x,y]] of g.cells.entries()){
    const tile=document.createElement('i');
    tile.style.left=((x-grab[0])*(w+parseFloat(columnGap))-w/2)+'px';
    tile.style.top=((y-grab[1])*(h+parseFloat(rowGap))-h/2)+'px';
    tile.style.width=w+'px';tile.style.height=h+'px';
    if(idx===0){const icon=document.createElement('canvas');Art.icon(icon,i.id);tile.append(icon);}
    tiles.append(tile);
  }
}
function mergeUnder(target){
  if(sel?.kind!=='item')return null;
  const other=target?.closest('[data-pick^="item:"]');
  if(!other)return null;
  const uid=Number(other.dataset.pick.split(':')[1]);
  if(uid===sel.n)return null;
  return Rift.combinations(run).find(({a,b})=>(a.uid===sel.n&&b.uid===uid)||(a.uid===uid&&b.uid===sel.n));
}
function trackPointer(clientX,clientY){
  const compact=compactLayout.matches,bounds=$('app').getBoundingClientRect(),scale=bounds.width/1440;
  const x=compact?clientX:(clientX-bounds.left)/scale;
  const y=compact?clientY:(clientY-bounds.top)/scale;
  $('carry').style.transform='translate('+x+'px,'+y+'px)';
  if(compact)$('carry').style.setProperty('--hint-offset',(Math.min(Math.max(clientX,108),innerWidth-108)-clientX)+'px');
  const target=document.elementFromPoint(clientX,clientY);
  const cell=target?.closest('[data-cell]');
  let hint=compact?'拖到書內的格位':'R 旋轉 · Esc 放回';
  if(cell){const [x,y]=cell.dataset.cell.split(',').map(Number);hint=ghost(x-grab[0],y-grab[1]);}
  else{
    clearGhost();
    if(target?.closest('.reserve-row')){
      document.querySelector('.reserve-row').classList.add('drop-target');
      hint='放開暫存';
    }
  }
  const fusion=mergeUnder(target);
  $('carry').dataset.hint=fusion?'放開預覽合成 · '+defs[fusion.id].name:hint;
  if(fusion){
    clearGhost();
    document.querySelectorAll('[data-pick="item:'+fusion.a.uid+'"],[data-pick="item:'+fusion.b.uid+'"]').forEach(el=>el.classList.add('merge-ready'));
  }
  return target;
}
function finishGesture(cancel=false){
  if(!gesture)return;
  if(dragging){
    suppressClick=true;
    if(cancel){sel=gesture.previous;if(!gesture.wasOpen)setBook(false);}
  }
  const id=gesture.pointerId;
  gesture=null;dragging=false;grab=[0,0];$('carry').hidden=true;$('app').classList.remove('carrying');
  clearGhost();if($('app').hasPointerCapture(id))$('app').releasePointerCapture(id);
  if(cancel)render();
}
document.addEventListener('pointerdown',ev=>{
  if(gesture||!ev.isPrimary||ev.button!==0)return;
  suppressClick=false;
  const source=ev.target.closest('[data-pick]');
  if(modal||!inShop()||!source||ev.target.closest('.buy-price'))return;
  const [kind,num]=source.dataset.pick.split(':');
  gesture={kind,n:Number(num),pointerId:ev.pointerId,dx:Number(source.dataset.dx||0),dy:Number(source.dataset.dy||0),
    fromX:ev.clientX,fromY:ev.clientY,lastX:ev.clientX,lastY:ev.clientY,previous:sel?{...sel}:null,wasOpen:bookOpen};
});
document.addEventListener('pointermove',ev=>{
  if(!gesture||ev.pointerId!==gesture.pointerId)return;
  gesture.lastX=ev.clientX;gesture.lastY=ev.clientY;
  if(!dragging){
    if(Math.hypot(ev.clientX-gesture.fromX,ev.clientY-gesture.fromY)<(ev.pointerType==='touch'?8:5))return;
    const {kind,n,dx,dy}=gesture;
    if(sel?.kind!==kind||sel.n!==n)pick(kind,n);
    if(!selection()){finishGesture(true);return;}
    grab=[dx,dy];
    const i=selection();
    // Keep the same grabbed cell when a rotation is pending.
    if(kind==='item'&&i.x!=null){
      for(let r=i.rot;r!==sel.rot;r=(r+1)%4)grab=[geometry(i.id,r).h-1-grab[1],grab[0]];
    }
    dragging=true;inspectOpen=false;setBook(true);$('app').setPointerCapture(ev.pointerId);
    $('carry').hidden=false;$('app').classList.add('carrying');drawCarry();
  }
  ev.preventDefault();trackPointer(ev.clientX,ev.clientY);
});
document.addEventListener('pointerup',ev=>{
  if(!gesture||ev.pointerId!==gesture.pointerId)return;
  if(!dragging){finishGesture();return;}
  const target=trackPointer(ev.clientX,ev.clientY),cell=target?.closest('[data-cell]');
  const reserve=target?.closest('.reserve-row');
  const fusion=mergeUnder(target);
  if(fusion){finishGesture();render();openForge(fusion);return;}
  if(!cell&&!reserve){finishGesture(true);return;}
  const offset=grab.slice();finishGesture();
  if(cell){const [x,y]=cell.dataset.cell.split(',').map(Number);place(x-offset[0],y-offset[1]);}
  else place(null,null);
  render();
});
document.addEventListener('click',ev=>{if(suppressClick&&ev.detail){ev.preventDefault();ev.stopPropagation();suppressClick=false;}},true);
document.addEventListener('pointercancel',ev=>{if(gesture?.pointerId===ev.pointerId)finishGesture(true);});
$('app').addEventListener('lostpointercapture',ev=>{if(ev.target===$('app')&&gesture?.pointerId===ev.pointerId)finishGesture(true);});
window.addEventListener('blur',()=>finishGesture(true));
function tapItem(event,i){
  if(compactLayout.matches&&inShop()){
    const fusion=mergeUnder(event.currentTarget);
    if(fusion){openForge(fusion);return;}
    const cell=event.currentTarget.dataset.cell;
    if(cell&&sel?.kind==='item'&&sel.n===i.uid){
      const [x,y]=cell.split(',').map(Number);
      if((x!==i.x||y!==i.y)&&Rift.fits(run,i,x,y,sel.rot)){place(x,y);return;}
    }
  }
  select('item',i.uid);
}
function renderBoard(){
  const connections=Rift.links(run), linked=new Set();
  for(const [uid,gs] of connections)if(gs.length){linked.add(uid);gs.forEach(g=>linked.add(g.uid));}
  const root=$('board');root.replaceChildren();
  const selected=compactLayout.matches&&inShop()?selection():null;
  for(let y=0;y<5;y++)for(let x=0;x<5;x++){
    const k=Rift.key(x,y),open=run.open.includes(k),i=run.items.find(j=>Rift.occupies(j,x,y));
    const cell=document.createElement('button');cell.className='cell '+(open?'empty':'locked');cell.dataset.cell=k;
    if(!open&&run.phase!=='expand')cell.tabIndex=-1;
    cell.setAttribute('aria-label',String.fromCharCode(65+x)+(y+1)+' '+(i?defs[i.id].name:open?'空格':'未開放'));
    const validPlacement=open&&selected&&(!i||(i===selected&&(i.x!==x||i.y!==y)))
      &&Rift.fits(run,selected,x,y,sel.rot)&&(sel.kind!=='shop'||run.gold>=selected.price);
    if(run.phase==='expand'&&!open&&Rift.dirs.some(([a,b])=>run.open.includes(Rift.key(x+a,y+b))))cell.classList.add('grow');
    if(i){
      const d=defs[i.id],g=geometry(i.id,i.rot),offset=[x-i.x,y-i.y];
      const first=g.cells.slice().sort((a,b)=>a[1]-b[1]||a[0]-b[0])[0];
      const leading=first[0]===offset[0]&&first[1]===offset[1];
      cell.className='cell item'+(leading?'':' continue')+(linked.has(i.uid)?' linked':'')+(sel?.kind==='item'&&sel.n===i.uid?' sel':'');
      cell.style.setProperty('--tile',d.color);cell.title=d.name+' · '+ranks[i.rank];
      if(leading)cell.innerHTML='<canvas data-icon="'+i.id+'"></canvas>'+(i.locked?'<small>▣</small>':'');
      for(const [a,b,dir] of g.ports)if(a===offset[0]&&b===offset[1])cell.insertAdjacentHTML('beforeend','<i class="socket p'+dir+'"></i>');
      const live=battle?.skills.find(s=>s.uid===i.uid);
      if(leading&&live)cell.dataset.live=i.uid;
      if(leading&&live&&live.next!==Infinity){
        const start=live.last<0?0:live.last;
        const pct=Math.min(100,100*(battle.tick-start)/Math.max(1,live.next-start));
        cell.insertAdjacentHTML('beforeend','<span class="cd-line"><i style="width:'+pct+'%"></i></span>');
      }
      if(leading&&live)cell.insertAdjacentHTML('beforeend','<span class="cd">'+(live.next===Infinity?'✓':(Math.max(0,live.next-battle.tick)/10).toFixed(1))+'</span>');
      cell.dataset.pick='item:'+i.uid;cell.dataset.dx=offset[0];cell.dataset.dy=offset[1];
    }
    if(validPlacement)cell.classList.add('placement');
    cell.onclick=event=>{
      if(run.phase==='expand'){
        if(Rift.expand(run,x,y))commit(run.expansion?'再選 '+run.expansion+' 格。':'擴充完成，可以整備。');
        else info('請選擇與已開放格共邊的亮色格。');
      }else if(i)tapItem(event,i);
      else if(inShop()&&selection())place(x,y);
    };
    cell.onpointerenter=event=>{if(event.pointerType==='mouse'&&!dragging&&!i)ghost(x,y);};

    root.append(cell);
  }
  paintIcons(root);
}
function renderReserve(){
  const r=$('reserve');r.replaceChildren();
  const stored=run.items.filter(i=>i.x==null);
  for(let n=0;n<2;n++){
    const i=stored[n],b=button(i?defs[i.id].name:'＋',event=>{if(i)tapItem(event,i);else if(inShop())place(null,null);});
    b.title=i?defs[i.id].name:'存入選取的拼塊';if(i)b.dataset.pick='item:'+i.uid;
    if(i&&sel?.kind==='item'&&sel.n===i.uid)b.style.borderColor='var(--accent)';
    r.append(b);
  }
}
function renderInspector(){
  const root=$('inspector'),i=selection();
  const compact=compactLayout.matches;
  $('touchTools').hidden=!compact||!i||!bookOpen;
  $('touchRotate').hidden=!inShop();
  $('touchInspect').setAttribute('aria-expanded',String(compact&&inspectOpen));
  root.hidden=!i||!bookOpen||(compact&&!inspectOpen);
  if(root.hidden){root.replaceChildren();return;}
  const d=defs[i.id],links=Rift.links(run);
  let gems=sel.kind==='item'?links.get(i.uid)||[]:[];
  const host=d.gem&&sel.kind==='item'?run.items.find(s=>(links.get(s.uid)||[]).some(g=>g.uid===i.uid)):null;
  const tags=[ranks[i.rank],d.gem?'輔助寶石':d.tag||'主動技能'];
  const first=d.first-(gems.some(g=>g.id==='early')?6:0);
  let describe=d.desc;
  if(!d.gem){describe+='　'+(['focus','shield','mirror'].includes(i.id)?'格擋 ':i.id==='dodge'?'減傷 ':'傷害 ')+d.values[i.rank]+'。';}
  if(gems.length){
    const keys=gems.map(g=>g.id), val=d.values[i.rank];
    if(keys.includes('fork'))describe='對主目標及一名鄰敵各打 '+Math.round(val*.6)+' 傷害。'+(i.id==='frost'?'各加一層冰結。':'');
    if(keys.includes('trap'))describe='埋伏 3 秒，在敵人攻擊前打 '+(val+2)+' 傷害。';
    if(i.id==='lava')describe='命中 5，1.5 秒後'+(keys.includes('quake')?'主格及鄰格各 2':'中心 4')+'。'+(keys.includes('interrupt')?'餘波可打斷一次。':'');
    if(keys.includes('echo'))describe='取得 6 格擋，首次成功格擋時向攻擊者及鄰敵各回擊 2。';
  }
  if(gems.length)describe+=' 已接'+gems.map(g=>defs[g.id].name).join('、')+'。';
  if(host)describe+=' 已接通'+defs[host.id].name+'。';
  root.innerHTML='<span class="eyebrow" style="color:'+d.color+'">'+tags.join('　·　')+'</span><h3>'+d.name+'　'+mini(i.id,sel.rot)+'</h3>'+
    (d.gem?'<div class="timings"><span>相容技能<b>'+d.tag+'</b></span></div>':'<div class="timings"><span>首次施放<b>'+(first/10).toFixed(1)+' s</b></span><span>循環 CD<b>'+(d.cd?(d.cd/10).toFixed(1)+' s':'每戰一次')+'</b></span></div>')+
    '<p>'+describe+'</p><div class="mini-actions"></div>';
  const actions=root.lastElementChild;
  const close=button('×',()=>{
    if(compact)inspectOpen=false;
    else sel=null;
    render();
  });close.className='inspect-close';close.setAttribute('aria-label','收起詳情');root.append(close);
  if(!inShop())return;

  actions.append(button('↻ 旋轉',rotate));
  if(sel.kind==='item'){
    actions.append(button(i.x==null?'自動上盤':'暫存',()=>{
      if(i.x!=null)place(null,null);
      else{const p=Rift.locate(run,i);if(p?.x!=null){sel.rot=p.rot;place(p.x,p.y);}else info('請先騰出足夠的連續格位。');}
    }));
    actions.append(button(i.locked?'解鎖':'鎖定',()=>{i.locked=!i.locked;commit(i.locked?'已鎖定，合成及出售會略過此拼塊。':'已解鎖。');}));
    actions.append(button('售出 '+i.resale+' 金',()=>{
      showDialog('出售'+d.name,'<p>回收 '+i.resale+' 金，釋放佔用的格位。</p><button class="primary" id="confirmSell">確認出售</button>');
      $('confirmSell').onclick=()=>{if(inShop()&&!i.locked){run.items=run.items.filter(v=>v.uid!==i.uid);run.gold+=i.resale;sel=null;dismiss();commit('已出售'+d.name+'。');}};
    },i.locked));
  }else actions.append(button('購買 '+i.price+' 金',()=>purchase(sel.n),run.gold<i.price));
}
function renderMarket(){
  const fighting=!!battle;
  $('lower').hidden=fighting;
  syncShopJump();
  $('refresh').disabled=!inShop()||run.gold<1;$('logButton').hidden=!fighting;
  const root=$('stock');
  if(fighting)return;
  root.replaceChildren();
  run.shop.forEach((o,n)=>{
    if(!o){const sold=document.createElement('div');sold.className='sold';sold.textContent='已售出';root.append(sold);return;}
    const d=defs[o.id],card=document.createElement('div');card.className='card'+(sel?.kind==='shop'&&sel.n===n?' selected':'');card.dataset.offer=n;card.tabIndex=0;
    card.style.setProperty('--tile',d.color);card.dataset.pick='shop:'+n;card.setAttribute('role','group');card.setAttribute('aria-label',d.name+'，'+o.price+' 金');
    card.onclick=()=>select('shop',n);card.onkeydown=e=>{if(e.key==='Enter')select('shop',n);};
    card.innerHTML='<canvas data-icon="'+o.id+'"></canvas><h3>'+d.name+'</h3>';
    const buy=button('',()=>{},!inShop()||run.gold<o.price);
    buy.className='buy-price';buy.innerHTML='<i class="price-coin"></i> '+(o.sale?'半價 ':'')+o.price;
    buy.title='購買'+d.name+'（'+o.price+' 金）';buy.setAttribute('aria-label',buy.title);
    buy.onclick=e=>{e.stopPropagation();purchase(n);};card.append(buy);root.append(card);
  });paintIcons(root);
}
function syncVitals(){
  const hp=battle?battle.hp:run.hp;
  $('healthVal').textContent=hp+' / 30';$('blockVal').textContent=battle?.block?' ◇ '+battle.block:'';
  $('healthFill').style.width=(hp/30*100)+'%';
  $('clockTag').textContent=battle?(battle.tick/10).toFixed(1)+' s':'';
}
function syncClocks(){
  syncVitals();if(!bookOpen||!battle)return;
  for(const cell of $('board').querySelectorAll('[data-live]')){
    const skill=battle.skills.find(s=>s.uid===Number(cell.dataset.live));
    if(!skill)continue;
    cell.querySelector('.cd').textContent=skill.next===Infinity?'✓':(Math.max(0,skill.next-battle.tick)/10).toFixed(1);
    const bar=cell.querySelector('.cd-line i');
    if(bar){const start=Math.max(0,skill.last);bar.style.width=Math.min(100,100*(battle.tick-start)/Math.max(1,skill.next-start))+'%';}
  }
}
function render(){
  $('app').classList.toggle('fighting',!!battle);
  $('app').style.setProperty('--enemy-top',[353,356,305,285][run.level]+'px');
  placeScenery();
  const e=encounters[run.level];$('enemyTitle').textContent=e.name;
  $('route').innerHTML=encounters.map((v,n)=>(n?'<span class="route-line"></span>':'')+'<span class="route-step '+(n===run.level?'on':n<run.level?'past':'')+'"><i></i><span>'+['入口','蝠群','石廊','首領'][n]+'</span></span>').join('');
  syncVitals();
  $('gold').textContent=run.gold;
  const used=run.items.filter(i=>i.x!=null).reduce((n,i)=>n+geometry(i.id,i.rot).cells.length,0);
  $('capacity').textContent=used+' / '+run.open.length+' 格';$('speed').hidden=!battle||battle.done;
  $('speed').textContent=speed+'×';$('clockTag').textContent=battle?(battle.tick/10).toFixed(1)+' s':'';
  $('action').disabled=run.phase==='expand';
  $('action').textContent=battle?(battle.done?(battle.won?'領取戰果　→':'查看戰果　→'):paused?'▶　繼續':'Ⅱ　暫停'):run.phase==='expand'?'選擇擴充格 ×'+run.expansion:run.phase==='won'?'章節完成　✓':run.phase==='lost'?'重新挑戰':'▶　開始戰鬥';
  $('forge').disabled=!inShop();const count=Rift.combinations(run).length;$('forge').textContent='◇　合成'+(count?' ('+count+')':'');
  renderBoard();renderReserve();renderInspector();renderMarket();
}
function outcome(){
  if(run.phase==='won'||run.phase==='lost'){
    const won=run.phase==='won';
    showDialog(won?'苔門地窟已通關':'挑戰結束','<p>'+ (won?'石衛倒下，第一道封印重新亮起。':'你的技能盤止步於'+encounters[run.level].name+'。')+'</p><div class="result-num">'+(won?'4 / 4':run.level+' / 4')+'　<span style="font-size:16px">通過遭遇</span></div><p>剩餘金幣 '+run.gold+'</p><button id="again" class="primary">重新挑戰</button>','result');
    $('again').onclick=newRun;
  }
}
function newRun(){run=Rift.fresh();battle=null;paused=false;speed=1;sel=null;accum=0;dismiss();setBook(true);commit('已開始新挑戰。選購技能，準備迎戰晶甲蟲。');}
function action(){
  if(modal)return;
  if(battle){
    if(battle.done){
      const won=battle.won;
      Rift.total(run,won,battle.hp);battle=null;paused=false;sel=null;
      setBook(true);
      commit(run.phase==='expand'?'通關！點選技能盤上兩個亮色格，擴充容量。':won?'下一場整備已開放。':'挑戰結束。');outcome();
    }else{paused=!paused;accum=0;render();}
    return;
  }
  if(!inShop()){outcome();return;}
  save();setBook(false);run.phase='battle';battle=new Battle(run);paused=false;accum=0;sel=null;
  render();if(compactLayout.matches)$('stage').scrollTop=0;info('戰鬥進行中。技能會按各自的冷卻自動發動。');
}
$('action').onclick=action;$('forge').onclick=()=>openForge();$('intel').onclick=openIntel;
$('close').onclick=dismiss;$('overlay').onclick=e=>{if(e.target===$('overlay'))dismiss();};
$('refresh').onclick=()=>{if(Rift.roll(run)){sel=null;commit('已刷新商店，花費 1 金。');}};
$('speed').onclick=()=>{speed=speed===1?2:speed===2?4:1;render();};
$('logButton').onclick=()=>{if(battle)showDialog('完整戰鬥紀錄','<div class="event-list">'+battle.log.map(row=>'<div><time>'+(row.t/10).toFixed(1)+' s</time>'+row.text+'</div>').join('')+'</div>');};
function restartPrompt(){showDialog('重新開始挑戰','<p>將從 8 金、6 格與普通輕斬重新出發。</p><button id="confirmRestart" class="primary">重新開始</button>');$('confirmRestart').onclick=newRun;};
$('board').onmouseleave=clearGhost;
$('bookToggle').onclick=()=>setBook(!bookOpen);
$('stow').onclick=()=>setBook(false);
$('touchRotate').onclick=rotate;
$('touchInspect').onclick=()=>{inspectOpen=!inspectOpen;renderInspector();};
$('touchClear').onclick=()=>{sel=null;inspectOpen=false;render();};
function shopInView(){
  const stock=$('stock').getBoundingClientRect(),footer=document.querySelector('.battle-controls').getBoundingClientRect();
  return stock.top>=0&&stock.bottom<=footer.top+2;
}
function syncShopJump(){
  const jump=$('shopJump');
  jump.hidden=!compactLayout.matches||!inShop();
  if(!jump.hidden)jump.textContent=shopInView()?'符印冊 ↑':'符印攤 ↓';
}
$('stage').addEventListener('scroll',syncShopJump,{passive:true});
$('shopJump').onclick=()=>{
  if(shopInView()){
    setBook(true);$('workbench').scrollIntoView({block:'start'});
  }else $('stage').scrollTop=$('stage').scrollHeight;
  syncShopJump();
};

$('hero').onclick=()=>setBook(!bookOpen);
$('menu').onclick=()=>{
  showDialog('遊戲選單','<div class="menu-options"><button id="help">操作說明</button><button id="restart">重新開始挑戰</button></div>');
  $('help').onclick=openHelp;$('restart').onclick=restartPrompt;
};
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){if(gesture){finishGesture(true);return;}if(modal)dismiss();else{sel=null;render();}return;}
  if(modal||e.repeat)return;
  if(e.key.toLowerCase()==='r')rotate();
  if(!dragging&&e.key.toLowerCase()==='b')setBook(!bookOpen);
  if(e.code==='Space'&&!dragging&&e.target.tagName!=='BUTTON'){e.preventDefault();action();}
});
function placeScenery(){
  if(!compactLayout.matches)return;
  const arena=$('arena'),w=arena.clientWidth,h=arena.clientHeight;
  if(!w||!h)return;
  const scale=Math.min(w/690,Math.max(w/950,h/480));
  const tall=h>640*scale;
  const feet=tall?h*.73:h-54;
  const left=w/2-595*scale,top=feet-508*scale;
  arena.classList.toggle('tall-arena',tall);
  arena.style.setProperty('--feet-bottom',h-feet+'px');
  arena.style.setProperty('--scene-width',1440*scale+'px');
  arena.style.setProperty('--scene-height',810*scale+'px');
  arena.style.setProperty('--scene-left',left+'px');
  arena.style.setProperty('--scene-top',top+'px');
  arena.style.setProperty('--hero-x',left+394*scale+'px');
  arena.style.setProperty('--enemy-x',left+727*scale+'px');
  arena.style.setProperty('--marker-y',Math.max(56,top+[353,356,305,285][run.level]*scale-15)+'px');
  arena.style.setProperty('--hero-size',Math.max(64,160*scale)+'px');
}
function resize(){
  const compact=compactLayout.matches;
  if(gesture)finishGesture(true);
  $('stage').classList.toggle('compact',compact);
  const scale=Math.min(innerWidth/1440,innerHeight/810);
  $('app').style.transform=compact?'none':'translate(-50%,-50%) scale('+scale+')';
  placeScenery();setBook(bookOpen);renderInspector();syncShopJump();
}
function scrollWhileDragging(){
  if(!dragging||!compactLayout.matches)return;
  const stage=$('stage'),y=gesture.lastY;
  const before=stage.scrollTop;
  if(y<55)stage.scrollTop-=Math.ceil((55-y)/4);
  if(y>stage.clientHeight-100)stage.scrollTop+=Math.ceil((y-stage.clientHeight+100)/5);
  if(before!==stage.scrollTop)trackPointer(gesture.lastX,y);
}
addEventListener('resize',resize);compactLayout.addEventListener('change',resize);
new ResizeObserver(placeScenery).observe($('arena'));
resize();setBook(true);
render();if(run.phase==='expand')info('點選符印冊的亮色格，擴充容量。');outcome();
let prev=performance.now(),lastDraw=0;
function frame(now){
  scrollWhileDragging();
  const delta=Math.min(200,now-prev);prev=now;
  if(battle&&!battle.done&&!paused&&!modal){
    accum+=delta*speed;
    let updated=false;
    while(accum>=100&&!battle.done){accum-=100;battle.step();updated=true;}
    if(updated&&!battle.done)syncClocks();
    if(updated&&battle.done){render();info(battle.won?'戰鬥勝利。領取戰果後進入下一站。':'生命耗盡，查看戰果後可重新挑戰。');}
  }
  if(now-lastDraw>32){
    const time=battle?battle.tick/10:now/1000;
    Art.draw($('world'),time,run.level,battle);lastDraw=now;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
})();
