'use strict';
class Camp {
  constructor(actions){
    this.actions=actions;this.page='adventure';this.inventory='items';this.slotPage=0;
    const destinations=[['atlas','map','圖鑑'],['items','bag','道具'],['adventure','compass','冒險'],['growth','growth','成長'],['dungeons','cave','地下城']];
    const nav=document.getElementById('campNav');
    nav.innerHTML=destinations.map(([id,icon,name])=>'<button data-page="'+id+'">'+FieldArt.canvas(icon)+'<span>'+name+'</span></button>').join('');
    nav.onclick=e=>{
      const link=e.target.closest('[data-page]');if(!link)return;
      if(link.dataset.page==='atlas')return this.actions.atlas();
      this.open(link.dataset.page);
    };
    document.getElementById('campPage').onclick=e=>this.activate(e);
  }
  open(page){
    this.page=page;this.render();document.getElementById('campMain').scrollTop=0;
  }
  activate(e){
    const b=e.target.closest('button');if(!b||b.disabled)return;
    const data=b.dataset;
    if(data.item)this.actions.inspect(+data.item);
    else if(data.pocket){this.inventory=data.pocket;this.render();}
    else if(data.slots){this.slotPage++;this.render();}
    else if(data.boardTalent)this.actions.unlockBoard();
    else if(data.train)this.actions.train(data.train);
    else if(data.claim)this.actions.claim(+data.claim);
    else if(data.site)this.actions.startDungeon(data.site);
    else if(data.pet)this.actions.pet(data.pet);
    else if(data.forge)this.actions.forge();
    else if(data.board)this.actions.board();
    else if(data.pick)this.actions.atlas();
  }
  render(){
    const $=id=>document.getElementById(id),{run,j,hasRun,phase}=this.actions.state();
    $('campStars').textContent=j.stars;
    for(const b of $('campNav').querySelectorAll('button'))b.setAttribute('aria-current',b.dataset.page===this.page?'page':'false');
    const home=this.page==='adventure';
    $('adventurePage').hidden=!home;$('campPage').hidden=home;
    if(home){
      const region=run.region||0;
      $('regionLabel').textContent='第一章　／　第 '+(region+1)+' 區';
      $('homeTitle').textContent=Rift.region(run).name;
      $('worldView').dataset.region=region;$('worldView').dataset.site=['gate','tower','grove'][region];$('worldView').dataset.pet=j.pet;
      $('bestRecord').textContent='最佳 '+j.best+' / 12';
      $('campRoute').innerHTML=Rift.regions.map((r,i)=>'<span class="'+(i===region?'current':'')+'"><i>'+Array.from({length:4},(_,n)=>'<em class="'+(4*i+n<j.best?'done':'')+'"></em>').join('')+'</i><small>'+r.name+'</small></span>').join('');
      $('nextEncounter').textContent=Rift.encounter(run).name;
      $('homeCheckpoint').textContent='第 '+(region*4+run.level+1)+' 戰　·　'+phase;
      $('homePlay').textContent=!hasRun?'開始冒險':phase==='戰鬥結束'||['won','lost'].includes(run.phase)?'查看戰果':'繼續冒險';
      $('homeNew').hidden=!hasRun;
    }else{
      const pages={items:()=>this.items(run,j),growth:()=>this.growth(j),dungeons:()=>this.dungeons(j)};
      $('campPage').innerHTML=pages[this.page]();
    }
    FieldArt.refresh($('home'));
  }
  heading(icon,name,aside=''){
    return '<header class="page-title">'+FieldArt.canvas(icon)+'<h1>'+name+'</h1>'+aside+'</header>';
  }
  stats(j){
    return '<div class="field-stats">'+Object.entries(Journal.training).map(([id,d])=>'<span>'+FieldArt.canvas(d.icon)+'<small>'+d.name+'</small><b>'+(id==='life'?30+j.levels.life*5:'+'+j.levels[id]*d.step)+'</b></span>').join('')+'</div>';
  }
  rune(i,slot=false){
    if(!i)return '<span class="field-slot vacant" aria-hidden="true">◇</span>';
    const d=Rift.defs[i.id];
    return '<button class="field-slot" data-item="'+i.uid+'" aria-label="'+d.name+'，'+Rift.ranks[i.rank]+'，'+(i.x==null?'備用':'上盤')+'">'+this.actions.mini(i.id,i.rot)+'<b>'+d.name+'</b><small>'+(slot?Rift.ranks[i.rank]:i.x==null?'備用':'上盤')+'</small></button>';
  }
  items(run,j){
    const active=run.items.filter(i=>i.x!=null),pages=Math.max(1,Math.ceil(active.length/6));
    this.slotPage%=pages;
    const group=active.slice(this.slotPage*6,this.slotPage*6+6),col=n=>'<div class="slot-stack">'+[0,1,2].map(i=>this.rune(group[n+i],true)).join('')+'</div>';
    const controls='<button data-board="1">前往整備 ›</button>';
    const tabs='<div class="satchel-tabs">'+[['items','符印'],['pets','靈寵']].map(([id,name])=>'<button data-pocket="'+id+'" aria-pressed="'+(this.inventory===id)+'">'+name+'</button>').join('')+'</div>';
    const pets=Object.entries(Rift.pets).map(([id,p])=>{
      const unlocked=id==='moss'||j.clears.den>=1,current=j.pet===id;
      return '<button class="pet-card" data-pet="'+id+'" '+(!unlocked||current?'disabled':'')+'>'+FieldArt.canvas('pet','data-pet="'+id+'"')+'<span><b>'+p.name+'</b><small>護身 +'+p.guard+' 護盾</small><em>'+(current?'已同行':unlocked?'選擇同行':'靈寵地下城 1 層解鎖')+'</em></span></button>';
    }).join('');
    return this.heading('bag','道具',controls)+'<div class="kit-layout"><div class="kit-stage"><div class="kit-slots">'+col(0)+'<div class="hero-stand">'+FieldArt.canvas('hero')+'<b>符印使</b></div>'+col(3)+'</div>'+this.stats(j)+(pages>1?'<button data-slots="1">上盤符印 '+(this.slotPage+1)+' / '+pages+' ›</button>':'')+'</div><section class="pack"><header>'+tabs+'<button data-forge="1">合成表</button></header>'+(this.inventory==='items'?'<div class="pocket-grid">'+run.items.map(i=>this.rune(i)).join('')+'</div>':'<div class="pet-list">'+pets+'</div>')+'</section></div>';
  }
  growth(j){
    const steps=Journal.milestones.map(n=>{
      const claimed=j.claimed.includes(n),eligible=n<=j.best&&!claimed;
      return '<li class="'+(claimed?'claimed':eligible?'available':'')+'"><small>'+n+' 戰</small><i>◆</i><button data-claim="'+n+'" '+(eligible?'':'disabled')+'><b>星砂 +'+Journal.rewardAt(n)+'</b><span>'+(claimed?'已領取':eligible?'領取':'待通關')+'</span></button></li>';
    }).join('');
    const cards=Object.entries(Journal.training).map(([key,d])=>{
      const lv=j.levels[key],cost=Journal.price(lv),full=lv>=5;
      const current=(key==='life'?30:0)+lv*d.step;
      return '<button class="upgrade" data-train="'+key+'" '+(full||cost>j.stars?'disabled':'')+'><small>Lv. '+lv+' / 5</small>'+FieldArt.canvas(d.icon)+'<b>'+d.name+'</b><em>'+current+(full?'':' → '+(current+d.step))+'</em><span>'+(full?'已滿級':cost+' 星砂')+'</span></button>';
    }).join('');
    const next=Journal.nextBoard(j),open=new Set([...Rift.starterCells,...j.board]);
    const board=Array.from({length:25},(_,n)=>{
      const cell=Rift.key(n%5,Math.floor(n/5));
      return '<i class="'+(open.has(cell)?'known':next?.cells.includes(cell)?'next':'')+'"></i>';
    }).join('');
    const talent='<section class="board-talent"><div class="talent-grid" aria-hidden="true">'+board+'</div><div><h2>背包擴格</h2><p>'+open.size+' / 25 格 · 永久解鎖</p></div><button data-board-talent="1" '+(!next||j.stars<next.cost?'disabled':'')+'>'+(next?'解鎖 '+next.cells.length+' 格<small>'+next.cost+' 星砂</small>':'已全數解鎖')+'</button></section>';
    return this.heading('growth','成長')+talent+'<div class="training-layout"><section class="milestones"><header><h2>封印里程</h2><span>最佳 '+j.best+' / 12</span></header><ol>'+steps+'</ol></section><section class="training-cards"><h2>能力訓練</h2><p>提升生命上限、主動攻擊傷害或開戰護盾。下場戰鬥生效。</p>'+this.stats(j)+'<div class="upgrade-row">'+cards+'</div></section></div>';
  }
  dungeons(j){
    const list=Journal.sites.map(s=>{
      const cleared=j.clears[s.id]||0,locked=j.best<s.unlock,done=cleared>=s.floors;
      const prize=s.id==='den'&&cleared===0?'雲羽靈 ＋ ':'';
      return '<article class="dungeon-card '+(locked?'sealed':'')+'">'+FieldArt.canvas('vista','data-site="'+s.id+'" data-region="'+Math.floor(s.unlock/4)+'"')+'<div class="dungeon-copy"><small>'+ (locked?'尚未開放':'進度 '+cleared+' / '+s.floors+' 層')+'</small><h2>'+s.name+'</h2><p>'+ (locked?'主線完成第 '+s.unlock+' 戰開放':done?'所有樓層已通過':prize+'星砂 × '+s.reward)+'</p><button data-site="'+s.id+'" '+(locked||done?'disabled':'')+'>'+(locked?'封印中':done?'已通關':'挑戰第 '+(cleared+1)+' 層　›')+'</button></div></article>';
    }).join('');
    return this.heading('cave','地下城')+'<div class="dungeon-list">'+list+'</div>';
  }
}
