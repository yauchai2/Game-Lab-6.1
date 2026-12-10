'use strict';

// Both configurations use the same chapter encounter, item ranks and combat engine.
class WatchTrial {
  constructor(){
    this.round=6;
    this.connected=false;
    this.results=new Map();
  }
  loadout(){
    const run=Rift.fresh();
    const rune=(uid,id,rank,x,y)=>({uid,id,rank,x,y,rot:0,resale:0,locked:false});
    return {...run,watchTrial:true,region:1,level:this.round-5,energy:0,open:[...run.open,'3,0'],nextId:5,
      items:[rune(1,'bash',1,0,0),rune(2,'slash',0,0,1),rune(3,'shield',0,1,1),
        rune(4,'watch',1,this.connected?3:null,this.connected?0:null)]};
  }
  record(run,battle){
    const bash=battle.skills.find(s=>s.id==='bash');
    const key=(run.level+5)+'/'+bash.gems.includes('watch');
    this.results.set(key,{hp:battle.hp,time:battle.tick/10,first:bash.firstCast/10,
      interrupts:battle.stats.get(bash.uid).interrupts||0});
  }
  render(container,launch){
    container.innerHTML='<div class="trial-rounds" role="group" aria-label="選擇遭遇">'+[6,7].map(n=>
      '<button data-round="'+n+'" aria-pressed="'+(n===this.round)+'">第 '+n+' 戰<b>'+Rift.regions[1].foes[n-5].name+'</b></button>').join('')+'</div>'+
      '<div class="trial-board" role="group" aria-label="試演技能盤"><span class="trial-bash">震擊</span><button id="trialSocket" aria-pressed="'+this.connected+'">'+(this.connected?'候勢<small>點擊拆下</small>':'＋<small>接上候勢</small>')+'</button><span>輕斬</span><span class="trial-shield">架盾</span></div>'+
      '<p>震擊在 2.5 秒就緒。接上候勢可等敵人蓄力，最多等 2 秒。每場以 30 生命開始。</p>'+
      '<button id="launchTrial" class="primary">開始試演</button><div class="trial-scores"></div>';
    const score=container.querySelector('.trial-scores');
    const rows=[false,true].map(connected=>{
      const r=this.results.get(this.round+'/'+connected);
      return '<tr><th scope="row">'+(connected?'接上':'拆下')+'</th>'+(r?
        '<td>'+r.first.toFixed(1)+' s</td><td>'+r.interrupts+'</td><td>'+r.hp+'</td><td>'+r.time.toFixed(1)+' s</td>':'<td colspan="4">待試演</td>')+'</tr>';
    });
    score.innerHTML='<table><caption>第 '+this.round+' 戰試演紀錄</caption><thead><tr><th>候勢</th><th>震擊首發</th><th>打斷</th><th>剩餘生命</th><th>用時</th></tr></thead><tbody>'+rows.join('')+'</tbody></table>';
    for(const b of container.querySelectorAll('[data-round]'))b.onclick=()=>{
      this.round=Number(b.dataset.round);this.render(container,launch);
      container.querySelector('[data-round="'+this.round+'"]').focus({preventScroll:true});
    };
    container.querySelector('#trialSocket').onclick=()=>{
      this.connected=!this.connected;this.render(container,launch);
      container.querySelector('#trialSocket').focus({preventScroll:true});
    };
    container.querySelector('#launchTrial').onclick=()=>launch(this.loadout());
  }
}
