'use strict';
const Opening=(()=>{
  const seconds=tick=>(tick/10).toFixed(1)+' 秒';
  const coord=(x,y)=>String.fromCharCode(65+x)+(y+1);
  function layout(run){
    const fire=run.items.find(i=>i.id==='fire'&&i.x!=null);
    const fork=run.items.find(i=>i.id==='fork');
    const linked=!!fire&&Rift.links(run).get(fire.uid).some(g=>g.id==='fork');
    let socket=null;
    if(fire&&fork){
      const [a,b,dir]=Rift.geometry(fire.id,fire.rot).ports[0],[dx,dy]=Rift.dirs[dir];
      const x=fire.x+a+dx,y=fire.y+b+dy,rot=(dir+3)%4;
      if(Rift.fits(run,fork,x,y,rot))socket={x,y,rot};
    }
    return {fire,fork,linked,socket};
  }
  function preview(run,layoutInfo){
    const {fire,linked}=layoutInfo;
    const enemies=Rift.encounter(run).units.map(([name,pos,hp,first,cd,hit])=>({name,pos,hp,first,hit}));
    const shot=fire?Battle.projectile(enemies,enemies[0],Rift.strength('fire',fire.rank,run.power),linked):{targets:[],damage:0};
    return {enemies,...shot};
  }
  function change(run){
    const {fork,linked,socket}=layout(run);
    if(!fork||(!linked&&!socket))return false;
    if(linked&&Rift.reserveCount(run)>=Rift.reserveLimit)return false;
    Object.assign(fork,linked?{x:null,y:null}:socket);
    return true;
  }
  function keyEvent(run,battle){
    const enemy=battle.enemies.find(e=>e.pos===(run.level===0?0:1));
    const index=run.level===0?0:1,hit=enemy.firstHits[index];
    const due=enemy.first+index*enemy.cd,ordinal=index===0?'第一':'第二';
    if(hit)return seconds(hit.tick)+'，'+enemy.name+'發動'+ordinal+'次撞擊，'+(hit.lost?'扣了 '+hit.lost+' 生命。':'這一下沒有扣血。');
    const death=enemy.defeat;
    if(death&&death.tick<=due)return seconds(death.tick)+'，'+death.label+'擊破'+enemy.name+'，攔下原定 '+seconds(due)+'的'+ordinal+'次撞擊。';
    return enemy.name+'在這場戰鬥出手 '+enemy.firstHits.length+' 次。';
  }
  return {layout,preview,change,keyEvent,coord,seconds};
})();

class OpeningView{
  constructor(inspect){
    this.field=document.getElementById('targetField');
    this.lesson=document.getElementById('openingLesson');
    this.slots=Array.from({length:3},(_,pos)=>{
      const button=document.createElement('button');
      button.className='aim-target';button.dataset.lane=pos;
      button.style.gridColumn=String(pos+1);
      button.innerHTML='<i class="target-token" aria-hidden="true"></i><b></b><small></small>';
      button.onclick=()=>inspect(pos);
      this.field.querySelector('.aim-ranks').append(button);
      return button;
    });
  }
  show(run,battle,projected=false){
    const active=Rift.opening(run);
    this.field.hidden=!active;this.lesson.hidden=!active||!!battle;
    if(!active)return;
    const info=Opening.layout(run),model=Opening.preview(run,info);
    const foes=battle?.enemies??model.enemies;
    const verb=info.linked?'分射':'直射';
    const caption=this.field.querySelector('.aim-caption');
    const title=battle?Rift.encounter(run).name:info.fire?
      '火矢'+verb+'　·　'+model.targets.length+' 個目標　·　每支 '+model.damage:'火矢尚未上盤';
    if(caption.textContent!==title)caption.textContent=title;
    for(const [pos,slot] of this.slots.entries()){
      const foe=foes.find(e=>e.pos===pos);
      const aimed=!battle&&model.targets.some(e=>e.pos===pos);
      this.field.classList.toggle('aim-'+pos,aimed);
      slot.hidden=!foe;if(!foe)continue;
      slot.dataset.token=run.level===1?'beetle':pos===1?'bat':'shard';
      slot.classList.toggle('aimed',aimed);slot.classList.toggle('defeated',foe.hp===0);
      slot.querySelector('b').textContent=foe.name;
      slot.querySelector('small').textContent=foe.hp===0?'已擊破':foe.hp+' 血'+(aimed?' · −'+Math.min(foe.hp,model.damage):'');
      slot.setAttribute('aria-label',foe.name+'，'+slot.querySelector('small').textContent+'，查看招式');
    }
    this.field.querySelector('.aim-paths').hidden=!!battle||!info.fire;
    if(battle||projected)return;
    const at=info.socket&&Opening.coord(info.socket.x,info.socket.y);
    this.lesson.querySelector('h2').textContent=run.level===0?'地窟蝠群':'晶甲蟲';
    this.lesson.querySelector('p').textContent=run.level===0?
      (info.linked?'分岔已接通。看看哪一側的晶屑會先中箭。':at?'把備用欄的分岔放到 '+at+'，看看火矢會射向誰。':'讓火矢的接口朝向一個空格，即可接上分岔。'):
      '這次只有一隻甲蟲。看看箭會落在哪裏，再決定要不要保留分岔。';
    const toggle=document.getElementById('forkAction');
    toggle.textContent=info.linked?'拆下分岔':at?'接上分岔 · '+at:'接上分岔';
    toggle.disabled=!info.fork||(info.linked?Rift.reserveCount(run)>=Rift.reserveLimit:!at);
  }
}
