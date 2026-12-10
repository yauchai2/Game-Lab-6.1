'use strict';

// The opening formation exposes individual targets. Later encounters share a figure.
class CombatEffects {
  constructor(layer){
    this.layer=layer;
    this.pawns={hero:document.querySelector('#hero .pawn'),foe:document.querySelector('#intel .pawn')};
    this.reduced=matchMedia('(prefers-reduced-motion: reduce)');
    this.reactions=new Map();
  }
  clear(){
    this.layer.replaceChildren();
    for(const animation of this.reactions.values())animation.cancel();
    this.reactions.clear();
  }
  anchor(side,bounds){
    const hero=side==='hero',pawn=hero?this.pawns.hero:this.pawns.foe;
    const scale=bounds.width/this.layer.clientWidth;
    const token=!hero&&document.querySelector('#targetField:not([hidden]) [data-lane="'+side+'"]:not([hidden]) .target-token');
    if(token){
      const box=token.getBoundingClientRect();
      return {x:(box.left+box.width/2-bounds.left)/scale,y:(box.top+box.height/2-bounds.top)/scale,size:box.width/scale};
    }
    const parent=pawn.offsetParent.getBoundingClientRect();
    const size=pawn.offsetWidth,lane=hero?0:side-1;
    return {x:(parent.left-bounds.left)/scale+pawn.offsetLeft+size*(.5+lane*.30),
      y:(parent.top-bounds.top)/scale+pawn.offsetTop+size*(.5+lane*.11),size};
  }
  mark(type,point,frames,duration,delay=0,text=''){
    const node=document.createElement('span');
    node.className='fx fx-'+type;node.style.left=point.x+'px';node.style.top=point.y+'px';
    node.style.setProperty('--fx-size',Math.max(23,Math.min(88,point.size*.72))+'px');
    node.style.opacity='0';
    node.textContent=text;
    this.layer.append(node);
    // A manual time step can resolve several skills in the same frame.
    while(this.layer.childElementCount>72)this.layer.firstElementChild.remove();
    const animation=node.animate(frames,{duration,delay,easing:'ease-out',fill:'forwards'});
    animation.onfinish=()=>node.remove();
    return node;
  }
  react(node,frames,duration,delay=0){
    if(!node)return;
    this.reactions.get(node)?.cancel();
    const animation=node.animate(frames,{duration,delay,easing:'ease-out'});
    this.reactions.set(node,animation);
    animation.onfinish=()=>{if(this.reactions.get(node)===animation)this.reactions.delete(node);};
  }
  play(event,speed=1){
    const {kind,target,origin,damage,absorbed,evaded,guard,healed,broken}=event;
    const layer=this.layer,bounds=layer.getBoundingClientRect();
    if(!bounds.width||!layer.clientWidth)return;
    const to=this.anchor(target,bounds);
    const hero=target==='hero',enemyBlow=kind==='enemy'||kind==='heavy';
    const from=origin==='hero'||typeof origin==='number'?this.anchor(origin,bounds):null;
    const motion=!this.reduced.matches,pace=Math.sqrt(speed);
    const flying=['fire','frost','mirror','redirect'].includes(kind);
    const ground=['fissure','lava','wave','trap','set-trap'].includes(kind);
    const delay=motion&&flying?135/pace:0;
    const form=enemyBlow?(absorbed?'block':evaded&&!damage?'evade':kind==='heavy'?'burst':'claw'):
      ({slash:'slash',fire:'spark',frost:'shard',mirror:'shard',fissure:'crack',lava:'crack',wave:'wave',trap:'burst',
        'set-trap':'snare',shield:'block',guard:'block',bash:'burst',fist:'burst',interrupt:'break',redirect:'spark'})[kind];
    if(ground)to.y+=to.size*.25;
    if(motion&&from&&flying){
      const dx=from.x-to.x,dy=from.y-to.y,angle=Math.atan2(-dy,-dx)+'rad';
      this.mark('bolt-'+kind,to,[
        {transform:'translate('+dx+'px,'+dy+'px) rotate('+angle+') scaleX(.55)',opacity:.5},
        {transform:'translate(0,0) rotate('+angle+') scaleX(1)',opacity:1}
      ],delay);
    }
    if(motion&&from&&(enemyBlow||['slash','bash','fist'].includes(kind))){
      const distance=Math.min(18,to.size*.18)*(enemyBlow?-1:1);
      this.react(enemyBlow?this.pawns.foe:this.pawns.hero,[{translate:'0 0'},{translate:distance+'px -2px',offset:.32},{translate:'0 0'}],210/pace);
    }
    if(form&&motion){
      const tilt=form==='slash'?-30:form==='claw'?145:0;
      const start='rotate('+(tilt-12)+'deg) scale(.55)',end='rotate('+tilt+'deg) scale(1.16)';
      this.mark(form,to,[{transform:start,opacity:.15},{opacity:1,offset:.19},{transform:end,opacity:0}],(ground?420:290)/pace,delay);
    }
    if(!hero&&kind!=='set-trap'&&kind!=='fatigue'&&motion){
      this.react(document.querySelector('[data-intent="'+target+'"][data-kind=basic]'),
        [{outline:'2px solid #e7e4dc'},{outline:'2px solid transparent'}],280/pace,delay);
    }
    const words=[];
    if(guard)words.push('盾 +'+guard);
    if(absorbed)words.push((broken?'破盾 ':'吸收 ')+absorbed);
    if(evaded)words.push('閃避 '+evaded);
    if(damage)words.push((hero?'生命 ':'')+'−'+damage);
    if(healed)words.push('生命 +'+healed);
    if(kind==='interrupt')words.push('打斷');
    if(kind==='set-trap')words.push('埋伏');
    if(!words.length)return;
    // Use separate rows for simultaneous hits; recently created readouts
    // may still be on screen when the next simulation tick arrives.
    const side=hero?'hero':'foe';
    const used=new Set(Array.from(layer.querySelectorAll('[data-side="'+side+'"]'),n=>Number(n.dataset.row)));
    let row=0;while(row<4&&used.has(row))row++;
    const label={...to,x:Math.max(38,Math.min(layer.clientWidth-38,to.x)),y:Math.max(12,to.y-to.size*.12-row*15)};
    const frames=motion?[{opacity:1,transform:'translateY(5px)'},{opacity:1,offset:.70},{opacity:0,transform:'translateY(-13px)'}]:[{opacity:1},{opacity:1}];
    const n=this.mark('readout',label,frames,Math.max(420,700/pace),delay,words.join(' · '));
    n.dataset.side=side;n.dataset.row=row;
    if(hero)n.dataset.tone=damage?'hurt':healed?'heal':guard||absorbed?'shield':'evade';
  }
}
