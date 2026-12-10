'use strict';

const ForgeStudy=(()=>{
  function readBoard(s,pieces){
    const links=Rift.links(s),fight=new Battle(s);
    while(!fight.done)fight.step();
    const cells=pieces.reduce((n,i)=>n+(i.x==null?0:Rift.geometry(i.id,i.rot).cells.length),0);
    const counts=pieces.map(i=>fight.stats.get(i.uid)?.casts||0);
    const casts=counts.reduce((n,count)=>n+count,0);
    const used=s.items.reduce((n,i)=>n+(i.x==null?0:Rift.geometry(i.id,i.rot).cells.length),0);
    const gems=pieces.flatMap(i=>links.get(i.uid)||[]);
    return {state:s,pieces,cells,used,casts,counts,gems,duration:fight.tick};
  }
  function compare(run,pair){
    const shop=pair.slot!=null,price=shop?run.shop[pair.slot].price:0;
    const draft=()=>({...run,gold:Math.max(run.gold,price),items:run.items.slice(),shop:run.shop.slice()});
    const separate=draft(),combined=draft();
    const a=separate.items.find(i=>i.uid===pair.a.uid);
    const b=shop?Rift.buy(separate,pair.slot):separate.items.find(i=>i.uid===pair.b.uid);
    const out=shop?Rift.buyMerged(combined,pair.slot,pair.a.uid):Rift.merge(combined,pair.a.uid,pair.b.uid);
    return {price,keep:a&&b?readBoard(separate,[a,b]):null,merge:out?readBoard(combined,[out]):null};
  }
  function firePair(run){
    if(!Rift.gateRound(run)||run.level!==2||run.phase!=='shop')return null;
    const ordinary=c=>c.id==='fire'&&c.rank===1;
    const owned=Rift.combinations(run).find(ordinary);
    if(owned)return owned;
    const slot=run.shop.findIndex(o=>o?.id==='fire'&&o.rank===0);
    return slot<0?null:Rift.shopPairs(run,slot).find(ordinary);
  }
  function boardMap({state,pieces}){
    const cells=state.open.map(key=>key.split(',').map(Number));
    const w=1+Math.max(...cells.map(c=>c[0])),h=1+Math.max(...cells.map(c=>c[1]));
    let tiles='';
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const key=Rift.key(x,y),i=state.items.find(i=>Rift.occupies(i,x,y));
      const n=i?pieces.findIndex(p=>p.uid===i.uid):-1;
      const mark=i?Rift.defs[i.id].mark:'';
      tiles+='<span class="'+(!state.open.includes(key)?'closed':n>=0?'material material-'+n:i?'occupied':'')+'" title="'+Opening.coord(x,y)+(i?' '+Rift.defs[i.id].name:'')+'">'+mark+'</span>';
    }
    return '<div class="study-board" style="--columns:'+w+'" aria-hidden="true">'+tiles+'</div>';
  }
  function card(title,view){
    if(!view)return '<section><h3>'+title+'</h3><p>技能盤和備用欄都沒有空間。</p></section>';
    const {pieces,cells,used,casts,counts,gems,duration,state}=view;
    const locations=pieces.map(i=>Rift.ranks[i.rank]+Rift.defs[i.id].name+' · '+(i.x==null?'備用欄':Opening.coord(i.x,i.y))).join('<br>');
    const timing=pieces.filter(i=>i.x!=null).map(i=>Rift.defs[i.id]);
    const sameClock=timing.length&&timing.every(d=>d.first===timing[0].first&&d.cd===timing[0].cd);
    const clock=sameClock?'首發 '+(timing[0].first/10)+' 秒'+(timing[0].cd?' · CD '+(timing[0].cd/10)+' 秒':' · 每戰一次'):'';
    const sockets=gems.map(g=>Rift.defs[g.id].name).join('、')||'無';
    const power=pieces.every(i=>i.id==='fire')?'<small>每枚基礎傷害 '+pieces.map(i=>Rift.strength(i.id,i.rank,state.power)).join('、')+'</small>':'';
    return '<section><h3>'+title+'</h3>'+boardMap(view)+'<strong>佔 '+cells+' 格</strong><small>全盤 '+used+' / '+state.open.length+' 格</small><p>'+locations+'</p>'+
      '<strong>施放 '+casts+' 次</strong><small>'+(counts.length>1?counts.join(' ＋ ')+' 次 · ':'')+'戰鬥 '+Opening.seconds(duration)+'</small>'+power+
      (clock?'<small>'+clock+'</small>':'')+'<small>接通寶石 · '+sockets+'</small></section>';
  }
  function markup(run,comparison){
    const {keep,merge}=comparison;
    const lost=keep&&merge?keep.gems.filter(g=>!merge.gems.some(after=>after.uid===g.uid)):[];
    return '<p class="study-note">以目前整盤試算對戰'+Rift.encounter(run).name+'，全程不按護身。下列次數只計算標色的技能。</p>'+
      '<div class="study-columns">'+card('保留兩枚',keep)+card('合成一枚',merge)+'</div>'+
      (lost.length?'<p class="study-links">合成後會斷開'+lost.map(g=>Rift.defs[g.id].name+'（'+Opening.coord(g.x,g.y)+'）').join('、')+'。</p>':'');
  }
  function threat(run){
    const [chief,side]=Rift.encounter(run).units;
    return (side?Opening.seconds(side[3])+' '+side[0]+' '+side[5]+' 傷　／　':'')+
      Opening.seconds(chief[6]+chief[7])+' 重擊 '+chief[9];
  }
  function keyEvent(battle){
    const event=battle.firstHeavyEvent;
    if(event){
      const when=Opening.seconds(event.tick)+'，';
      if(event.interrupt)return when+event.interrupt+'打斷'+event.name+'的重擊。';
      if(event.redirect)return when+event.name+'的重擊轉向'+event.redirect+'。';
      return when+event.name+'重擊，'+(event.evaded?'閃避 '+event.evaded+'，':'')+(event.absorbed?'護盾吸收 '+event.absorbed+'，':'')+'生命扣 '+event.lost+'。';
    }
    const chief=battle.enemies[0];
    if(chief.defeat)return Opening.seconds(chief.defeat.tick)+'，'+chief.defeat.label+'擊破'+chief.name+'，首記重擊未能出手。';
    return Opening.seconds(battle.tick)+'，生命耗盡時，'+chief.name+'仍有 '+chief.hp+' 生命。';
  }
  return {compare,firePair,markup,threat,keyEvent};
})();
