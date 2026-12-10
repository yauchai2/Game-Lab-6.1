'use strict';
(()=>{
const $=id=>document.getElementById(id);
const {defs,ranks,geometry,encounters}=Rift;
const params=new URLSearchParams(location.search);
const debugMode=params.get('debug')==='1';
const totalRounds=Rift.regions.length*4;
const requestedRound=Number(params.get('round'));
const debugRound=Number.isInteger(requestedRound)&&requestedRound>=1&&requestedRound<=totalRounds?requestedRound:1;
const trialEntry=debugMode?null:params.get('trial');
const sidePathDemo=trialEntry==='side-path';
const openingDemo=trialEntry==='opening';
const gateDemo=trialEntry==='gate';
const savePrefix='rift-seal.chapter-one.v1';
const saveSuffixes={'':'主線冒險','.opening':'首兩戰試玩','.gate':'第三、四戰試玩','.side-path':'修鐘側道試玩'};
const saveSuffix=sidePathDemo?'.side-path':openingDemo?'.opening':gateDemo?'.gate':'';
const saveKey=savePrefix+saveSuffix;
const saveName=saveSuffixes[saveSuffix];
function freshRun(){
  if(debugMode)return Rift.debugStart(debugRound);
  if(gateDemo)return Rift.gateStart();
  if(!sidePathDemo)return Rift.guidedStart();
  const s=Rift.fresh(1,2);
  Object.assign(s.items[0],{x:0,y:1});
  for(const [id,x,y] of [['fire',0,0],['shield',1,1],['fork',2,0]]){
    s.items.push({uid:s.nextId++,id,x,y,rank:0,rot:0,resale:1,locked:false});
  }
  return s;
}
function load(){
  if(debugMode)return null;
  try{
    const s=JSON.parse(localStorage.getItem(saveKey));
    if(s&&['shop','expand','won','lost'].includes(s.phase)&&Rift.region(s)&&encounters[s.level]&&Array.isArray(s.items)&&s.items.every(i=>defs[i.id])){
      if(s.phase==='expand')s.phase='shop';
      delete s.expansion;
      return s;
    }
  }catch{}
  return null;
}
const checkpoint=load();
let hasRun=!!checkpoint&&checkpoint.started!==false, onHome=true;
let run=checkpoint||freshRun(), battle=null, sel=null, paused=false, practice=false, speed=1, dragging=false, grab=[0,0], modal='', accum=0;
const journal=Journal.restore(run);
run.journal=journal;Journal.applyBoard(run,journal);
Rift.rememberBossShop(run);
let suspended=null;
const watchTrial=new WatchTrial();
const rangerTrial=new RangerTrial();
let bookOpen=true, gesture=null, suppressClick=false, statusTimer, inspectOpen=false;
const compactLayout=matchMedia('(max-width: 700px), (max-width: 1100px) and (any-pointer: coarse), (max-width: 1100px) and (orientation: portrait)');
const inShop=()=>run.phase==='shop';
const openingView=new OpeningView(pos=>{
  const [name,,hp,first,cd,hit]=Rift.encounter(run).units.find(u=>u[1]===pos);
  showDialog(name,'<p>生命 '+(battle?.enemies.find(e=>e.pos===pos)?.hp??hp)+' / '+hp+'。首次撞擊在 '+Opening.seconds(first)+'，之後每 '+Opening.seconds(cd)+'造成 '+hit+' 傷害。</p>');
});
const clockPassPrize={cell:'永久解鎖 D1',stars:'星砂 +1'};
const threads=new FusionLines($('thread'));
const tray=new ReserveTray($('reserve'),item=>{
  const b=button('',event=>tapItem(event,item));
  b.className='reserve-piece';b.dataset.pick='item:'+item.uid;
  b.title=defs[item.id].name+' · '+ranks[item.rank];b.setAttribute('aria-label',b.title);
  b.innerHTML=mini(item.id,item.rot);
  const squares=b.querySelectorAll('.tile-shape>span');
  geometry(item.id,item.rot).cells.forEach(([x,y],index)=>{
    squares[index].dataset.dx=x;squares[index].dataset.dy=y;
  });
  squares[0].dataset.mark=defs[item.id].mark;
  return b;
});
function setBook(open){
  const reopening=open&&!bookOpen;
  bookOpen=open;
  $('workbench').classList.toggle('stowed',!open);
  $('workbench').inert=!open;
  $('bookToggle').setAttribute('aria-expanded',String(open));
  $('bookToggle').hidden=open||!!battle?.done;
  $('bookToggle').setAttribute('aria-label',open?'收起符印冊':'打開符印冊');
  if(!open){$('schedule').open=false;sel=null;inspectOpen=false;threads.clear();renderInspector();}
  if(reopening&&!dragging)refreshThreads();
}
function persist(snapshot){
  if(debugMode)return;
  try{localStorage.setItem(saveKey,JSON.stringify(snapshot));}catch{}
}
function save(){
  if(suspended||run.phase==='battle')return;
  run.started=hasRun;persist(run);
}
function saveJournal(){
  if(run.phase==='battle'){
    const saved=load();if(saved){saved.journal=journal;persist(saved);}
  }else save();
}
function toggleTracking(id){
  if(suspended)return;
  run.tracked=run.tracked===id?null:id;
  if(run.phase==='battle'){
    // Preserve the pre-battle checkpoint when the folio is opened mid-fight.
    const saved=load();
    if(saved)try{saved.tracked=run.tracked;localStorage.setItem(saveKey,JSON.stringify(saved));}catch{}
  }else save();
  render();
}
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
  pick(kind,n);inspectOpen=!Rift.opening(run);$('schedule').open=false;setBook(true);render();
}
function mini(id,rot=0){
  const {w,cells,ports}=geometry(id,rot);
  const squares=cells.map(([x,y])=>{
    const sockets=ports.filter(([px,py])=>px===x&&py===y)
      .map(([, ,dir])=>'<i class="socket p'+dir+'"></i>').join('');
    return '<span style="grid-column:'+(x+1)+';grid-row:'+(y+1)+'">'+sockets+'</span>';
  });
  return '<span aria-hidden="true" class="tile-shape '+(defs[id].gem?'gem-shape':'')+'" style="--cols:'+w+';--rune:'+defs[id].color+'">'+squares.join('')+'</span>';
}
function button(label,fn,disabled=false){const b=document.createElement('button');b.textContent=label;b.disabled=disabled;b.onclick=fn;return b;}
let dialogOrigin=null;
function showDialog(title,html,type='info'){
  if(!modal)dialogOrigin=document.activeElement;
  modal=type;$('home').inert=onHome;$('overlay').dataset.page=type;$('dialogTitle').textContent=title;$('dialogBody').innerHTML=html;$('overlay').hidden=false;
  threads.clear();$('schedule').open=false;
  $('overlay').querySelector('.dialog').scrollTop=0;$('close').focus({preventScroll:true});
}
function dismiss(){
  clearStudyFootprint();
  const origin=dialogOrigin;dialogOrigin=null;modal='';$('home').inert=false;$('overlay').hidden=true;accum=0;refreshThreads();
  if(origin?.isConnected&&origin!==document.body&&origin.getClientRects().length)origin.focus({preventScroll:true});
  else if(onHome)$('campNav').querySelector('[aria-current=page]')?.focus({preventScroll:true});
}
function openHelp(){
  const openingRule=Rift.opening(run)?'<p>首戰把分岔放到火矢的接口，觀察戰場上的射線。第二戰可沿用或拆下，第三戰前開放商店。</p>':'';
  const controls='按住拼塊可順時針旋轉 90°，再點空格或直接拖曳放置。'+(compactLayout.matches?'':'也可按 R 旋轉。');
  const fusion='金線連起可以合成的符印。依次點選兩件材料或拖疊即可預覽，也可讓兩件材料共邊後按「查看合成」。';
  showDialog('操作說明','<ol class="how"><li>將攤上的符印拖入冊中購買。點價格可自動收納，也可先點符印再點空格。</li><li>'+controls+'右側最多暫存十枚符印。把符印放開，它會落下堆疊；再拖回技能盤即可參戰。</li><li>將寶石邊緣的短線對準相容技能的接口。兩端相接時接口會亮起，點符印冊頂部的「時序」可查看已接通的寶石。</li><li>'+fusion+'兩件同名同階技能可升階。高級火矢配高級地裂可合成熔岩裂口，完整配方收錄在「合成表」。</li><li>按「試演」可用目前的技能盤試打同一場敵人，結束後回到戰前整備。開戰後技能依各自的 CD 自動施放。暫停後按「前進 1 秒」，可逐步核對倒數和戰鬥紀錄。在營地的「成長」頁可花星砂永久解鎖背包格。每四戰擊敗一名首領，可攜帶技能盤與金幣前往下一區，直至第十二戰。</li></ol><p>整備進度會儲存在此瀏覽器。戰鬥中重新開啟會回到戰前整備。</p>');
  if(openingRule)$('dialogBody').insertAdjacentHTML('afterbegin',openingRule);
  if(onHome&&!hasRun&&!trialEntry&&run.guided){
    $('dialogBody').append(button('自行整備 · 從經典商店開始',()=>{
      run=Rift.fresh();run.journal=journal;dismiss();enterGame();
    }));
  }
}
function catalog(filter='全部',id=null){
  const filters=['全部','技能','寶石','合成'];
  const entries=Object.entries(defs).filter(([,d])=>filter==='全部'||(filter==='寶石'?d.gem:filter==='合成'?d.min===4:!d.gem));
  const tabs=filters.map(f=>'<button data-filter="'+f+'" aria-pressed="'+(f===filter)+'">'+f+'</button>').join('');
  const grid=entries.map(([k,d])=>'<button class="specimen" data-entry="'+k+'" aria-pressed="'+(k===id)+'">'+mini(k)+'<span>'+d.name+'</span></button>').join('');
  let detail='';
  if(id){
    const d=defs[id];
    const metrics=d.gem?'接口 · '+d.tag:'首次 '+d.first/10+' 秒　／　'+(d.cd?'CD '+d.cd/10+' 秒':'每戰一次')+'　／　效果值 '+d.values[d.min];
    const sources=Rift.recipes.filter(([a,b,out])=>[a,b,out].includes(id));
    const recipeRows=sources.map(([a,b,out])=>{
      const material=k=>'<button data-lookup="'+k+'">'+defs[k].name+'<small>'+ (run.items.some(i=>i.id===k&&i.rank>=1&&!i.locked)?'已有材料':'需高級以上')+'</small></button>';
      return '<div class="formula">'+material(a)+'<i>＋</i>'+material(b)+'<i>→</i><button data-lookup="'+out+'">'+defs[out].name+'</button></div>';
    }).join('');
    const track=d.min===4?'<button id="trackRecipe" aria-pressed="'+(run.tracked===id)+'">'+(run.tracked===id?'取消追蹤':'追蹤配方')+'</button>':'';
    const partners=Object.entries(defs).filter(([,other])=>d.gem!==other.gem&&d.tag&&d.tag===other.tag);
    detail='<div class="folio-detail"><header>'+mini(id)+'<div><small>'+ranks[d.min]+' · '+(d.gem?'輔助寶石':'技能')+'</small><h3>'+d.name+'</h3></div></header><b>'+metrics+'</b><p>'+d.desc+'</p>'+
      (partners.length?'<div class="partner-list">可接通 '+partners.map(([k,x])=>'<button data-lookup="'+k+'">'+x.name+'</button>').join('')+'</div>':'')+
      (!d.gem&&d.min<3?'<p>兩枚同階'+d.name+'可合成下一階，最高為史詩。</p>':'')+recipeRows+track+(!d.gem?' <button id="atlasRecipes">查合成表</button>':'')+'</div>';
  }
  showDialog('符印圖鑑',detail+'<div class="catalog-grid">'+grid+'</div><div class="folio-tabs">'+tabs+'</div>','catalog');
  const body=$('dialogBody');
  if($('atlasRecipes'))$('atlasRecipes').onclick=()=>recipeBook(id);
  if($('trackRecipe'))$('trackRecipe').onclick=()=>{
    toggleTracking(id);catalog(filter,id);
  };
  body.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>catalog(b.dataset.filter));
  body.querySelectorAll('[data-entry]').forEach(b=>b.onclick=()=>catalog(filter,b.dataset.entry));
  body.querySelectorAll('[data-lookup]').forEach(b=>b.onclick=()=>catalog('全部',b.dataset.lookup));
}
function enemyBoard(){
  const root=$('enemyDeck');
  root.hidden=!battle;
  if(root.hidden)return;
  const grid=$('enemyLanes');
  const rows=battle.enemies.some(e=>e.wind)?2:1;
  grid.dataset.rows=rows;
  grid.innerHTML=Array.from({length:3*rows},(_,n)=>'<i class="intent-cell" aria-hidden="true" style="grid-area:'+(1+Math.floor(n/3))+' / '+(1+n%3)+'"></i>').join('');
  for(const enemy of battle.enemies){
    const attacks=[];
    if(enemy.first!=null)attacks.push('basic');
    if(enemy.wind)attacks.push('heavy');
    for(const kind of attacks){
      const tile=button('',openIntel);
      tile.className='intent';tile.dataset.intent=enemy.pos;tile.dataset.kind=kind;
      tile.style.gridArea=(kind==='heavy'?1:rows)+' / '+(enemy.pos+1);
      tile.innerHTML='<b>'+(kind==='heavy'?'重擊':'攻擊')+'</b><span></span><i><em></em></i>';
      grid.append(tile);
    }
  }
  updateIntents();
}
function updateIntents(){
  if(!battle)return;
  const alive=battle.enemies.filter(e=>e.hp>0).length;
  $('foeCount').textContent=alive+' / '+battle.enemies.length;
  for(const node of $('enemyLanes').querySelectorAll('[data-intent]')){
    const e=battle.enemies.find(unit=>unit.pos===Number(node.dataset.intent));
    const heavy=node.dataset.kind==='heavy',charging=heavy&&e.charge!==null;
    const ticks=charging?e.charge-battle.tick:heavy?e.cool/(10-e.ice):e.remaining/(10-e.ice);
    const duration=charging?e.wind:heavy?e.period:e.cd;
    const move=charging&&e.redirect?'倒戈':charging?'蓄力':heavy?'重擊':'普攻';
    const hit=heavy?e.heavy:e.hit;
    node.title=e.name+' · '+move+' '+hit+' 傷害 · 生命 '+e.hp+' / '+e.max;
    node.classList.toggle('charging',charging&&e.hp>0);node.classList.toggle('defeated',e.hp===0);
    node.querySelector('b').textContent=move+' '+hit;
    const time=e.hp<=0?'擊破':(Math.max(0,ticks)/10).toFixed(1)+'s';
    node.querySelector('span').textContent=time;
    node.setAttribute('aria-label',node.title+' · '+time);
    node.querySelector('em').style.width=(e.hp<=0?0:100*Math.max(0,Math.min(1,1-ticks/duration)))+'%';
  }
}
let reportMetric='damage';
function report(){
  const complete=!!battle?.done, panel=$('report');
  const opening=complete&&panel.hidden;
  panel.hidden=!complete;
  for(const [id,slot] of [['action','actionSlot'],['logButton','logSlot']]){
    const dest=complete?$('reportFoot'):$(slot);
    if($(id).parentElement!==dest)dest.append($(id));
  }
  for(const section of document.querySelectorAll('.topbar,#arena,#enemyDeck,#lower,#openingLesson,#bookToggle,#inspector,.battle-controls'))section.inert=complete;
  $('workbench').inert=complete||!bookOpen;
  if(!complete)return;
  if(opening){
    $('reportPawn').dataset.foe=$('arena').dataset.foe;
    $('reportPawn').replaceChildren($(battle.won?'hero':'intel').querySelector('.pawn').cloneNode(true));
    FieldArt.refresh($('reportPawn'));
    $('action').focus({preventScroll:true});
  }
  const route=Rift.currentRoute(run);
  $('reportRoute').innerHTML=Rift.region(run).foes.map((foe,n)=>'<span class="'+(n===run.level?'current':n<run.level?'past':'')+'" title="'+(n===run.level&&route?route.name:foe.name)+'">'+(n<run.level?'✓':n===3?'◆':n+1)+'</span>').join('');

  $('reportRound').textContent=Rift.region(run).name+'　／　第 '+roundNumber()+' 戰';
  if(route)$('reportRound').textContent='第 '+roundNumber()+' 戰 · '+route.name;
  if(run.challenge)$('reportRound').textContent=run.challenge.name+' · 第 '+run.challenge.floor+' 層';
  if(run.watchTrial)$('reportRound').textContent='第 '+roundNumber()+' 戰 · 候勢'+(battle.skills.find(s=>s.id==='bash').gems.includes('watch')?'已接上':'已拆下')+' · 餘 '+battle.hp+' 生命';
  $('reportRoute').hidden=!!suspended;
  $('reportTitle').textContent=run.watchTrial||run.rangerTrial||practice?'試演完成':battle.won?'封印奪回':'挑戰失利';
  $('openingReport').hidden=!Rift.opening(run)&&!Rift.gateRound(run);
  $('endBossRun').hidden=!canRetryBoss();
  if(Rift.gateRound(run)){
    $('keyEvent').textContent=ForgeStudy.keyEvent(battle);
    $('openingLife').textContent='戰前 '+run.hp+' → 戰後 '+battle.hp+(practice?'　·　試演不結算':canRetryBoss()?'　·　可回到首領商店重新購物。':'');
    $('compareFork').hidden=true;$('comparison').textContent='';
  }
  if(Rift.opening(run)){
    const layout=Opening.layout(run);
    $('keyEvent').textContent=Opening.keyEvent(run,battle);
    const healed=Math.min(run.maxHP||30,battle.hp+6);
    $('openingLife').textContent='戰前 '+run.hp+' → 戰後 '+battle.hp+(practice?'　·　試演不結算':battle.won?' → 領獎後 '+healed+'　·　金幣 +5':'');
    $('compareFork').hidden=!layout.socket&&!layout.linked;
    $('compareFork').textContent=layout.linked?'比較拆下分岔':'比較接上分岔';
    if(opening)$('comparison').textContent='';
  }
  $('rangerSummary').hidden=!run.rangerTrial;
  if(run.rangerTrial){
    const leaveStep=battle.skills.find(skill=>skill.id==='dodge').leaveStep;
    $('reportRound').textContent='遊俠 · '+Rift.encounter(run).name;
    $('rangerSummary').textContent=(leaveStep?'留步':'側閃')+' · 扣 '+battle.defense.lost+' 生命 · 餘 '+battle.hp+' 生命';
  }
  const reward=route?.id==='side'&&battle.won&&Journal.clockPassReward(journal);
  $('routeReward').hidden=!reward;
  if(reward)$('routeReward').textContent=practice?'正式戰首通獎勵 · '+clockPassPrize[reward]:'首通獎勵 · '+clockPassPrize[reward];
  $('reportTime').textContent=(battle.tick/10).toFixed(1)+' 秒';
  $('absorbedTotal').textContent=battle.defense.absorbed;
  $('lostTotal').textContent=battle.defense.lost;
  $('healTotal').textContent=battle.defense.healed;
  $('reportTabs').replaceChildren();
  for(const [key,label] of [['damage','傷害'],['guard','獲得護盾'],['casts','發動次數']]){
    const tab=button(label,()=>{reportMetric=key;report();});
    tab.setAttribute('aria-pressed',String(reportMetric===key));$('reportTabs').append(tab);
  }
  const rows=[...battle.stats.values()].filter(row=>row[reportMetric]>0).sort((a,b)=>b[reportMetric]-a[reportMetric]);
  const total=rows.reduce((sum,row)=>sum+row[reportMetric],0);
  $('reportRows').innerHTML=rows.map(r=>{
    const value=r[reportMetric],percent=Math.round(100*value/total);
    return '<div class="tally">'+(r.id?mini(r.id):'<i>✧</i>')+'<div><b>'+r.name+'</b> <small>'+(r.id?ranks[r.rank]:'')+'</small><div class="tally-bar"><i style="width:'+percent+'%"></i></div></div><strong>'+value+'<small>'+percent+'%</small></strong></div>';
  }).join('')||'<p>本場沒有此項紀錄。</p>';
}
function wardAction(){
  const pet=Rift.pets[run.pet||'moss'];
  if(battle&&!battle.done&&!paused&&!modal){
    if(battle.lightWard()){syncClocks();flushEffects();}
    else info(battle.energy?'護盾已滿。':'本區靈火已用盡。');
  }else showDialog(pet.name+' · 護身','<p>戰鬥中每次消耗 1 點靈火，立即獲得 '+pet.guard+' 護盾。每區共用 5 點靈火，進入下一區時補滿。</p>');
}
function offerFusion(c){
  if(Rift.gateRound(run))return showStudy(c);
  const o=run.shop[c.slot],d=defs[c.id];
  showDialog('購買並合成','<div class="folio-detail"><header>'+mini(c.id)+'<div><small>'+ranks[c.rank]+'</small><h3>'+d.name+'</h3></div></header><p>'+defs[c.a.id].name+' ＋ '+defs[o.id].name+'　→　'+d.name+'</p><p>'+d.desc+'</p><button id="fusePurchase" class="primary">支付 '+o.price+' 金合成</button></div>','forge');
  $('fusePurchase').disabled=run.gold<o.price;
  $('fusePurchase').onclick=()=>{
    const out=Rift.buyMerged(run,c.slot,c.a.uid);
    if(!out){dismiss();info('請先騰出成品格位。');return;}
    dismiss();pick('item',out.uid);setBook(true);commit('已購入材料並合成'+d.name+'。');
  };
}
function showStudy(pair){
  if(!inShop()||!pair)return;
  const shop=pair.slot!=null,result=ForgeStudy.compare(run,pair),name=defs[pair.id].name;
  const cost=shop?'支付 '+result.price+' 金，':'';
  showDialog(pair.id==='fire'&&pair.rank===1?'雙火矢或高級火矢':'合成試配 · '+name,
    ForgeStudy.markup(run,result)+'<button id="studyFootprint">在技能盤查看落點</button><div class="study-actions"></div>','study');
  $('studyFootprint').disabled=!result.keep&&!result.merge;
  $('studyFootprint').onclick=()=>studyFootprint(pair,result);
  const actions=$('dialogBody').querySelector('.study-actions');
  const keep=button(cost+'保留兩枚',()=>{
    if(modal!=='study')return;
    dismiss();sel=null;inspectOpen=false;
    if(shop)purchase(pair.slot);else render();
  },!result.keep||run.gold<result.price);
  keep.id='keepPieces';
  const merge=button(cost+'合成'+ranks[pair.rank]+name,()=>{
    if(modal!=='study')return;
    if(!shop){mergePair(pair.a.uid,pair.b.uid);return;}
    const out=Rift.buyMerged(run,pair.slot,pair.a.uid);
    if(!out){info('材料、金幣或空間不足。');return;}
    dismiss();pick('item',out.uid);setBook(true);commit('已合成'+ranks[out.rank]+name+'。');
  },!result.merge||run.gold<result.price);
  merge.id='confirmStudy';actions.append(keep,merge);
}
function clearStudyFootprint(){
  for(const cell of $('board').querySelectorAll('[data-study]'))delete cell.dataset.study;
}
function studyFootprint(pair,result){
  if(onHome)enterGame();
  setBook(true);
  showDialog('預覽落點','<div class="placement-tabs"></div><p id="placementSummary" aria-live="polite"></p><button id="backToStudy">返回比較</button>','placement');
  const tabs=$('dialogBody').querySelector('.placement-tabs');
  function paint(mode){
    const view=result[mode];
    clearStudyFootprint();
    for(const cell of $('board').querySelectorAll('[data-cell]')){
      const [x,y]=cell.dataset.cell.split(',').map(Number);
      if(view.pieces.some(i=>Rift.occupies(i,x,y)))cell.dataset.study='落點';
      else if([pair.a,pair.b].some(i=>Rift.occupies(i,x,y)))cell.dataset.study='騰空';
    }
    for(const tab of tabs.children)tab.setAttribute('aria-pressed',String(tab.dataset.mode===mode));
    $('placementSummary').textContent='佔 '+view.cells+' 格 · 施放 '+view.casts+' 次'+(view.pieces.some(i=>i.x==null)?' · 有符印在備用欄':'');
  }
  for(const [mode,label] of [['keep','保留兩枚'],['merge','合成一枚']]){
    const tab=button(label,()=>paint(mode),!result[mode]);tab.dataset.mode=mode;tabs.append(tab);
  }
  paint(result.merge?'merge':'keep');
  $('backToStudy').onclick=()=>{clearStudyFootprint();showStudy(pair);};
}
function openIntel(){
  const enc=Rift.encounter(run);
  const rows=enc.units.map(([name,pos,hp,first,cd,hit,start,wind,period,heavy])=>{
    const basic=first==null?'':'首次 '+(first/10)+' 秒　／　攻擊 '+hit+'　／　CD '+(cd/10)+' 秒';
    const charge=start==null?'':'<small>'+(start/10)+' 秒開始蓄力，'+((start+wind)/10)+' 秒造成 '+heavy+' 傷害</small>';
    return '<div class="enemy-row"><div><b>'+name+'</b><small>'+['左位','中位','右位'][pos]+'　生命 '+hp+'</small></div><div>'+basic+charge+'</div></div>';
  }).join('');
  showDialog('敵情 · '+enc.name,rows);
}
function mergePair(a,b){
  const out=Rift.merge(run,a,b);
  if(!out){info('成品空間不足，請先騰出格位或備用欄。');return;}
  dismiss();setBook(true);pick('item',out.uid);commit('已合成'+ranks[out.rank]+defs[out.id].name+'，可重新配置接口。');
}
function materialPlace(i){
  return i.x==null?'備用 #'+i.uid:String.fromCharCode(65+i.x)+(i.y+1);
}
function recipeBook(skill='',pair=null,formula=null){
  if(pair&&inShop()&&Rift.gateRound(run))return showStudy(pair);
  if(pair?.slot!=null){offerFusion(pair);return;}
  const pairs=Rift.combinations(run);
  const entries=Rift.formulas.map(f=>{
    const matches=pairs.filter(c=>c.id===f.id&&c.rank===f.rank);
    const available=matches.filter(c=>Rift.fusionPosition(run,c));
    return {f,matches,available};
  });
  let tab='全部';
  const target=pair||formula;
  let selected=target?entries.find(({f})=>f.id===target.id&&f.rank===target.rank):null;
  const options=Object.entries(defs).filter(([,d])=>!d.gem).map(([id,d])=>'<option value="'+id+'">'+d.name+'</option>').join('');
  const tabs=['全部','傳說','升階','可合成'];
  showDialog(pair?'合成預覽':'合成表','<div class="forge-tools"><label for="forgeSkill">材料／成品</label><select id="forgeSkill"><option value="">所有技能</option>'+options+'</select></div><div class="forge-scroll"><section id="forgeDetail"></section><div id="forgeIndex" aria-label="配方列表"></div></div><div class="folio-tabs forge-tabs">'+tabs.map(t=>'<button data-forge-tab="'+t+'">'+t+'</button>').join('')+'</div>','book');
  const field=$('forgeSkill'),index=$('forgeIndex'),detail=$('forgeDetail');
  field.value=skill;
  function draw(){
    const filtered=entries.filter(({f,available})=>(!field.value||f.id===field.value||f.inputs.includes(field.value))&&
      (tab==='全部'||(tab==='傳說'?f.legend:tab==='升階'?!f.legend:available.length>0)));
    if(!filtered.includes(selected))selected=filtered.find(e=>e.available.length)||filtered[0];
    $('dialogBody').querySelectorAll('[data-forge-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.forgeTab===tab)));
    index.innerHTML=filtered.map(e=>'<button class="forge-entry" data-formula="'+e.f.id+'-'+e.f.rank+'" aria-pressed="'+(e===selected)+'">'+mini(e.f.id)+'<strong>'+defs[e.f.id].name+'</strong><small>'+ranks[e.f.rank]+(e.available.length?' · 可合成':'')+'</small></button>').join('');
    if(!selected){
      detail.innerHTML='<p class="forge-empty">'+(tab==='可合成'?'目前沒有可合成的配方。已鎖定的符印不會列入材料。':'此技能沒有這類配方。')+'</p>';return;
    }
    const {f,available,matches}=selected,d=defs[f.id],used=new Set();
    const ingredients=f.inputs.map(id=>{
      const candidates=run.items.filter(i=>!used.has(i.uid)&&Rift.accepts(f,id,i));
      const i=candidates.find(i=>!i.locked)||candidates[0];
      if(i)used.add(i.uid);
      const state=!i?'尚缺':i.locked?'已鎖定':'已備';
      return '<div class="forge-material" data-owned="'+(state==='已備')+'">'+mini(id)+'<div><b>'+defs[id].name+'</b><small>'+ranks[f.tier]+(f.legend?'以上':'')+' · '+state+'</small></div></div>';
    });
    const choices=pair?matches.filter(c=>c.a.uid===pair.a.uid&&c.b.uid===pair.b.uid):matches;
    let controls='';
    if(inShop()&&choices.length){
      controls=choices.map(c=>{
        const room=available.includes(c);
        const label=(pair||choices.length>1)?ranks[c.a.rank]+' '+materialPlace(c.a)+' ＋ '+ranks[c.b.rank]+' '+materialPlace(c.b)+'　':'';
        return '<button class="primary" data-merge="'+c.a.uid+','+c.b.uid+'" '+(room?'':'disabled')+'>'+label+(room?(Rift.gateRound(run)?'預覽合成':'確認合成'):'成品空間不足')+'</button>';
      }).join('');
    }
    if(f.legend&&!suspended)controls+='<button id="bookTrack" aria-pressed="'+(run.tracked===f.id)+'">'+(run.tracked===f.id?'取消追蹤':'追蹤材料')+'</button>';
    detail.innerHTML='<header>'+mini(f.id)+'<div><small>'+ranks[f.rank]+' · '+(f.legend?'異名合成':'同名升階')+'</small><h3>'+d.name+'</h3></div></header><div class="forge-materials">'+ingredients.join('<i aria-hidden="true">＋</i>')+'</div><p>'+d.desc+'</p><div class="forge-timing">首發 '+d.first/10+' 秒　·　'+(d.cd?'CD '+d.cd/10+' 秒':'每戰一次')+'　·　效果值 '+d.values[f.rank]+'</div><div class="forge-actions">'+controls+'</div>';
    detail.querySelectorAll('[data-merge]').forEach(b=>b.onclick=()=>{
      const [a,second]=b.dataset.merge.split(',').map(Number);
      if(Rift.gateRound(run))showStudy(choices.find(c=>c.a.uid===a&&c.b.uid===second));
      else mergePair(a,second);
    });
    if($('bookTrack'))$('bookTrack').onclick=()=>{
      toggleTracking(f.id);draw();$('bookTrack').focus({preventScroll:true});
    };
  }
  function browse(){
    pair=null;$('dialogTitle').textContent='合成表';draw();
    $('dialogBody').querySelector('.forge-scroll').scrollTop=0;
  }
  field.onchange=()=>{selected=null;browse();};
  index.onclick=e=>{
    const key=e.target.closest('[data-formula]')?.dataset.formula;
    if(!key)return;
    selected=entries.find(({f})=>f.id+'-'+f.rank===key);browse();detail.tabIndex=-1;detail.focus({preventScroll:true});
  };
  $('dialogBody').querySelectorAll('[data-forge-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.forgeTab;browse();});
  draw();
}
function commit(msg){save();render();if(onHome)camp.render();if(msg)info(msg);}
function purchase(n,at){
  const offer=run.shop[n];
  if(!offer)return;
  if(run.gold<offer.price){info('金幣不足。');return;}
  const i=Rift.buy(run,n,at,sel?.kind==='shop'&&sel.n===n?sel.rot:0);
  if(!i){info('無法放入這個位置。請檢查空格、備用欄及同名上限。');return;}
  pick('item',i.uid);commit('已購買'+defs[i.id].name+'，放入'+(i.x==null?'備用欄':'技能盤')+'。');return i;
}
function place(x,y){
  const i=selection();
  if(!inShop()||!i)return;
  const at={x,y,rot:sel.rot};
  if(sel.kind==='shop')return purchase(sel.n,at);
  if(x==null&&Rift.reserveCount(run,[i.uid])>=Rift.reserveLimit){info('備用欄已滿（'+Rift.reserveLimit+' 件）。');return;}
  if(x!=null&&!run.open.includes(Rift.key(x,y))){info('請到營地的「成長」頁解鎖格位。');return;}
  if(x!=null&&!Rift.fits(run,i,x,y,sel.rot)){info('放置失敗，請檢查重疊、邊界與同名技能上限。');return;}
  Object.assign(i,at);
  if(Rift.opening(run)){sel=null;inspectOpen=false;}
  commit(x==null?'已放入備用欄。':'已放置'+defs[i.id].name+'。');return i;
}
function rotate(){
  const i=selection();if(!inShop()||!i)return;
  const previous=geometry(i.id,sel.rot);
  sel.rot=(sel.rot+1)%4;
  if(dragging){
    grab=[previous.h-1-grab[1],grab[0]];
    drawCarry();refreshThreads();trackPointer(gesture.lastX,gesture.lastY);return;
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
  if(!legal){
    if(Rift.opening(run))openingView.show(run,null);
    return sel.kind==='shop'&&run.gold<i.price?'金幣不足':'位置不合';
  }
  const items=run.items.filter(j=>j.uid!==probe.uid).concat(probe);
  if(Rift.opening(run))openingView.show({...run,items},null,true);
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
  const i=selection(),tiles=$('carriedTiles');tiles.replaceChildren();
  const cell=$('board').firstElementChild,{columnGap,rowGap}=getComputedStyle($('board'));
  const w=cell.offsetWidth,h=cell.offsetHeight;
  const g=geometry(i.id,sel.rot);
  for(const [idx,[x,y]] of g.cells.entries()){
    const tile=document.createElement('i');
    tile.style.left=((x-grab[0])*(w+parseFloat(columnGap))-w/2)+'px';
    tile.style.top=((y-grab[1])*(h+parseFloat(rowGap))-h/2)+'px';
    tile.style.width=w+'px';tile.style.height=h+'px';
    if(idx===0)tile.textContent=defs[i.id].mark;
    for(const [px,py,dir] of g.ports){
      if(px===x&&py===y)tile.insertAdjacentHTML('beforeend','<b class="socket p'+dir+'"></b>');
    }
    tiles.append(tile);
  }
}
function affordablePairs(slot){
  const offer=run.shop[slot];
  if(!offer||run.gold<offer.price)return [];
  return Rift.shopPairs(run,slot).filter(pair=>Rift.fusionPosition(run,pair));
}
function refreshThreads(){
  if(onHome||!bookOpen||!inShop()||modal){threads.clear();return;}
  const selected=selection()?sel:null;
  const source=selected?selected.kind+':'+selected.n:null;
  const itemKey=item=>'item:'+item.uid;
  const links=[];
  if(selected?.kind==='shop'){
    for(const pair of affordablePairs(selected.n)){
      links.push({from:source,to:itemKey(pair.a),kind:'focused'});
    }
    const socketTargets=new Set(Array.from($('board').querySelectorAll('.socket-partner'),tile=>tile.dataset.pick));
    for(const to of socketTargets)links.push({from:source,to,kind:'socket-link'});
  }else{
    for(const pair of Rift.combinations(run)){
      const a=itemKey(pair.a),b=itemKey(pair.b);
      if(selected&&source!==a&&source!==b)continue;
      if(Rift.fusionPosition(run,pair)){
        links.push({from:source||a,to:source===b?a:b,kind:selected?'focused':'idle'});
      }
    }
    if(selected){
      for(const [slot] of run.shop.entries()){
        if(affordablePairs(slot).some(pair=>pair.a.uid===selected.n)){
          links.push({from:source,to:'shop:'+slot,kind:'focused'});
        }
      }
    }
  }
  threads.set(links,dragging?source:null);
}
function fuseSelection(uid,anchor){
  const picked=selection();
  if(!picked||!inShop())return null;
  const shop=sel.kind==='shop';
  const pairs=shop?Rift.shopPairs(run,sel.n):Rift.combinations(run);
  const partners=pairs.filter(c=>shop||c.a.uid===sel.n||c.b.uid===sel.n);
  const partner=c=>shop||c.b.uid===sel.n?c.a:c.b;
  const direct=partners.find(c=>partner(c).uid===uid);
  if(direct||!anchor)return direct;
  const footprint=geometry(picked.id,sel.rot).cells;
  return partners.find(c=>footprint.some(([x,y])=>Rift.occupies(partner(c),anchor[0]+x,anchor[1]+y)));
}
function mergeUnder(target,anchor){
  const other=target?.closest('[data-pick^="item:"]');
  return fuseSelection(other&&Number(other.dataset.pick.split(':')[1]),anchor);
}
function adjacentFusion(pairs){
  const near=pairs.filter(({a,b})=>Rift.adjacent(a,b));
  return near.find(({a,b})=>sel?.kind==='item'&&(a.uid===sel.n||b.uid===sel.n))||near[0];
}
function neighboringRecipe(){
  const item=sel?.kind==='item'?selection():null;
  if(!item||item.x==null)return null;
  for(const other of run.items){
    if(item===other||!Rift.adjacent(item,other))continue;
    const formula=Rift.formulas.find(f=>f.legend
      ?f.inputs.includes(item.id)&&f.inputs.includes(other.id)&&item.id!==other.id
      :item.id===other.id&&f.id===item.id&&f.tier===Math.min(2,item.rank,other.rank));
    if(!formula)continue;
    const message=item.locked||other.locked?'解鎖材料後才可合成':formula.legend?'兩件材料都須高級以上':'升階須兩件同名同階，最高史詩';
    return {formula,message};
  }
  return null;
}
function renderFusionPrompt(fusion){
  const blocked=!fusion&&inShop()?neighboringRecipe():null;
  $('fusionPrompt').hidden=!fusion&&!blocked;
  if(blocked){
    $('fusionPair').textContent=blocked.message;
    $('fusionGo').textContent='查看配方 ›';
    $('fusionGo').onclick=()=>recipeBook('',null,blocked.formula);
  }else if(fusion){
    const {a,b,id,rank}=fusion;
    $('fusionPair').textContent=defs[a.id].name+' ＋ '+defs[b.id].name+' → '+ranks[rank]+defs[id].name;
    $('fusionGo').textContent='查看合成 ›';
    $('fusionGo').onclick=()=>recipeBook('',fusion);
  }
}

function trackPointer(clientX,clientY){
  const compact=compactLayout.matches,bounds=$('app').getBoundingClientRect(),scale=bounds.width/1440;
  const x=compact?clientX:(clientX-bounds.left)/scale;
  const y=compact?clientY:(clientY-bounds.top)/scale;
  $('carry').style.transform='translate('+x+'px,'+y+'px)';
  if(compact)$('carry').style.setProperty('--hint-offset',(Math.min(Math.max(clientX,108),innerWidth-108)-clientX)+'px');
  threads.paint();
  const target=document.elementFromPoint(clientX,clientY);
  const cell=target?.closest('[data-cell]');
  let hint=compact?'拖到書內的格位':'R 旋轉 · Esc 放回';
  const anchor=cell?.dataset.cell.split(',').map((n,index)=>Number(n)-grab[index]);
  if(anchor)hint=ghost(...anchor);
  else{
    clearGhost();
    if(Rift.opening(run)&&sel.kind==='item'){
      const items=run.items.map(i=>i.uid===sel.n?{...i,x:null,y:null}:i);
      openingView.show({...run,items},null,true);
    }
    if(target?.closest('.reserve-row')){
      document.querySelector('.reserve-row').classList.add('drop-target');
      hint='放開暫存';
    }
  }
  if(target?.closest('#sellDrop'))hint=selection().locked?'符印已鎖定':'放開預覽出售';
  const fusion=mergeUnder(target,anchor);
  $('carry').dataset.hint=fusion?'放開預覽合成 · '+defs[fusion.id].name:hint;
  if(fusion){
    clearGhost();
    document.querySelectorAll('[data-pick="item:'+fusion.a.uid+'"],[data-pick="item:'+fusion.b.uid+'"]').forEach(el=>el.classList.add('merge-ready'));
  }
  return target;
}
function finishGesture(cancel=false){
  if(!gesture)return;
  clearTimeout(gesture.holdTimer);
  if(gesture.held)suppressClick=true;
  if(dragging){
    suppressClick=true;
    if(cancel){sel=gesture.previous;if(!gesture.wasOpen)setBook(false);}
  }
  tray.release();
  const id=gesture.pointerId;
  gesture=null;dragging=false;grab=[0,0];$('carry').hidden=true;$('app').classList.remove('carrying','carrying-owned');
  clearGhost();if($('app').hasPointerCapture(id))$('app').releasePointerCapture(id);
  if(cancel)render();
}
document.addEventListener('pointerdown',ev=>{
  if(gesture||!ev.isPrimary||ev.button!==0)return;
  suppressClick=false;
  const source=ev.target.closest('[data-pick]');
  if(onHome||modal||!inShop()||!source||ev.target.closest('.buy-price'))return;
  const [kind,num]=source.dataset.pick.split(':');
  if(source.classList.contains('reserve-piece'))tray.pickUp(Number(num));
  const anchor=ev.target.closest('[data-dx]')||source;
  gesture={kind,n:Number(num),pointerId:ev.pointerId,dx:Number(anchor.dataset.dx||0),dy:Number(anchor.dataset.dy||0),
    fromX:ev.clientX,fromY:ev.clientY,lastX:ev.clientX,lastY:ev.clientY,lastTime:ev.timeStamp,vx:0,vy:0,previous:sel?{...sel}:null,wasOpen:bookOpen,
    rotation:kind==='item'?run.items.find(i=>i.uid===Number(num)).rot:0,held:false};
  const pointer=gesture;
  gesture.holdTimer=setTimeout(()=>{
    if(gesture!==pointer||dragging||!inShop()||modal)return;
    if(sel?.kind!==kind||sel.n!==pointer.n)pick(kind,pointer.n);
    if(!selection())return;
    pointer.held=true;inspectOpen=false;
    $('app').setPointerCapture(pointer.pointerId);
    rotate();
  },450);
});
document.addEventListener('pointermove',ev=>{
  if(!gesture||ev.pointerId!==gesture.pointerId)return;
  const elapsed=Math.max(8,ev.timeStamp-gesture.lastTime);
  gesture.vx=(ev.clientX-gesture.lastX)*16.67/elapsed;gesture.vy=(ev.clientY-gesture.lastY)*16.67/elapsed;
  gesture.lastX=ev.clientX;gesture.lastY=ev.clientY;gesture.lastTime=ev.timeStamp;
  if(!dragging){
    if(Math.hypot(ev.clientX-gesture.fromX,ev.clientY-gesture.fromY)<(ev.pointerType==='touch'?8:5))return;
    clearTimeout(gesture.holdTimer);
    const {kind,n,dx,dy,rotation}=gesture;
    if(sel?.kind!==kind||sel.n!==n)pick(kind,n);
    if(!selection()){finishGesture(true);return;}
    grab=[dx,dy];
    const i=selection();
    // Keep the same grabbed cell when a rotation is pending.
    for(let r=rotation;r!==sel.rot;r=(r+1)%4)grab=[geometry(i.id,r).h-1-grab[1],grab[0]];
    dragging=true;inspectOpen=false;setBook(true);renderBoard();renderInspector();$('app').setPointerCapture(ev.pointerId);
    $('carry').hidden=false;$('app').classList.add('carrying');
    $('app').classList.toggle('carrying-owned',kind==='item');
    if(kind==='item')$('sellDrop').textContent=i.locked?'符印已鎖定':'交還符印攤　＋'+i.resale+' 金';
    drawCarry();refreshThreads();
  }
  ev.preventDefault();trackPointer(ev.clientX,ev.clientY);
});
document.addEventListener('pointerup',ev=>{
  if(!gesture||ev.pointerId!==gesture.pointerId)return;
  if(!dragging){finishGesture();return;}
  const target=trackPointer(ev.clientX,ev.clientY),cell=target?.closest('[data-cell]');
  const reserve=target?.closest('.reserve-row');
  const anchor=cell?.dataset.cell.split(',').map((n,index)=>Number(n)-grab[index]);
  const fusion=mergeUnder(target,anchor);
  if(fusion){finishGesture();render();recipeBook('',fusion);return;}
  if(target?.closest('#sellDrop')&&sel.kind==='item'){
    const item=selection();finishGesture();render();sellPrompt(item);return;
  }
  if(!cell&&!reserve){finishGesture(true);return;}
  const {vx,vy,lastTime}=gesture, moving=ev.timeStamp-lastTime<100;
  const offset=grab.slice();finishGesture();
  if(cell){const [x,y]=cell.dataset.cell.split(',').map(Number);if(!place(x-offset[0],y-offset[1]))render();}
  else{
    const item=place(null,null);
    if(item)tray.toss(item.uid,ev.clientX,ev.clientY,moving?vx:0,moving?vy:0);
    else render();
  }
});
document.addEventListener('click',ev=>{if(suppressClick&&ev.detail){ev.preventDefault();ev.stopPropagation();suppressClick=false;}},true);
document.addEventListener('contextmenu',ev=>{
  if(!onHome&&!modal&&inShop()&&ev.target.closest('[data-pick]'))ev.preventDefault();
});
document.addEventListener('pointercancel',ev=>{if(gesture?.pointerId===ev.pointerId)finishGesture(true);});
$('app').addEventListener('lostpointercapture',ev=>{if(ev.target===$('app')&&gesture?.pointerId===ev.pointerId)finishGesture(true);});
window.addEventListener('blur',()=>finishGesture(true));
function tapItem(event,i){
  if(inShop()){
    const fusion=mergeUnder(event.currentTarget);
    if(fusion){recipeBook('',fusion);return;}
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
  const six=Rift.opening(run)&&run.open.length===6;
  root.classList.toggle('six-cells',six);
  const socket=Rift.opening(run)&&inShop()?Opening.layout(run).socket:null;
  const selected=inShop()?selection():null;
  const pairs=inShop()?Rift.combinations(run):[];
  const near=adjacentFusion(pairs);
  if(!dragging)renderFusionPrompt(near);
  const showClockCell=inShop()&&(Rift.currentRoute(run)?.id==='side'||journal.clockPassCleared);
  for(let y=0;y<5;y++)for(let x=0;x<5;x++){
    if(six&&(x>=3||y>=2))continue;
    const k=Rift.key(x,y),open=run.open.includes(k),i=run.items.find(j=>Rift.occupies(j,x,y));
    const cell=document.createElement('button');cell.className='cell '+(open?'empty':'locked');cell.dataset.cell=k;
    if(!open&&!inShop())cell.tabIndex=-1;
    if(!open&&inShop())cell.title='到營地的成長頁解鎖';
    cell.setAttribute('aria-label',String.fromCharCode(65+x)+(y+1)+' '+(i?defs[i.id].name:open?'空格':'未開放'));
    if(!i&&socket?.x===x&&socket.y===y){
      cell.classList.add('opening-socket');cell.textContent=Opening.coord(x,y)+' ◇';
      cell.setAttribute('aria-label',cell.getAttribute('aria-label')+'，分岔接口');
    }
    const validPlacement=open&&selected&&(!i||(i===selected&&(i.x!==x||i.y!==y)))
      &&Rift.fits(run,selected,x,y,sel.rot)&&(sel.kind!=='shop'||run.gold>=selected.price);
    if(i){
      const d=defs[i.id],g=geometry(i.id,i.rot),offset=[x-i.x,y-i.y];
      const first=g.cells.slice().sort((a,b)=>a[1]-b[1]||a[0]-b[0])[0];
      const leading=first[0]===offset[0]&&first[1]===offset[1];
      cell.className='cell item'+(leading?'':' continue')+(linked.has(i.uid)?' linked':'')+(sel?.kind==='item'&&sel.n===i.uid?' sel':'');
      cell.style.setProperty('--rune',d.color);cell.title=d.name+' · '+ranks[i.rank];
      cell.classList.toggle('gem',d.gem);
      if(leading)cell.innerHTML='<span class="coord">'+String.fromCharCode(65+x)+(y+1)+'</span><b class="piece-name">'+d.name+'</b>'+(i.locked?'<small>▣</small>':'');
      for(const [a,b,dir] of g.ports)if(a===offset[0]&&b===offset[1])cell.insertAdjacentHTML('beforeend','<i class="socket p'+dir+'"></i>');
      const live=battle?.skills.find(s=>s.uid===i.uid);
      if(live?.id==='dodge'&&run.rangerTrial){
        cell.dataset.stepArrow=['↑','→','↓','←'][i.rot];
        cell.title=(live.leaveStep?'留步 · 兩次各減 2':'側閃 · 一次減 3');
      }
      if(leading&&live)cell.dataset.live=i.uid;
      if(leading&&live&&live.next!==Infinity){
        cell.insertAdjacentHTML('beforeend','<span class="cd-line"><i></i></span>');
      }
      if(leading&&live){
        cell.insertAdjacentHTML('beforeend','<span class="cd"></span>');
        paintSkillClock(cell,live);
      }
      if(near&&(near.a.uid===i.uid||near.b.uid===i.uid))cell.classList.add('adjacent-fusion');
      const offer=sel?.kind==='shop'?run.shop[sel.n]:null;
      if(offer&&defs[offer.id].gem!==d.gem&&d.tag&&d.tag===defs[offer.id].tag)cell.classList.add('socket-partner');
      for(const [side,dx,dy] of [['east',1,0],['south',0,1]]){
        if(g.cells.some(([a,b])=>a===offset[0]+dx&&b===offset[1]+dy))cell.classList.add('join-'+side);
      }
      if(leading&&i.rank>0)cell.insertAdjacentHTML('beforeend','<i class="rank-mark" title="'+ranks[i.rank]+'">'+('•'.repeat(i.rank))+'</i>');
      cell.dataset.pick='item:'+i.uid;cell.dataset.dx=offset[0];cell.dataset.dy=offset[1];
    }
    if(showClockCell&&k===Rift.clockPassCell&&!i){
      cell.classList.add('clock-space');
      cell.textContent='D1';
      if(!open)cell.title='修鐘側道首通或營地天賦解鎖';
    }
    if(validPlacement){
      if(compactLayout.matches)cell.classList.add('placement');
      if(defs[selected.id].ports.length){
        const probe={...selected,uid:selected.uid??-1,rot:sel.rot,x,y};
        const items=run.items.filter(j=>j.uid!==probe.uid).concat(probe);
        const connected=[...Rift.links({...run,items})].some(([host,gems])=>
          host===probe.uid?gems.length>0:gems.some(g=>g.uid===probe.uid));
        if(connected){
          cell.classList.add('socket-fit');
          cell.title='放在此格可接通寶石';cell.setAttribute('aria-label',cell.getAttribute('aria-label')+'，可接通寶石');
        }
      }
    }
    cell.onclick=event=>{
      if(i)tapItem(event,i);
      else if(inShop()&&selection())place(x,y);
      else if(inShop()&&!open)openBoardTalent();

    };
    cell.onpointerenter=event=>{if(event.pointerType==='mouse'&&!dragging&&!i)ghost(x,y);};

    root.append(cell);
  }
}
function renderReserve(){
  const stored=run.items.filter(i=>i.x==null);
  tray.sync(stored);
  $('reserveCount').textContent=stored.length+'/'+Rift.reserveLimit;
  $('reserve').toggleAttribute('data-empty',stored.length===0);
  for(const [uid,{button}] of tray.entries){
    button.setAttribute('aria-pressed',String(sel?.kind==='item'&&sel.n===uid));
  }
}
function openReserveList(){
  const stored=run.items.filter(i=>i.x==null);
  showDialog('備用欄 · '+stored.length+' / '+Rift.reserveLimit,
    stored.length?'<div class="catalog-grid">'+stored.map(i=>'<button class="specimen" data-stored="'+i.uid+'">'+mini(i.id,i.rot)+'<span>'+ranks[i.rank]+' '+defs[i.id].name+'</span></button>').join('')+'</div>':
      '<p>把技能或輔助寶石拖進備用欄。最多可收納 '+Rift.reserveLimit+' 件。</p>','reserve');
  $('dialogBody').querySelectorAll('[data-stored]').forEach(b=>b.onclick=()=>{
    const uid=Number(b.dataset.stored);
    const fusion=sel?.kind==='item'?fuseSelection(uid):null;
    dismiss();
    if(fusion)recipeBook('',fusion);
    else select('item',uid);
  });
}
function sellPrompt(item){
  if(Rift.opening(run))return;
  if(!inShop()||item.locked){info('請先解除符印鎖定。');return;}
  showDialog('出售'+defs[item.id].name,'<p>回收 '+item.resale+' 金，釋放佔用的格位。</p><button class="primary" id="confirmSell">確認出售</button>');
  $('confirmSell').onclick=()=>{
    if(!inShop()||!run.items.includes(item)||item.locked)return;
    run.items=run.items.filter(v=>v!==item);run.gold+=item.resale;
    sel=null;dismiss();commit('已出售'+defs[item.id].name+'。');
  };
}
function renderInspector(){
  const root=$('inspector'),i=selection();
  const compact=compactLayout.matches;
  $('touchTools').hidden=!compact||!i||!bookOpen;
  $('touchRotate').hidden=!inShop();
  $('touchInspect').setAttribute('aria-expanded',String(compact&&inspectOpen));
  root.hidden=!i||!bookOpen||(compact&&!inspectOpen);
  if(!i||!bookOpen){root.replaceChildren();return;}
  const d=defs[i.id],links=Rift.links(run);
  let gems=sel.kind==='item'?links.get(i.uid)||[]:[];
  const host=d.gem&&sel.kind==='item'?run.items.find(s=>(links.get(s.uid)||[]).some(g=>g.uid===i.uid)):null;
  const tags=[ranks[i.rank],d.gem?'輔助寶石':d.tag||'主動技能'];
  const value=d.gem?0:Rift.strength(i.id,i.rank,run.power);
  const first=d.first-(gems.some(g=>g.id==='early')?6:0);
  let describe=d.desc;
  if(!d.gem){describe+='　'+(['focus','shield','mirror'].includes(i.id)?'護盾 ':i.id==='dodge'?'減傷 ':'傷害 ')+value+'。';}
  if(gems.length){
    const keys=gems.map(g=>g.id), val=value;
    if(keys.includes('fork'))describe='對主目標及一名鄰敵各打 '+Math.round(val*.6)+' 傷害。'+(i.id==='frost'?'各加一層冰結。':'');
    if(keys.includes('trap'))describe='埋伏 3 秒，在敵人攻擊前打 '+(val+2)+' 傷害。';
    if(i.id==='lava')describe='命中 '+value+'，1.5 秒後'+(keys.includes('quake')?'主格及鄰格各 2':'中心 4')+'。'+(keys.includes('interrupt')?'餘波可打斷一次。':'');
    if(keys.includes('echo'))describe='取得 6 護盾，3 秒內首次用盾吸收傷害時向攻擊者及鄰敵各回擊 2。';
    if(keys.includes('watch'))describe+=' '+defs.watch.desc;
    if(i.id==='shield'){
      const {now,later,heal}=Rift.wardCast(value,keys);
      describe='每次立即獲得 '+now+' 護盾。'+(later?'1.5 秒後再補 '+later+' 護盾。':'')+(heal?'同時回復最多 '+heal+' 生命。':'');
    }
  }
  if(gems.length)describe+=' 已接'+gems.map(g=>defs[g.id].name).join('、')+'。';
  if(host)describe+=' 已接通'+defs[host.id].name+'。';
  else if(d.gem&&inShop())describe+=' 盤上有 ◇ 的空格可直接接通。';
  if(root.hidden){root.replaceChildren();return;}
  root.innerHTML='<span class="eyebrow">'+tags.join('　·　')+'</span><h3>'+d.name+'　'+mini(i.id,sel.rot)+'</h3>'+
    (d.gem?'<div class="timings"><span>相容技能<b>'+d.tag+'</b></span></div>':'<div class="timings"><span>首次就緒<b>'+(first/10).toFixed(1)+' s</b></span><span>循環 CD<b>'+(d.cd?(d.cd/10).toFixed(1)+' s':'每戰一次')+'</b></span></div>')+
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
    if(!Rift.opening(run))actions.append(button('售出 '+i.resale+' 金',()=>sellPrompt(i),i.locked));
  }else{
    actions.append(button('購買 '+i.price+' 金',()=>purchase(sel.n),run.gold<i.price));
    actions.append(button(i.pinned?'解除預留':'預留商品',()=>{i.pinned=!i.pinned;commit(i.pinned?'已預留，刷新和過關都會保留此商品。':'已解除預留。');}));
    for(const pair of Rift.shopPairs(run,sel.n))actions.append(button('合成'+defs[pair.id].name,()=>offerFusion(pair),run.gold<i.price));
  }
  if(!d.gem)actions.append(button('查合成表',()=>recipeBook(i.id)));
  actions.append(button('查圖鑑',()=>catalog('全部',i.id)));
}
function renderMarket(){
  const fighting=!!battle;
  $('lower').hidden=fighting||Rift.opening(run);
  $('odds').innerHTML='ⓘ '+Rift.rollOdds(run).map(p=>'<span>'+p+'%</span>').join(' ');
  $('refresh').disabled=!inShop()||run.gold<1||run.shop.every(o=>o?.pinned);$('logButton').hidden=!fighting;
  const root=$('stock');
  const study=ForgeStudy.firePair(run);
  $('compareLoadouts').hidden=!study;
  if(fighting)return;
  root.replaceChildren();
  run.shop.forEach((o,n)=>{
    if(!o){const sold=document.createElement('div');sold.className='sold';sold.textContent='已售出';root.append(sold);return;}
    const d=defs[o.id],card=document.createElement('div');card.className='card'+(sel?.kind==='shop'&&sel.n===n?' selected':'');card.dataset.offer=n;card.tabIndex=0;
    card.dataset.pick='shop:'+n;card.setAttribute('role','group');card.setAttribute('aria-label',d.name+'，'+o.price+' 金');
    card.onclick=()=>{
      const pair=sel?.kind==='item'&&affordablePairs(n).find(c=>c.a.uid===sel.n);
      if(pair)offerFusion(pair);
      else select('shop',n);
    };
    card.onkeydown=e=>{if(e.key==='Enter'&&e.target===card)card.click();};
    const paired=affordablePairs(n).length>0;
    const tracked=Rift.formulas.some(f=>f.id===run.tracked&&f.legend&&f.inputs.some(id=>Rift.accepts(f,id,o)));
    if(paired||tracked||o.pinned)card.dataset.flag='';
    if(tracked){
      card.dataset.tracked='';
      card.setAttribute('aria-label',card.getAttribute('aria-label')+'，追蹤中的配方材料');
    }
    card.dataset.rank=o.rank;card.style.setProperty('--rune',d.color);
    card.innerHTML='<small class="stock-rank">'+(o.pinned?'已預留':paired?'可合成':tracked?'配方材料':ranks[o.rank])+'</small>'+mini(o.id)+'<h3>'+d.name+'</h3><small class="offer-timing">'+(d.gem?d.tag+'輔助':d.cd?'CD '+d.cd/10+' 秒':'每戰一次')+'</small>';
    const buy=button('',()=>{},!inShop()||run.gold<o.price);
    buy.className='buy-price';buy.textContent=(o.sale?'半價 ':'')+o.price;
    buy.title='購買'+d.name+'（'+o.price+' 金）';buy.setAttribute('aria-label',buy.title);
    buy.onclick=e=>{
      e.stopPropagation();
      const item=purchase(n);
      if(item&&study?.slot===n){
        const pair=Rift.combinations(run).find(c=>c.a.uid===study.a.uid&&c.b.uid===item.uid);
        if(pair)showStudy(pair);
      }
    };card.append(buy);root.append(card);
  });
}
const effects=new CombatEffects($('combatFx'));
const pendingEffects=[];
function flushEffects(){
  for(const event of pendingEffects)effects.play(event,paused?1:speed);
  pendingEffects.length=0;
}
function heroVitals(){
  const max=run.maxHP||30,hp=battle?.hp??run.hp;
  const shield=battle?.block??Rift.openingShield(run);
  const label=battle?'目前護盾':'開戰護盾';
  const pet=Rift.pets[run.pet||'moss'];
  const source=battle?'本場護盾已吸收 '+battle.defense.absorbed+' 點傷害。':
    '訓練提供 '+(run.guard||0)+' 點開戰護盾。上盤的凝神會在第 0 秒加盾。';
  showDialog('生命與護盾','<dl class="vital-detail"><div><dt>生命</dt><dd>'+hp+' / '+max+'</dd></div><div><dt>'+label+'</dt><dd>'+shield+' / '+Rift.shieldLimit+'</dd></div></dl><p>'+source+'</p><p>受擊先結算側閃，再以 1 點護盾吸收 1 點傷害，剩餘傷害扣生命。護盾維持至戰鬥結束。第 46 秒起，疲勞每秒直接扣雙方生命。</p><p>'+pet.name+'的護身每次花 1 點靈火補 '+pet.guard+' 盾。每區共用 5 點靈火。</p>');
}
function syncVitals(){
  const maxHP=run.maxHP||30,hp=battle?.hp??run.hp;
  const shield=battle?.block??Rift.openingShield(run);
  const shieldLabel=battle?'護盾':'開戰盾',low=hp>0&&hp*4<=maxHP;
  $('lifeLabel').textContent=low?'危急':'生命';
  $('heroVitals').classList.toggle('low-life',low);
  $('heroVitals').setAttribute('aria-label','生命 '+hp+' / '+maxHP+'，'+shieldLabel+' '+shield+' / '+Rift.shieldLimit+'，查看詳情');
  $('healthVal').textContent=hp+'/'+maxHP;$('blockVal').textContent=shield+'/'+Rift.shieldLimit;
  $('shieldLabel').textContent=shieldLabel;
  $('shieldFill').style.width=100*shield/Rift.shieldLimit+'%';
  const units=Rift.encounter(run).units;
  const max=units.reduce((sum,u)=>sum+u[2],0);
  const enemyHP=battle?battle.enemies.reduce((sum,e)=>sum+e.hp,0):max;
  $('enemyFill').style.width=100*enemyHP/max+'%';$('enemyHP').textContent=enemyHP+'/'+max;
  const count=battle?battle.enemies.filter(e=>e.hp>0).length:units.length;
  if(battle){
    const charging=battle.enemies.find(e=>e.hp>0&&e.charge!==null&&!e.redirect);
    $('enemyCount').textContent=charging?'重擊蓄力 · '+charging.heavy+' 傷害':'存活 '+count+' / '+units.length;
    $('enemyCount').classList.toggle('threat',!!charging);
  }else{
    const firstHit=units.flatMap(([, , ,first, ,hit,start,wind, ,heavy])=>[
      ...(first==null?[]:[[first,hit]]),...(start==null?[]:[[start+wind,heavy]])
    ]).sort((a,b)=>a[0]-b[0])[0];
    $('enemyCount').textContent=firstHit?'首擊 '+firstHit[0]/10+' 秒 · '+firstHit[1]+' 傷害':'';
    $('enemyCount').classList.remove('threat');
  }
  const energy=battle?.energy??run.energy??5;
  const pet=Rift.pets[run.pet||'moss'];
  $('energy').textContent=energy+'/5';
  const wardTitle=pet.name+'護身，1 靈火補 '+pet.guard+' 盾。剩餘靈火 '+energy+'/5';
  $('ward').title=wardTitle;$('ward').setAttribute('aria-label',wardTitle);
  $('ward').disabled=!!battle&&(paused||battle.done||energy<=0||shield>=Rift.shieldLimit);
  $('healthFill').style.width=(hp/maxHP*100)+'%';
  $('clockTag').textContent=battle?(battle.tick/10).toFixed(1)+' s':'';
}
function remaining(skill){
  return (Math.max(0,(skill.waitUntil??skill.next)-battle.tick)/10).toFixed(1);
}
function paintSkillClock(cell,skill){
  const waiting=skill.waitUntil!==null;
  cell.classList.toggle('waiting',waiting);
  cell.querySelector('.piece-name').textContent=waiting?'候勢':skill.leaveStep?'留步':defs[skill.id].name;
  cell.querySelector('.cd').textContent=skill.next===Infinity?'✓':remaining(skill);
  cell.classList.toggle('fired',skill.last>=0&&battle.tick-skill.last<4);
  const bar=cell.querySelector('.cd-line i');
  if(!bar)return;
  const start=waiting?skill.next:Math.max(0,skill.last),end=skill.waitUntil??skill.next;
  bar.style.width=Math.min(100,100*(battle.tick-start)/Math.max(1,end-start))+'%';
}
function syncClocks(){
  if(Rift.opening(run))openingView.show(run,battle);
  syncVitals();updateIntents();syncReadout();if(!bookOpen||!battle)return;
  for(const cell of $('board').querySelectorAll('[data-live]')){
    const skill=battle.skills.find(s=>s.uid===Number(cell.dataset.live));
    if(skill)paintSkillClock(cell,skill);
  }
}
function renderSchedule(){
  const skills=(battle?.skills??Battle.prepareSkills(run)).slice().sort((a,b)=>a.first-b.first);
  $('timingColumn').textContent=battle?'下次施放':'接通寶石';
  $('scheduleRows').innerHTML=skills.map(skill=>{
    const d=defs[skill.id];
    const coord=String.fromCharCode(65+skill.anchor%5)+(Math.floor(skill.anchor/5)+1);
    const timing=battle?'':skill.gems.map(id=>defs[id].name).join('、')||'—';
    return '<tr><th scope="row"><small>'+coord+'</small>'+d.name+'</th><td>'+skill.first/10+' s</td><td>'+
      (d.cd?d.cd/10+' s':'一次')+'</td><td data-next="'+skill.uid+'">'+timing+'</td></tr>';
  }).join('')||'<tr><td colspan="4">將主動技能放入格位即可參戰。</td></tr>';
  $('lastEvent').hidden=!battle;syncReadout();
}
function syncReadout(){
  if(!battle)return;
  for(const cell of $('scheduleRows').querySelectorAll('[data-next]')){
    const skill=battle.skills.find(s=>s.uid===Number(cell.dataset.next));
    if(skill)cell.textContent=skill.next===Infinity?'已施放':(skill.waitUntil!==null?'候勢 ≤ ':'')+remaining(skill)+' s';
  }
  const entry=battle.log[battle.log.length-1];
  if(entry)$('lastEvent').textContent=(entry.t/10).toFixed(1)+' s　'+entry.text;
}
function roundNumber(){return (run.region??0)*4+run.level+1;}
function itinerary(){
  const current=roundNumber();
  const chapters=Rift.regions.map((r,area)=>{
    const stops=Rift.region({...run,region:area}).foes.map((e,n)=>{
      const step=4*area+n+1;
      const done=step<current||(step===current&&(run.phase==='won'||battle?.won&&battle.done));
      const name=step===7?'鐘樓正門／修鐘側道':e.name;
      return '<li class="'+(done?'past':step===current?'current':'')+'"><b>'+(done?'✓':step)+'</b><span>'+name+'</span></li>';
    }).join('');
    return '<h3>'+r.name+'</h3><ol class="itinerary">'+stops+'</ol>';
  }).join('');
  showDialog('封印之路',chapters);
}
function renderRouteChoice(){
  const choices=inShop()&&Rift.routes(run);
  $('routeChoice').hidden=!choices;
  $('phaseLabel').hidden=!!choices;
  if(!choices)return;
  const active=Rift.currentRoute(run).id;
  for(const choice of choices){
    const control=$(choice.id+'Route');
    control.setAttribute('aria-pressed',String(active===choice.id));
    control.querySelector('small').textContent=choice.hint;
  }
  const reward=Journal.clockPassReward(journal);
  $('sideReward').textContent=reward?'首通 · '+clockPassPrize[reward]:'首通獎勵已領取';
}
function render(){
  $('app').classList.toggle('fighting',!!battle);
  $('app').classList.toggle('opening',Rift.opening(run));
  $('app').classList.toggle('gate-round',!!Rift.gateRound(run));
  openingView.show(run,battle);
  const wardAnchor=battle?$('practice'):document.querySelector('.bag-tabs');
  if($('ward').nextElementSibling!==wardAnchor)wardAnchor.before($('ward'));
  $('app').classList.toggle('resolved',!!battle?.done);
  const trialName=run.rangerTrial?'留步試演':run.watchTrial?'候勢試演':'';
  $('heroName').textContent=run.rangerTrial?'遊俠':'冒險者';
  $('campBack').textContent=trialName?'‹ 試演':suspended?'‹ 地下城':'‹ 營地';
  $('campBack').setAttribute('aria-label',trialName?'返回'+trialName:suspended?'離開本層，返回地下城':'返回冒險營地');
  $('phaseLabel').textContent=(practice||trialName)?(battle.done?'試演結束':paused?'試演暫停':'試演中'):
    battle?(battle.done?'戰鬥結束':paused?'已暫停':'交戰中'):(inShop()?'整備中':'戰果');
  renderRouteChoice();
  if(inShop()&&Rift.gateRound(run))$('phaseLabel').textContent=ForgeStudy.threat(run);
  $('practice').hidden=practice?!paused||battle.done:!inShop();
  $('practice').textContent=practice?'結束試演':'試演';
  $('stepBattle').hidden=!paused||!battle||battle.done;
  renderSchedule();
  const e=Rift.encounter(run);$('enemyTitle').textContent=e.name;
  $('regionName').textContent=Rift.region(run).name;document.title='裂印 · '+Rift.region(run).name;
  const artIndex=Rift.opening(run)?1-run.level:run.level;
  $('app').dataset.region=run.region??0;$('arena').dataset.foe=artIndex;
  const foeArt=$('intel').querySelector('canvas');
  if(foeArt.dataset.foe!==String(artIndex)){
    foeArt.dataset.foe=artIndex;FieldArt.refresh($('arena'));
  }
  $('routeCount').textContent=roundNumber()+' / '+totalRounds+(debugMode?' · 除錯':'');
  $('atlas').hidden=!!battle;$('wallet').hidden=!!battle||Rift.opening(run);
  syncVitals();
  $('gold').textContent=run.gold;
  const used=run.items.filter(i=>i.x!=null).reduce((n,i)=>n+geometry(i.id,i.rot).cells.length,0);
  $('capacity').textContent=used+' / '+run.open.length+' 格';$('speed').hidden=!battle||battle.done;
  $('speed').textContent=speed+'×';$('clockTag').textContent=battle?(battle.tick/10).toFixed(1)+' s':'';
  $('capacity').disabled=!!battle;
  $('action').textContent=battle?(battle.done?(battle.won?'領取戰果　→':'查看戰果　→'):paused?'▶　繼續':'Ⅱ　暫停'):run.phase==='won'?'章節完成　✓':run.phase==='lost'?'重新挑戰':'▶　開始戰鬥';
  if(practice&&battle.done)$('action').textContent='返回整備';
  if(canRetryBoss())$('action').textContent='回到首領戰前整備';
  if(Rift.opening(run)){
    if(inShop())$('action').textContent=run.level===0?'迎戰蝠群':'迎戰晶甲蟲';
    if(battle?.won&&!practice)$('action').textContent=run.level===0?'前往城門 →':'前往符印攤 →';
  }
  const count=inShop()?Rift.combinations(run).length:0;$('forge').textContent='合成表'+(count?' ('+count+')':'');
  if(trialName){
    $('regionName').textContent=trialName;$('routeCount').textContent=run.rangerTrial?e.name:'第 '+roundNumber()+' 戰';
    if(battle.done)$('action').textContent='返回試演比較';
  }else if(suspended){
    $('regionName').textContent=run.challenge.name;$('routeCount').textContent='第 '+run.challenge.floor+' 層';
    if(battle.done)$('action').textContent=battle.won?'領取地下城獎勵':'返回地下城';
  }
  renderBoard();renderReserve();renderInspector();renderMarket();enemyBoard();report();refreshThreads();
}
function outcome(){
  if(run.phase==='won'||run.phase==='lost'){
    const won=run.phase==='won';
    const next=Rift.regions[(run.region??0)+1];
    const title=won?(next?Rift.region(run).name+'已通關':'十二道封印已合攏'):'挑戰結束';
    const story=won?(next?'石衛倒下，通往'+next.name+'的路開啟了。':'最後一枚白枝符印亮起，祭壇重歸平靜。'):'你的技能盤止步於'+Rift.encounter(run).name+'。';
    const onward=won&&next?'<button class="primary" id="delve">前往'+next.name+'</button>':'';
    showDialog(title,'<p>'+story+'</p><div class="result-num">'+(won?roundNumber():roundNumber()-1)+' / 12</div><p>剩餘 '+run.gold+' 金</p>'+onward+' <button id="again" class="'+(onward?'':'primary')+'">重新挑戰</button> <button id="outHome">返回首頁</button>','result');
    $('outHome').onclick=goHome;
    if(onward)$('delve').onclick=()=>{
      if(Rift.delve(run)){dismiss();setBook(true);commit('進入'+Rift.region(run).name+'，靈火已補滿。');}
    };
    $('again').onclick=newRun;
  }
}
function newRun(){
  effects.clear();
  hasRun=true;onHome=false;$('home').hidden=true;$('app').classList.remove('on-home');
  run=freshRun();run.journal=journal;Journal.equip(run,journal);battle=null;paused=false;practice=false;speed=1;sel=null;accum=0;
  dismiss();setBook(true);commit(debugMode?'已重開測試關卡。':sidePathDemo?'已返回第七戰，可重新選路。':gateDemo?'已返回第三戰的符印攤。':'地窟蝠群正在逼近。');
  $('action').focus({preventScroll:true});
}
function goHome(){
  if(suspended){finishSideBattle();return;}
  effects.clear();
  if(gesture)finishGesture(true);
  dismiss();sel=null;inspectOpen=false;accum=0;$('status').classList.remove('show');$('schedule').open=false;
  onHome=true;threads.clear();$('home').hidden=false;$('app').classList.add('on-home');document.title='裂印 · 冒險營地';
  camp.open('adventure');$('homePlay').focus({preventScroll:true});
}
function enterGame(){
  if(!hasRun){
    hasRun=true;run.started=true;Journal.equip(run,journal);save();
  }
  onHome=false;$('app').classList.remove('on-home');$('home').hidden=true;accum=0;
  if(!battle){Journal.equip(run,journal);save();}
  render();$('menu').focus({preventScroll:true});outcome();
}
function startDungeon(id){
  if(!onHome||suspended)return;
  const site=Journal.sites.find(s=>s.id===id);
  const copy=site&&Journal.challenge(run,journal,site);
  if(copy)startSideBattle(copy);
}
function openWatchTrial(){
  showDialog('候勢試演','','watch-trial');
  watchTrial.render($('dialogBody'),startSideBattle);
}
function openRangerTrial(){
  showDialog('遊俠 · 留步','','ranger-trial');
  rangerTrial.render($('dialogBody'),startSideBattle);
}
function startSideBattle(copy){
  if(!onHome||suspended)return;
  if(modal)dismiss();
  suspended={run,battle,practice,paused,speed,bookOpen,reportMetric};
  effects.clear();run=copy;battle=null;onHome=false;
  $('home').hidden=true;$('app').classList.remove('on-home');speed=1;beginBattle(false);
}
function finishSideBattle(){
  if(!suspended)return;
  const trial=run.watchTrial,quest=run.challenge;
  const ranger=run.rangerTrial;
  if(trial&&battle.done)watchTrial.record(run,battle);
  if(ranger&&battle.done)rangerTrial.record(run,battle);
  const reward=quest&&battle.done&&battle.won&&Journal.clear(journal,quest);
  effects.clear();
  ({run,battle,practice,paused,speed,bookOpen,reportMetric}=suspended);suspended=null;
  if(!battle)Journal.applyBoard(run,journal);
  if(reward)saveJournal();
  render();setBook(bookOpen);goHome();
  if(trial){openWatchTrial();return;}
  if(ranger){openRangerTrial();return;}
  camp.open('dungeons');
  if(reward){
    const site=Journal.sites.find(s=>s.id===quest.id);
    showDialog('樓層已通過','<p>'+site.name+'第 '+quest.floor+' 層　·　星砂 +'+site.reward+'</p>'+(quest.id==='den'&&quest.floor===1?'<p>雲羽靈已加入，可在「道具」的靈寵頁選擇同行。</p>':''));
  }
}
function inspectCampItem(uid){
  const i=run.items.find(i=>i.uid===uid);if(!i)return;
  const d=defs[i.id];
  const move=inShop()&&!battle;
  showDialog(d.name,'<div class="camp-spec">'+mini(i.id,i.rot)+'<b>'+ranks[i.rank]+' · '+(i.x==null?'備用區':'技能盤 '+materialPlace(i))+'</b></div><p>'+d.desc+'</p>'+
    (!d.gem?'<p>首發 '+d.first/10+' 秒　·　'+(d.cd?'冷卻 '+d.cd/10+' 秒':'每戰一次')+'</p>':'')+
    '<div class="mini-actions">'+(move?'<button id="campMove">'+(i.x==null?'自動上盤':'放入備用區')+'</button>':'')+
    (!d.gem?'<button id="itemRecipe">查看配方</button>':'')+'</div>');
  if($('itemRecipe'))$('itemRecipe').onclick=()=>recipeBook(i.id);
  if($('campMove'))$('campMove').onclick=()=>{
    const pos=i.x==null?Rift.locate(run,i):{x:null,y:null,rot:i.rot};
    if(!pos||(i.x==null&&pos.x==null)||(i.x!=null&&Rift.reserveCount(run)>=Rift.reserveLimit)){
      showDialog('空間不足','<p>請在整備時調整符印位置，再移動此符印。</p>');return;
    }
    Object.assign(i,pos);save();dismiss();camp.render();
  };
}
const camp=new Camp({
  state:()=>({run,j:journal,hasRun,phase:battle?(battle.done?'戰鬥結束':practice?'試演中':'戰鬥中'):({shop:'整備',won:'已通關',lost:'已結束'}[run.phase])}),
  mini,atlas:()=>catalog(),board:enterGame,forge:()=>recipeBook(),inspect:inspectCampItem,startDungeon,
  unlockBoard:()=>{
    const added=Journal.unlockBoard(journal);
    if(!added)return;
    if(!battle)Journal.applyBoard(run,journal);
    saveJournal();camp.render();info('已永久解鎖 '+added+' 格。');
  },
  train:key=>{
    if(!Journal.train(journal,key))return;
    if(!battle)Journal.equip(run,journal);saveJournal();camp.render();
  },
  claim:n=>{if(Journal.claim(journal,n)){saveJournal();camp.render();}},
  pet:id=>{
    if(!Rift.pets[id]||(id==='cloud'&&!journal.clears.den))return;
    journal.pet=id;if(!battle)Journal.equip(run,journal);saveJournal();camp.render();
  }
});
function openBoardTalent(){goHome();camp.open('growth');}
$('capacity').onclick=openBoardTalent;$('reserveList').onclick=openReserveList;
$('campBack').onclick=goHome;$('campRoute').onclick=itinerary;
$('homePlay').onclick=enterGame;
$('homeTrial').onclick=openWatchTrial;
$('homeRanger').onclick=openRangerTrial;
$('homeNew').onclick=restartPrompt;
$('homeMenu').onclick=openMenu;
$('reserveDrop').onclick=()=>{
  if(inShop()&&selection())place(null,null);
  else if(inShop())info('將符印拖入這裡，或先點符印再點此處。');
};
function beginBattle(trial){
  if(!inShop()||modal)return;
  if(!suspended)Journal.equip(run,journal);
  save();practice=trial;reportMetric='damage';run.phase='battle';battle=new Battle(run,event=>pendingEffects.push(event));
  paused=false;accum=0;sel=null;$('schedule').open=false;setBook(true);render();
  $('action').focus({preventScroll:true});
  if(compactLayout.matches)$('stage').scrollTop=0;
  flushEffects();clearTimeout(statusTimer);$('status').classList.remove('show');
}
function leavePractice(){
  effects.clear();
  run.phase='shop';practice=false;battle=null;paused=false;accum=0;sel=null;
  setBook(true);render();
  if(compactLayout.matches)$('stage').scrollTop=0;
  info('已返回戰前整備，可調整配置再試。');
}
function canRetryBoss(){
  return !!(battle?.done&&!battle.won&&!practice&&!suspended&&run.bossEntry);
}
function settleBattle(){
  effects.clear();const won=battle.won;
  const reward=won&&Journal.clearClockPass(journal,run);
  if(won)journal.best=Math.max(journal.best,roundNumber());
  run.energy=battle.energy;Rift.total(run,won,battle.hp);battle=null;paused=false;sel=null;
  setBook(true);Journal.applyBoard(run,journal);
  commit(reward?clockPassPrize[reward]+'。已進入第八戰整備。':won?'戰果已領取。':'挑戰結束。');outcome();
  if(won&&inShop())$('action').focus({preventScroll:true});
}
function action(){
  if(modal)return;
  if(battle){
    if(battle.done){
      if(suspended){finishSideBattle();return;}
      if(practice){leavePractice();return;}
      if(canRetryBoss()&&Rift.retryBoss(run)){
        effects.clear();battle=null;paused=false;accum=0;sel=null;inspectOpen=false;
        Journal.equip(run,journal);setBook(true);commit('已回到進入首領商店時的盤面，可重新購物。');
        $('action').focus({preventScroll:true});
      }else settleBattle();
    }else{paused=!paused;accum=0;render();}
    return;
  }
  if(!inShop()){outcome();return;}
  beginBattle(false);
}
$('practice').onclick=()=>{if(practice)leavePractice();else beginBattle(true);};
$('compareLoadouts').onclick=()=>showStudy(ForgeStudy.firePair(run));
$('endBossRun').onclick=()=>{if(canRetryBoss())settleBattle();};
$('forkAction').onclick=()=>{
  if(!inShop()||!Rift.opening(run)||!Opening.change(run))return;
  sel=null;inspectOpen=false;commit();
};
$('compareFork').onclick=()=>{
  if(!battle?.done||!Rift.opening(run))return;
  const copy={...run,items:run.items.map(i=>({...i}))};
  if(!Opening.change(copy))return;
  const other=new Battle(copy),casts=battle.wardTicks;
  let index=0;
  while(!other.done){
    while(index<casts.length&&casts[index]===other.tick){other.lightWard();index++;}
    other.step();
  }
  $('comparison').textContent='同場試算 · '+(Opening.layout(copy).linked?'接上':'拆下')+'後，'+Opening.keyEvent(copy,other)+'餘 '+other.hp+' 生命（本場 '+battle.hp+'）。';
};
$('routeChoice').onclick=e=>{
  const route=e.target.closest('[data-route]')?.dataset.route;
  if(Rift.selectRoute(run,route))commit();
};
$('route').onclick=()=>suspended?openIntel():itinerary(); $('atlas').onclick=()=>catalog();$('ward').onclick=wardAction;
$('odds').onclick=()=>showDialog('刷新機率',Rift.rollOdds(run).map((pct,n)=>'<div class="recipe"><b>'+ranks[n]+'</b><span>'+pct+'%</span></div>').join('')+'<p>每次刷新花費 1 金，並有 15% 機會讓一件新商品半價。可在商品詳情中預留符印。</p>');
$('enemyInfo').onclick=openIntel;
$('action').onclick=action;$('forge').onclick=()=>recipeBook();$('intel').onclick=openIntel;
$('close').onclick=dismiss;$('overlay').onclick=e=>{if(e.target===$('overlay'))dismiss();};
$('refresh').onclick=()=>{if(Rift.roll(run)){sel=null;commit('已刷新商店，花費 1 金。');}};
$('speed').onclick=()=>{speed=speed===1?2:speed===2?4:1;render();};
$('logButton').onclick=()=>{if(battle)showDialog('完整戰鬥紀錄','<div class="event-list">'+battle.log.map(row=>'<div><time>'+(row.t/10).toFixed(1)+' s</time>'+row.text+'</div>').join('')+'</div>');};
function restartPrompt(){
  if(debugMode){resetProgressPrompt();return;}
  const description=sidePathDemo?'返回第七戰的試玩起點，沿用此試玩存檔已解鎖的背包格。':gateDemo?'返回第三戰商店，帶著起手技能和 14 金重新試配。':'將帶著輕斬、火矢、分岔和 4 金重回蝠群前，沿用已解鎖的背包格。';
  showDialog('重新開始挑戰','<p>'+description+'</p><button id="confirmRestart" class="primary">重新開始</button>');
  $('confirmRestart').onclick=newRun;
}
$('board').onmouseleave=()=>{clearGhost();if(!dragging&&Rift.opening(run))openingView.show(run,battle);};
$('bookToggle').onclick=()=>setBook(!bookOpen);
$('stow').onclick=()=>setBook(false);
$('touchRotate').onclick=rotate;
$('touchInspect').onclick=()=>{inspectOpen=true;renderInspector();};
$('touchClear').onclick=()=>{sel=null;inspectOpen=false;render();};
$('schedule').addEventListener('toggle',()=>{
  if($('schedule').open){inspectOpen=false;sel=null;renderInspector();refreshThreads();}
});
document.addEventListener('pointerdown',ev=>{
  if($('schedule').open&&!ev.target.closest('#schedule'))$('schedule').open=false;
});
$('hero').onclick=()=>setBook(!bookOpen);
$('heroVitals').onclick=heroVitals;
function returnFromDebug(){
  const url=new URL(location.href);
  url.searchParams.delete('debug');url.searchParams.delete('round');
  location.assign(url);
}
function openMenu(){
  showDialog('遊戲選單','<div class="menu-options"></div>');
  const actions=$('dialogBody').firstElementChild;
  if(suspended){
    const trial=run.watchTrial||run.rangerTrial;
    add(trial?'leaveTrial':'leaveDungeon',trial?'返回試演配置':'離開地下城',finishSideBattle);
  }else{
    add('menuAtlas','符印圖鑑',()=>catalog());
    add('help','操作說明',openHelp);
    if(!onHome)add('menuHome','返回首頁',goHome);
    if(hasRun&&!debugMode)add('restart','重新開始挑戰',restartPrompt);
  }
  add('debugPanel','除錯面板',openDebugPanel);
  add('resetProgress','重設遊戲進度',resetProgressPrompt);
  if(debugMode)add('exitDebug','離開除錯模式',returnFromDebug);
  function add(id,label,fn){
    const control=button(label,fn);control.id=id;actions.append(control);
  }
}
function openDebugPanel(){
  showDialog('除錯面板',DebugPanel.markup(roundNumber(),debugMode),'debug');
  const panel=$('dialogBody');
  const storage=debugMode?'除錯模式 · 僅保留在本頁':run.watchTrial||run.rangerTrial?'單次試演':
    saveName+' · '+(load()?'有本機存檔':'尚無本機存檔');
  const update=()=>DebugPanel.update(panel,{run,battle,storage,onHome,debug:debugMode,practice});
  $('debugJump').onclick=()=>{
    const url=new URL(location.href);
    url.searchParams.set('debug','1');url.searchParams.set('round',$('debugRound').value);
    if(debugMode)location.assign(url);
    else window.open(url.href,'_blank','noopener');
  };
  if(debugMode){
    $('debugGold').onclick=()=>{if(inShop()){run.gold+=10;commit();update();}};
    $('debugRefill').onclick=()=>{
      if(!inShop())return;
      run.hp=run.maxHP||30;run.energy=5;
      commit();update();
    };
    $('debugStep').onclick=()=>{
      if(!battle||battle.done||onHome)return;
      paused=true;advanceBattle(1);update();
      if(battle.done)$('close').focus();
    };
  }
  update();
}
function resetProgressPrompt(){
  const trial=run.watchTrial?'watch':run.rangerTrial?'ranger':null;
  const current=debugMode?'目前除錯場景':trial==='watch'?'候勢試演':trial==='ranger'?'留步試演':saveName;
  showDialog('重設遊戲進度','<p>選擇要重設的進度。</p><div class="menu-options">'+
    '<button id="resetCurrent">重設'+current+'</button>'+
    (debugMode?'':'<button id="resetAll" class="danger">重設本機全部《裂印》存檔</button>')+'</div>','reset');
  $('resetCurrent').onclick=()=>confirmProgressReset(current,debugMode||trial?[]:[saveKey],trial);
  if($('resetAll'))$('resetAll').onclick=()=>confirmProgressReset('本機全部《裂印》存檔',Object.keys(saveSuffixes).map(suffix=>savePrefix+suffix));
}
function confirmProgressReset(label,keys,trial){
  const detail=keys.length?'此操作會清除所選存檔的冒險進度、星砂、訓練、地城紀錄及已解鎖格位，且無法復原。':'目前的測試進度將清空，並返回此入口的起點。';
  showDialog('確認重設 · '+label,'<p>'+detail+'</p><div class="reset-actions"><button id="cancelProgressReset">取消</button>'+
    '<button id="confirmProgressReset" class="danger">確認重設</button></div><p id="resetError" role="alert" hidden></p>','reset');
  $('cancelProgressReset').onclick=dismiss;
  $('confirmProgressReset').onclick=()=>{
    try{
      for(const key of keys)localStorage.removeItem(key);
      if(trial&&trialEntry!==trial){
        const url=new URL(location.href);url.searchParams.set('trial',trial);location.replace(url);
      }else location.reload();
    }catch{
      $('resetError').textContent='瀏覽器未能清除存檔。請檢查此網站的儲存權限後再試。';
      $('resetError').hidden=false;
    }
  };
  $('cancelProgressReset').focus({preventScroll:true});
}
$('menu').onclick=openMenu;
$('reportDebug').hidden=!debugMode;
$('reportDebug').onclick=openDebugPanel;
addEventListener('storage',event=>{
  if(!debugMode&&event.key===saveKey&&event.oldValue!==null&&event.newValue===null&&event.storageArea===localStorage)location.reload();
});
document.addEventListener('keydown',e=>{
  if(modal&&e.key==='Tab'){
    const controls=Array.from($('overlay').querySelectorAll('button:not(:disabled), select:not(:disabled), a[href]')).filter(n=>n.getClientRects().length);
    const first=controls[0],last=controls.at(-1);
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
    return;
  }
  if(onHome){if(e.key==='Escape'&&modal)dismiss();return;}
  if(e.key==='Escape'){if(gesture){finishGesture(true);return;}if(modal)dismiss();else{$('schedule').open=false;sel=null;render();}return;}
  if(modal||e.repeat||battle?.done)return;
  if(e.key.toLowerCase()==='r')rotate();
  if(!dragging&&e.key.toLowerCase()==='b')setBook(!bookOpen);
  if(e.code==='Space'&&!dragging&&e.target.tagName!=='BUTTON'){e.preventDefault();action();}
});
function resize(){
  const compact=compactLayout.matches;
  if(gesture)finishGesture(true);
  $('stage').classList.toggle('compact',compact);
  const scale=Math.min(innerWidth/1440,innerHeight/810);
  $('app').style.transform=compact?'none':'translate(-50%,-50%) scale('+scale+')';
  setBook(bookOpen);renderInspector();refreshThreads();
}
addEventListener('resize',resize);compactLayout.addEventListener('change',resize);
new ResizeObserver(refreshThreads).observe($('reserve'));
$('schedule').open=false;
resize();setBook(true);
goHome();
if(trialEntry==='watch')openWatchTrial();
if(trialEntry==='ranger')openRangerTrial();
if(sidePathDemo||openingDemo||gateDemo)enterGame();
if(debugMode)enterGame();
function advanceBattle(ticks){
  for(let n=0;n<ticks&&!battle.done;n++)battle.step();
  if(battle.done){
    render();
  }else syncClocks();
  flushEffects();
}
$('stepBattle').onclick=()=>{
  if(battle&&!battle.done&&paused&&!modal){effects.clear();advanceBattle(10);}
};
let prev=performance.now();
function frame(now){
  const delta=Math.min(200,now-prev);prev=now;
  if(!onHome&&bookOpen&&!modal&&!document.hidden&&tray.advance(delta))threads.paint(true);
  if(!onHome&&battle&&!battle.done&&!paused&&!modal){
    accum+=delta*speed;
    const ticks=Math.floor(accum/100);
    if(ticks){accum-=ticks*100;advanceBattle(ticks);}
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
})();
