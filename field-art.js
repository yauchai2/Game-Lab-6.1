'use strict';
// Small, resolution-independent illustrations drawn with the same inks as the game board.
const FieldArt=(()=>{
  const navy='#243d50',cream='#fff3d8',gold='#f2bd55',grass='#53966d',teal='#337975';
  function path(c,shape,fill,stroke,width=2){
    const p=new Path2D(shape);
    if(fill){c.fillStyle=fill;c.fill(p);}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.lineJoin='round';c.lineCap='round';c.stroke(p);}
  }
  function oval(c,x,y,rx,ry,fill){
    c.fillStyle=fill;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill();
  }
  function local(c,x,y,scale,fn){
    c.save();c.translate(x,y);c.scale(scale,scale);fn(c);c.restore();
  }
  function icon(c,key){
    const paint=(p,f,s=navy,w=2.2)=>path(c,p,f,s,w);
    if(key==='map'){
      paint('M5 11L16 6 28 10 41 5V35L29 40 16 35 5 40Z','#fbdda1');
      paint('M16 7V34M28 11V38',null,'#ac8057',1.6);
      paint('M10 27Q18 14 23 22T35 15',null,teal,2);oval(c,35,14,3,3,'#ca6844');
    }else if(key==='bag'){
      paint('M15 13V9Q16 3 23 4Q30 4 30 12',null,navy,3);
      paint('M9 14Q21 10 35 13L40 23 38 37Q27 43 8 37L6 23Z','#be7950');
      paint('M8 15Q23 10 36 14L34 24Q22 30 9 22Z','#ecb56a');
      paint('M20 23H26V30H20Z',gold);paint('M11 30L12 35M33 29L33 34',null,'#8b523f',1.8);
    }else if(key==='gate'||key==='tower'){
      paint('M5 38V15L10 11V7H15V12H20V6H25V12H31V6H36V12L41 16V38Z','#a2c2aa');
      paint('M16 38V26Q16 14 23 13Q31 17 31 26V38Z',navy);
      paint('M5 38H41L38 42H7Z','#d6b480');paint('M8 18L14 17M32 22H38M8 29H12',null,teal,1.8);
    }else if(key==='growth'){
      paint('M5 11Q15 6 23 13Q31 7 41 11V36Q33 34 23 40Q13 34 5 36Z','#fff0cc');
      paint('M23 14V38M9 17L17 18M9 23L17 24',null,'#9a805c',1.6);
      paint('M27 28Q29 12 40 12Q41 24 27 28Z','#73a774');paint('M28 28L36 18',null,teal,1.5);
    }else if(key==='cave'){
      paint('M3 37L8 21 15 19 19 9 29 6 36 16 41 21 44 38Z','#769d99');
      paint('M12 38L15 25 23 17 30 21 33 37Z',navy);
      paint('M16 39L21 26 27 24 26 31 32 39Z','#e6b579',null);
      paint('M7 23L15 23 20 13 28 10',null,'#b0c9a7',2.4);
    }else if(key==='compass'){
      oval(c,23,23,19,19,navy);oval(c,23,23,15.5,15.5,cream);
      paint('M32 10L25 26 14 36 20 21Z',teal);paint('M32 10L25 26 20 21Z','#eb9c56',null);
      oval(c,23,23,2.5,2.5,navy);
    }else if(key==='heart')paint('M23 39Q0 24 6 13Q13 3 23 15Q32 3 40 13Q46 24 23 39Z','#df826d');
    else if(key==='blade'){
      paint('M11 34L29 10 38 6 36 17 16 37Z','#acced0');paint('M8 27L22 38M12 34L6 41',null,'#94633c',4);
    }else if(key==='shield'){
      paint('M7 12L23 6 39 12 36 28Q31 35 23 40Q14 37 10 29Z',teal);paint('M23 11L33 15 31 26 23 34Z','#a3c9a1',null);
    }else if(key==='star'){
      paint('M23 3L28 16 41 22 29 28 23 43 17 29 4 23 17 17Z',gold);paint('M23 10L24 22 34 23 23 25Z',cream,null);
    }else if(key==='seal'){
      paint('M23 3L40 13V31L23 41 6 31V13Z',teal);paint('M23 10L32 22 23 34 14 22Z',gold);oval(c,23,22,3,3,cream);
    }
  }
  function traveler(c){
    const draw=(d,f,s=navy,w=1.8)=>path(c,d,f,s,w);
    oval(c,0,3,35,6,'#334d5038');
    // Boots and the two folds of the traveling cloak.
    draw('M-18 -32L-5 -31 -7 -5 -17 -4 -23 -8Z','#4a5155');
    draw('M3 -30L16 -32 18 -9 13 -4 4 -6Z','#455363');
    draw('M-20 -10L-7 -9 -7 -2Q-18 3 -26 -2Q-28 -6 -20 -10Z','#875537');
    draw('M4 -11L16 -11Q28 -6 24 -1L5 -1Z','#9c6743');
    draw('M-18 -61Q0 -68 15 -57L26 -30 14 -23 -4 -26 -21 -21 -27 -27Z','#215f68');
    draw('M-8 -59L2 -61 10 -27 -2 -27Z','#4b9990',null);
    draw('M-23 -51Q-36 -49 -31 -33L-24 -32 -18 -47Z','#d9a15b');
    draw('M-22 -64Q-14 -70 5 -65L20 -56 13 -45 2 -48 -6 -43Z','#e79a49');
    draw('M-11 -57L-29 -49 -41 -51 -32 -58 -20 -62Z','#efb454');
    draw('M-21 -84Q-15 -102 7 -96Q25 -94 22 -73Q20 -59 4 -57Q-16 -55 -22 -69Z','#f6c393');
    draw('M-24 -72Q-31 -87 -19 -99Q-10 -111 6 -108Q16 -108 23 -100L35 -95 23 -90Q11 -94 1 -87L-9 -89 -10 -79 -18 -78 -16 -67Z','#285f70');
    draw('M-22 -94Q-12 -107 6 -105L19 -101 6 -100 -4 -96Z','#528e91',null);
    draw('M-17 -99Q-29 -112 -27 -124Q-15 -122 -11 -111L-9 -103Z','#ecc05d');
    draw('M-26 -119L-16 -105',null,'#b37842',1.4);
    draw('M-11 -86Q-1 -95 15 -92L23 -89 18 -85 7 -86 0 -80 -1 -85 -9 -77Z','#654638',null);
    oval(c,3,-76,2.7,4.1,navy);oval(c,16,-77,2.5,3.8,navy);
    oval(c,-3,-71,4,1.8,'#e59a7a');draw('M7 -66Q10 -65 12 -68',null,'#965e46',1.25);
    draw('M14 -48L31 -53 43 -47 41 -29Q35 -18 25 -16Q14 -20 13 -31Z','#ebc27b');
    draw('M18 -45L31 -49 38 -45 36 -31Q32 -24 26 -22Q19 -25 18 -33Z','#317d82');
    draw('M29 -41L33 -35 28 -28 24 -34Z','#e7c47b',null);
  }
  function pet(c,cloud=false){
    oval(c,0,2,18,4,'#425e503b');
    path(c,'M-16 -8Q-21 -19 -10 -25L-11 -34Q-3 -34 1 -26Q14 -27 18 -13Q22 2 6 2L-5 2Q-15 2 -16 -8Z',cloud?'#89bfcd':'#7db994',navy,1.6);
    oval(c,4,-13,11,8,'#fff0cb');oval(c,0,-15,1.6,2.2,navy);oval(c,9,-15,1.6,2.2,navy);
    path(c,'M-9 -26Q-18 -43 -25 -39Q-22 -27 -9 -26Z',cloud?'#d9ece4':'#427e59',navy,1.2);
  }
  function monster(c,level){
    const draw=(shape,fill)=>path(c,shape,fill,navy,1.8);
    oval(c,0,2,38,6,'#32484b36');
    if(level===1){
      draw('M-9 -42Q-27 -67 -51 -64L-44 -29Q-39 -39 -32 -34L-24 -23Q-23 -35 -13 -24ZM7 -42Q27 -68 48 -63L45 -30Q39 -38 32 -34L23 -22Q18 -35 10 -25Z','#667e9b');
      path(c,'M-43 -57L-24 -40 -18 -28M41 -56L24 -40 19 -28',null,'#a0b8c1',2);
      draw('M-21 -48L-18 -70 -6 -54Q0 -57 8 -53L22 -66 20 -43Q30 -15 5 -9Q-22 -9 -21 -35Z','#617c8b');
      oval(c,-5,-34,12,10,'#f1d7a4');oval(c,-10,-37,2.4,3,navy);oval(c,1,-37,2.4,3,navy);
    }else if(level>=2){
      draw('M-27 -42L-12 -43 -13 -10 -21 -2 -36 -4Z','#657e74');
      draw('M7 -41L24 -43 32 -12 30 -3 15 -2 8 -13Z','#7d9279');
      draw('M-35 -61L-18 -76 16 -74 35 -55 30 -31 7 -20 -22 -26Z','#93a58a');
      draw('M-29 -72L-25 -89 -11 -86 -1 -102 8 -88 28 -91 30 -71 19 -58 -14 -54Z','#b1baa0');
      draw('M-26 -62L3 -68 20 -65 8 -55 -22 -48Z','#43696d');
      path(c,'M-19 -57L-9 -59M3 -61L11 -62',null,'#ffda86',3);
      draw('M-29 -55L-38 -59 -47 -40 -42 -28 -32 -30 -23 -45Z','#7e9987');
      draw('M30 -58L42 -51 47 -29 35 -23 24 -36Z','#8c9f83');
      path(c,'M-6 -45L2 -53 10 -45 2 -35Z','#e7c56d',teal,1.5);
    }else{
      draw('M-30 -26L-39 -8 -32 -4 -19 -16 -12 -17 -17 -4 -7 -1 4 -13 18 -14 17 -3 28 -4 33 -20Z','#527873');
      draw('M-39 -27Q-40 -55 -24 -68Q-8 -85 14 -67Q36 -61 40 -34L30 -20 4 -14 -24 -16Z','#87a474');
      draw('M-33 -42Q-34 -58 -22 -68Q-10 -80 6 -70Q-12 -63 -16 -41Z','#b8c885');
      draw('M-33 -36Q-26 -43 -10 -40L-2 -31 -11 -20 -31 -20 -39 -27Z','#496c6d');
      oval(c,-30,-31,3,4,'#ffdd81');oval(c,-14,-32,3,4,'#ffdd81');
      path(c,'M-9 -69L-3 -82 6 -76 4 -68Z','#a3d8cb',teal,1.5);
    }
  }
  function pine(c,x,y,size,color){
    local(c,x,y,size,g=>path(g,'M0 -55L10 -35 6 -36 16 -21 10 -22 20 -6 4 -8 4 0 -3 0 -3 -8 -19 -5 -10 -22 -15 -20 -5 -36 -10 -34Z',color));
  }
  function gate(c,variant){
    if(variant==='grove'){
      path(c,'M-24 0Q-11 -17 -11 -63L-35 -87 -32 -93 -8 -78 -5 -116 5 -117 8 -83 39 -105 41 -98 12 -66Q11 -21 29 0Z','#775c49');
      for(const [x,y,r] of [[-33,-99,24],[28,-113,27],[-3,-129,25],[44,-93,19],[-51,-83,19]])oval(c,x,y,r,r*.83,'#78ab89');
      for(const [x,y] of [[-27,-111],[22,-121],[-1,-139],[41,-99]])oval(c,x,y,9,5,'#c7d6a0');
      return;
    }
    if(variant==='den'){
      path(c,'M-73 0L-67 -37 -48 -46 -41 -72 -11 -88 14 -84 30 -64 49 -56 65 -25 71 0Z','#739b92','#516f66',2);
      path(c,'M-72 -2L-50 -24 -43 -47 -20 -73 -2 -81 16 -63 32 -56 -5 -53 -33 -19 -36 0Z','#a9bb92');
      path(c,'M-31 0L-22 -38 -6 -50 13 -45 28 -23 32 0Z','#2b5356');
      for(const [x,y] of [[-46,-25],[44,-13],[51,-20]])path(c,'M'+x+' '+y+'l-4 -11 5 -6 6 10 -3 8Z','#efc572');
      return;
    }
    const tower=variant==='tower'||variant==='keep';
    if(variant==='keep'){
      for(const x of [-63,51])local(c,x,-7,.78,g=>{
        path(g,'M-22 0L-18 -121 -24 -125 -24 -141 -16 -141 -16 -135 -6 -135 -6 -143 3 -143 3 -135 12 -135 12 -142 20 -142 20 -124 15 -120 20 0Z','#8daca0','#637d74',2);
        path(g,'M-7 -100Q-3 -111 1 -100V-84H-7Z','#496776');
      });
    }
    if(tower){
      path(c,'M-32 -61L-29 -155 -39 -158 -39 -178 -28 -178 -27 -170 -15 -170 -15 -182 -4 -182 -4 -171 8 -171 9 -182 20 -182 20 -170 33 -170 33 -178 42 -177 40 -156 31 -153 37 -63Z','#aebbb0','#687c78',2);
      path(c,'M-4 -126Q1 -141 8 -128L8 -111 -4 -111Z','#486574');
    }
    path(c,'M-72 0L-66 -70Q-63 -114 -19 -129L8 -132Q49 -119 60 -85L70 -1Z','#788e89','#526d69',2);
    path(c,'M-65 -1L-63 -68Q-56 -109 -20 -123L6 -126Q41 -116 53 -86L60 0Z','#c3c8ac');
    path(c,'M-32 0L-32 -55Q-32 -79 -4 -95Q22 -82 24 -55L27 0Z','#294b55');
    path(c,'M-31 0L-30 -57Q-24 -79 -4 -90L2 -84Q-18 -67 -18 -45L-17 0Z','#547575');
    const seams=['M-62 -34L-33 -33M26 -32L61 -35','M-59 -61L-33 -57M25 -58L57 -62','M-47 -92L-25 -77M16 -78L42 -98','M-40 -113L-16 -86M7 -91L18 -119','M-17 -122L-8 -98M-45 -32L-46 -10M38 -60L40 -34'];
    seams.forEach(d=>path(c,d,null,'#93a18d',2));
    path(c,'M-65 -71Q-59 -116 -19 -131L5 -134 24 -126 18 -118 9 -122 -1 -116 -17 -121 -26 -111 -37 -112 -47 -95 -51 -83 -57 -83 -60 -65Z','#759568');
    path(c,'M-11 -107L-2 -118 8 -109 -2 -97Z','#edc16a','#7f856b',1.5);
    const y=tower?-180:-125;
    path(c,'M19 '+y+'v-34',null,'#735f49',2.3);
    path(c,'M20 '+(y-32)+'q15 -5 34 0l-8 5 8 6q-17 -5 -34 1Z',tower?'#427f94':'#ce784e');
  }
  const skies=['#86caf2','#bfded5','#dfd9b7'];
  function landscape(c,w,h,variant,withHero,region=0,cloud=false){
    const small=!withHero,wide=w/h>1.45;
    const grad=c.createLinearGradient(0,0,0,h);grad.addColorStop(0,skies[region%3]);grad.addColorStop(.65,'#d4eee1');grad.addColorStop(1,'#f9e5b9');c.fillStyle=grad;c.fillRect(0,0,w,h);
    let seed=8263;
    const rand=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
    const hill=(level,color,height,count)=>{
      let d='M0 '+h;
      for(let i=0;i<=count;i++)d+='L'+(i*w/count)+' '+(h*(level-height*rand()));
      path(c,d+'L'+w+' '+h+'Z',color);
    };
    const unit=Math.min(w/430,h/355),sunX=w*(wide?.81:.77);
    oval(c,sunX,h*.20,27*unit,27*unit,'#ffedb4');
    for(let i=0;i<9;i++){
      const x=rand()*w,y=(.08+rand()*.31)*h,len=(20+rand()*48)*unit;
      oval(c,x,y,len,4*unit,'#f5f4dd');oval(c,x+len*.22,y-3*unit,len*.39,5*unit,'#f5f4dd');
    }
    hill(.55,'#aacfc1',.18,16);hill(.64,'#7eb4a4',.18,20);hill(.72,'#599888',.12,17);
    for(let i=0;i<85;i++){const x=rand()*w,y=(.58+rand()*.12)*h;pine(c,x,y,unit*(.18+rand()*.36),'#619e88');}
    hill(.73,'#9db979',.06,13);
    c.fillStyle='#a4bd79';c.fillRect(0,h*.75,w,h*.25);
    const gx=w*(small?.69:wide?.69:.57),gy=h*(small?.84:.69);
    const gs=Math.min(w*(small?.0035:.0040),h*(small?.0050:.0034))*(variant==='tower'||variant==='keep'?(small?.67:.84):1);
    const road='M'+(gx-11*gs)+' '+(gy-2)+'Q'+(gx+76*gs)+' '+h*.72+' '+(w*.46)+' '+h*.83+'Q'+w*.32+' '+h*.90+' '+w*.57+' '+h+'H'+w*.04+'Q'+w*.12+' '+h*.88+' '+w*.38+' '+h*.80+'Q'+(gx+30*gs)+' '+h*.72+' '+(gx-19*gs)+' '+gy+'Z';
    path(c,road,'#e9bf86');
    for(let i=0;i<95;i++){
      const x=rand()*w,y=(.73+rand()*.27)*h;
      if(x>w*.24&&x<w*.61)continue;
      const size=(.8+3.4*(y/h-.65))*unit;
      path(c,'M'+x+' '+y+'l-'+size+' -'+(size*2)+'m'+size+' '+(size*2)+'l'+(size*2)+' -'+(size*3),null,'#809e62',Math.max(.6,unit));
      if(i%3===0)oval(c,x+size*2,y-size*3,size*1.4,size,'#ffe3a1');
    }
    for(let i=0;i<8;i++)pine(c,gx+gs*(82+rand()*63)*(i%2?-1:1),gy+rand()*6*gs,(.65+rand()*.55)*gs,i%3?'#498573':'#629777');
    local(c,gx,gy,gs,g=>gate(g,variant));
    if(withHero){
      const heroScale=Math.min(w*.00335,h*.0030);
      const hx=w*(wide?.49:.425),hy=h*.925;
      local(c,hx,hy,heroScale,traveler);local(c,hx+heroScale*50,hy-2*heroScale,heroScale*.90,g=>pet(g,cloud));
    }
    for(let i=0;i<7;i++){const x=w*(.08+.84*rand()),y=h*(.2+.19*rand());local(c,x,y,unit*.72,g=>path(g,'M-5 0Q-2 -1 0 2Q2 -2 5 -2',null,'#719697',1.6));}
  }
  function draw(canvas){
    const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
    const pixel=Math.min(devicePixelRatio||1,2);
    canvas.width=Math.round(w*pixel);canvas.height=Math.round(h*pixel);
    const c=canvas.getContext('2d');c.scale(canvas.width/w,canvas.height/h);
    const k=canvas.dataset.art;
    if(k==='scene'||k==='vista')landscape(c,w,h,canvas.dataset.site||'gate',k==='scene',Number(canvas.dataset.region)||0,canvas.dataset.pet==='cloud');
    else if(k==='enemy')local(c,w*.5,h*.87,Math.min(w/102,h/112),g=>monster(g,Number(canvas.dataset.foe)));
    else if(k==='hero')local(c,w*.52,h*.91,Math.min(w/100,h/140),traveler);
    else if(k==='pet')local(c,w*.52,h*.82,Math.min(w/52,h/55),g=>pet(g,canvas.dataset.pet==='cloud'));
    else local(c,(w-Math.min(w,h))/2,(h-Math.min(w,h))/2,Math.min(w,h)/46,g=>icon(g,k));
  }
  const observed=new Set();
  const resize=new ResizeObserver(entries=>entries.forEach(e=>draw(e.target)));
  function refresh(root){
    for(const c of observed)if(!c.isConnected){resize.unobserve(c);observed.delete(c);}
    for(const c of root.querySelectorAll('canvas[data-art]')){
      if(!observed.has(c)){observed.add(c);resize.observe(c);}
      draw(c);
    }
  }
  const canvas=(kind,attrs='')=>'<canvas aria-hidden="true" data-art="'+kind+'" '+attrs+'></canvas>';
  return {refresh,canvas};
})();
