'use strict';

// Use the occupied squares as anchors, including squares in the rotating reserve tray.
class FusionLines {
  constructor(layer){
    this.layer=layer;
    this.edges=[];
  }
  clear(){
    for(const {b,line} of this.edges){
      if(!line.classList.contains('focused'))continue;
      for(const tile of b){
        const piece=tile.closest('[data-pick]');
        piece.classList.remove('ingredient');
        piece.removeAttribute('aria-description');
      }
    }
    this.edges=[];
    this.layer.replaceChildren();
    this.layer.hidden=true;
  }
  set(links,carried){
    this.clear();
    const tiles=new Map();
    for(const piece of this.layer.parentElement.querySelectorAll('[data-pick]')){
      const key=piece.dataset.pick;
      const squares=piece.matches('.cell')?[piece]:Array.from(piece.querySelectorAll('.tile-shape>span'));
      if(tiles.has(key))tiles.get(key).push(...squares);
      else tiles.set(key,squares);
    }
    if(carried)tiles.set(carried,Array.from(document.querySelectorAll('#carriedTiles>i')));
    this.edges=links.flatMap(({from,to,kind})=>{
      const a=tiles.get(from),b=tiles.get(to);
      if(!a?.length||!b?.length)return [];
      const line=document.createElement('i');
      line.className='fusion-thread '+kind;
      if(kind==='focused')for(const tile of b){
        const piece=tile.closest('[data-pick]');
        piece.classList.add('ingredient');
        piece.setAttribute('aria-description','可與選取的符印合成');
      }
      this.layer.append(line);
      return [{a,b,line,loose:[...a,...b].some(tile=>tile.closest('#reserve'))}];
    });
    this.layer.hidden=this.edges.length===0;
    this.paint();
  }
  paint(looseOnly=false){
    if(this.layer.hidden)return;
    const bounds=this.layer.getBoundingClientRect();
    const scale=bounds.width/this.layer.clientWidth;
    if(!scale)return;
    const anchors=new Map();
    const points=tiles=>tiles.map(tile=>{
      if(!anchors.has(tile)){
        const rect=tile.getBoundingClientRect();
        anchors.set(tile,{x:rect.left+rect.width/2,y:rect.top+rect.height/2,w:rect.width/2,h:rect.height/2});
      }
      return anchors.get(tile);
    });
    for(const edge of this.edges){
      if(looseOnly&&!edge.loose)continue;
      let start,end,nearest=Infinity;
      for(const a of points(edge.a))for(const b of points(edge.b)){
        const distance=Math.hypot(b.x-a.x,b.y-a.y);
        if(distance<nearest){start=a;end=b;nearest=distance;}
      }
      const {line}=edge;
      line.hidden=nearest<6*scale;
      if(line.hidden)continue;
      const dx=(end.x-start.x)/nearest,dy=(end.y-start.y)/nearest;
      const inset=p=>Math.max(0,Math.min(p.w/Math.abs(dx),p.h/Math.abs(dy))-5*scale);
      const lead=inset(start),tail=inset(end);
      line.style.left=(start.x+dx*lead-bounds.left)/scale+'px';
      line.style.top=(start.y+dy*lead-bounds.top)/scale+'px';
      line.style.width=Math.max(4,(nearest-lead-tail)/scale)+'px';
      line.style.transform='rotate('+Math.atan2(dy,dx)+'rad)';
    }
  }
}
