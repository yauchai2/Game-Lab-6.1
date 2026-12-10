'use strict';
const Art=(()=>{
  const poly=(c,points,fill,stroke=null,width=1)=>{
    c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();
    if(fill){c.fillStyle=fill;c.fill();} if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
  };
  function line(c,pts,col,width=1){c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.strokeStyle=col;c.lineWidth=width;c.stroke();}
  function ellipse(c,x,y,rx,ry,col){c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=col;c.fill();}
  function crystal(c,x,y,s,col='#a8ce92'){
    c.save();c.translate(x,y);c.scale(s,s);
    poly(c,[[0,-28],[9,-14],[7,-1],[-2,4],[-9,-2],[-8,-17]],col,'#435148',1.5);
    poly(c,[[0,-28],[1,-9],[-2,4],[-9,-2],[-8,-17]],'#7d9e78');
    poly(c,[[0,-28],[9,-14],[1,-9]],'#dbe6b1');line(c,[[0,-25],[1,-9],[-2,3]],'#e9f3ce',1.2);c.restore();
  }
  function icon(canvas,id){
    const d=Rift.defs[id];if(!d)return;
    canvas.width=152;canvas.height=152;
    const c=canvas.getContext('2d');c.scale(1.52,1.52);c.lineJoin='round';c.lineCap='round';
    const p=(a,col,edge=true)=>poly(c,a,col,edge?'#202b27':null,2.4);
    const shine=(a,col)=>line(c,a,col,2);
    const color=d.color;ellipse(c,50,82,29,5,'#10171266');
    if(id==='fire'||id==='fist'){
      p([[12,83],[25,56],[20,57],[47,31],[43,42],[81,14],[73,34],[86,26],[68,57],[47,73],[53,61],[28,80],[33,69]],'#b76647');
      p([[20,78],[42,48],[38,52],[71,24],[60,47],[75,37],[56,60],[38,70],[43,58]],'#eaa566',false);
      p([[31,75],[53,46],[63,40],[54,56]],'#f8d69b',false);
      shine([[15,67],[27,48]],'#bb7f55');shine([[46,30],[53,23]],'#ecb890');
    }else if(['shield','mirror'].includes(id)){
      p([[50,13],[77,24],[77,52],[65,72],[49,84],[31,70],[22,50],[22,25]],'#536c71');
      p([[50,19],[71,29],[68,53],[58,68],[49,75],[35,63],[28,49],[28,29]],'#8aa7aa');
      p([[48,24],[65,32],[63,52],[56,64],[49,69]],'#5a777d',false);
      p([[49,29],[58,44],[50,58],[41,44]],'#c5d8cc');shine([[31,32],[31,46]],'#d6e0cb');
    }else if(['fissure','lava','bash'].includes(id)){
      p([[12,57],[48,36],[87,53],[86,66],[48,86],[12,70]],'#605c4d');
      p([[12,57],[48,36],[88,53],[49,74]],'#b6ab82');
      p([[23,56],[38,35],[45,28],[50,50],[40,62]],'#968c6e');
      p([[38,35],[45,28],[50,50],[42,55]],'#d2c398',false);
      p([[47,55],[56,28],[66,17],[73,46],[61,59]],'#b9ad85');
      p([[66,17],[73,46],[61,59],[60,36]],'#7e785e',false);
      const seam=id==='lava'?'#f0a56a':'#e9d69b';
      shine([[18,60],[34,64],[44,58],[52,64],[61,58],[76,55]],seam);
    }else if(id==='slash'){
      p([[25,67],[55,27],[80,13],[66,42],[40,69]],'#c9d3c8');
      p([[80,13],[40,69],[33,64]],'#829b96',false);p([[18,62],[25,56],[48,72],[44,78]],'#d7bd83');
      p([[25,67],[32,72],[18,87],[12,82]],'#938973');
    }else if(id==='frost'||id==='dodge'){
      p([[18,79],[44,42],[81,14],[63,51]],color);
      p([[81,14],[52,52],[18,79],[44,42]],'#dbe5cd',false);
      shine([[15,61],[37,34]],color);shine([[39,74],[66,49]],color);
    }else if(id==='fork'){
      p([[49,84],[24,63],[28,39],[46,20],[71,29],[79,54],[67,73]],'#587c60');
      p([[46,20],[71,29],[64,46],[41,48],[28,39]],'#afd4a5',false);
      p([[41,48],[64,46],[67,73],[49,84]],'#80aa85',false);
      line(c,[[49,67],[49,54],[38,42]],'#e7f0c8',4);line(c,[[49,54],[61,39]],'#e7f0c8',4);
    }else{
      p([[50,14],[76,39],[69,70],[49,84],[27,67],[22,41]],color);
      p([[50,14],[57,39],[39,52],[22,41]],'#d5e2c2',false);
      p([[39,52],[57,39],[69,70],[49,84]],'#69866d',false);
      c.font='bold 24px sans-serif';c.fillStyle='#24392a';c.textAlign='center';c.fillText(d.mark,50,61);
    }
  }
  const sprites={};
  for(const name of ['hero','beetle','bat','guardian']){
    const img=new Image();img.src='assets/'+name+'.webp';sprites[name]=img;
  }
  const actorPositions=[[394,508],[586,467],[727,504],[837,546]];
  function sprite(c,name,x,y,height,bob,flash,lean=0){
    const img=sprites[name];
    ellipse(c,x,y-1,height*.29,height*.064,'#252b2594');
    if(!img.complete||!img.naturalWidth)return;
    const w=height*img.naturalWidth/img.naturalHeight;
    c.save();c.translate(x,y+bob);c.rotate(lean);
    if(flash)c.filter='brightness(1.5) saturate(.75)';
    c.drawImage(img,-w/2,-height,w,height);c.restore();
  }
  function draw(canvas,time,run,battle){
    const level=run.level;
    if(canvas.width!==1800){canvas.width=1800;canvas.height=1013;}
    const c=canvas.getContext('2d');c.setTransform(1.25,0,0,1.25,0,0);
    c.clearRect(0,0,1440,811);
    const hits=battle?.hits||[];
    const flashed=pos=>hits.some(h=>h.pos===pos&&battle.tick-h.t<2);
    for(let n=0;n<15;n++){
      const x=(n*103+time*(4+n%4))%1450,y=330+95*Math.sin(n*13+time*.17);
      ellipse(c,x,y,1.3,1.3,'#fff0b69c');
    }
    if(battle)for(const w of battle.waves){
      const [x,y]=actorPositions[w.e.pos+1],pulse=(1+Math.sin(time*11))/2;
      ellipse(c,x,y,50+7*pulse,12+pulse*2,'#da7a366b');
      line(c,[[x-36,y],[x-19,y+3],[x-7,y-3],[x+12,y+2],[x+32,y-1]],'#ffe297',3);
    }
    const lunge=battle?.skills.some(s=>s.last>=0&&battle.tick-s.last<3&&['slash','bash','fist'].includes(s.id));
    sprite(c,'hero',394+(lunge?14:flashed(-1)?-5:0),508,164,Math.sin(time*2.7)*1.7,flashed(-1),lunge?.045:0);
    if(battle&&battle.tick-battle.lastWard<10){
      const age=(battle.tick-battle.lastWard)/10;
      c.save();c.globalAlpha=1-age;
      c.strokeStyle='#e3fab0';c.lineWidth=3;c.beginPath();
      c.ellipse(394,433,46+age*27,72+age*19,0,0,2*Math.PI);c.stroke();c.restore();
    }
    if(battle?.block>0)line(c,[[445,411],[455,430],[452,457],[441,475]],'#def1cbce',4);
    const units=battle?.enemies||Rift.encounter(run).units.map(([name,pos,hp])=>({name,pos,hp,max:hp}));
    for(const e of units.slice().sort((a,b)=>a.pos-b.pos)){
      if(e.hp<=0)continue;
      const [x,y]=actorPositions[e.pos+1],tiny=e.pos!==1;
      if(tiny){
        ellipse(c,x,y,18,5,'#253c326b');crystal(c,x,y-4,1.5);crystal(c,x+11,y,.8);
      }else sprite(c,['beetle','bat','guardian','guardian'][level],x,y,[114,112,162,178][level],Math.sin(time*2+1)*(level===1?5:1.3),flashed(e.pos));
      if(battle&&tiny){
        const w=38;
        c.fillStyle='#25372dcc';c.fillRect(x-w/2,y+10,w,4);
        c.fillStyle='#edc888';c.fillRect(x-w/2,y+10,w*e.hp/e.max,4);
        c.font='bold 12px monospace';c.textAlign='center';
        c.strokeStyle='#243229';c.lineWidth=3;c.strokeText(e.hp+'/'+e.max,x,y+31);c.fillStyle='white';c.fillText(e.hp+'/'+e.max,x,y+31);
      }
      if(e.charge!=null){
        c.fillStyle='#492c1ce6';c.fillRect(x-62,y-210,124,24);c.textAlign='center';c.font='bold 15px sans-serif';
        c.fillStyle='#ffdc9e';c.fillText('蓄力　'+((e.charge-battle.tick)/10).toFixed(1)+' s',x,y-193);
      }
    }
    for(const h of hits){
      const [x,y]=actorPositions[h.pos+1],age=battle.tick-h.t;
      if(age<2&&h.pos>=0){
        if(h.label==='火矢'||h.label==='霜針')line(c,[[448,433],[x-55,y-56],[x,y-48]],h.label==='火矢'?'#ffd295':'#c5e8ef',4);
        else line(c,[[x+22,y-76],[x+9,y-53],[x-25,y-36]],'#fff4cde6',3.5);
      }
      c.font='bold 26px Georgia,serif';c.textAlign='center';c.fillStyle=h.pos===-1?'#ffd6b3':'#fff0cd';c.strokeStyle='#394330';c.lineWidth=4;
      c.strokeText('−'+h.n,x+36,y-80-age*2);c.fillText('−'+h.n,x+36,y-80-age*2);
    }
  }
  return {draw,icon};
})();
