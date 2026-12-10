'use strict';

const DebugPanel=(()=>{
  const phases={shop:'整備',battle:'戰鬥',won:'過關',lost:'落敗'};
  function markup(round,debug){
    const options=Rift.regions.flatMap((_,region)=>Rift.region({region,guided:true}).foes.map((foe,level)=>{
      const number=region*4+level+1;
      return '<option value="'+number+'"'+(round===number?' selected':'')+'>第 '+number+' 戰 · '+foe.name+'</option>';
    })).join('');
    return '<p id="debugSave"></p><dl id="debugStats"></dl>'+
      '<details id="debugTiming"><summary>技能時序與寶石連接</summary><ul></ul></details>'+
      '<details id="debugEvents" hidden><summary>最近戰鬥事件</summary><ol></ol></details>'+
      '<div class="debug-scene"><label for="debugRound">測試關卡</label><div><select id="debugRound">'+options+'</select>'+
      '<button id="debugJump">'+(debug?'載入指定戰':'另開測試')+'</button></div></div>'+
      (debug?'<div class="debug-actions"><button id="debugGold">加 10 金</button><button id="debugRefill">補滿生命及靈火</button><button id="debugStep">前進 0.1 秒</button></div>':'');
  }
  function update(panel,{run,battle,storage,onHome,debug,practice}){
    const enc=Rift.encounter(run);
    const slots=run.items.reduce((n,i)=>n+(i.x==null?0:Rift.geometry(i.id,i.rot).cells.length),0);
    const scene=run.challenge?'地下城 · 第 '+run.challenge.floor+' 層':run.rangerTrial?'留步試演':run.watchTrial?'候勢試演':'第 '+((run.region??0)*4+run.level+1)+' 戰';
    const status=battle?.done?'戰鬥結束':onHome?'營地':practice?'試演中':phases[run.phase];
    panel.querySelector('#debugSave').textContent=storage;
    const stats=[
      ['場景',scene+' · '+enc.name],['狀態',status+(battle?' · '+Opening.seconds(battle.tick):'')],
      ['生命',(battle?.hp??run.hp)+' / '+(run.maxHP||30)],['護盾',(battle?.block??Rift.openingShield(run))+' / '+Rift.shieldLimit],
      ['金幣',run.gold],['靈火',(battle?.energy??run.energy??5)+' / 5'],
      ['技能盤',slots+' / '+run.open.length+' 格'],['備用欄',Rift.reserveCount(run)+' / '+Rift.reserveLimit]
    ];
    panel.querySelector('#debugStats').replaceChildren(...stats.map(([label,value])=>{
      const group=document.createElement('div'),term=document.createElement('dt'),description=document.createElement('dd');
      term.textContent=label;description.textContent=value;group.append(term,description);return group;
    }));
    const skills=battle?.skills??Battle.prepareSkills(run);
    panel.querySelector('#debugTiming ul').innerHTML=skills.map(s=>{
      const d=Rift.defs[s.id],gems=s.gems.map(id=>Rift.defs[id].name).join('、');
      const clock=battle?(s.next===Infinity?'已施放':'下次剩 '+Opening.seconds(Math.max(0,s.next-battle.tick))):
        '首發 '+Opening.seconds(s.first)+(d.cd?' · CD '+Opening.seconds(d.cd):' · 每戰一次');
      return '<li><b>'+Opening.coord(s.anchor%5,Math.floor(s.anchor/5))+' · '+Rift.ranks[s.rank]+d.name+'</b><span>'+clock+(gems?' · '+gems:'')+'</span></li>';
    }).join('')||'<li>技能盤沒有主動技能。</li>';
    panel.querySelector('#debugEvents').hidden=!battle;
    const events=battle?.log.slice(-6)??[];
    const list=panel.querySelector('#debugEvents ol');
    list.replaceChildren(...events.map(({t,text})=>{
      const entry=document.createElement('li');
      entry.textContent=Opening.seconds(t)+' · '+text;
      return entry;
    }));
    if(debug){
      panel.querySelector('#debugGold').disabled=run.phase!=='shop';
      panel.querySelector('#debugRefill').disabled=run.phase!=='shop';
      panel.querySelector('#debugStep').disabled=!battle||battle.done||onHome;
    }
  }
  return {markup,update};
})();
