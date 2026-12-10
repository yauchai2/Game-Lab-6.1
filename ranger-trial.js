'use strict';

class RangerTrial {
  static patterns={
    single:{name:'單下重擊',hint:'2.8 秒 · 6 傷',units:[['重擊木偶',1,99,null,null,null,20,8,100,6]]},
    combo:{name:'連擊',hint:'2.8、3.2 秒 · 各 4 傷',units:[['前擊木偶',1,99,28,100,4],['後擊木偶',0,99,32,100,4]]}
  };

  constructor(){
    this.pattern='single';
    this.fork=false;
    this.rotation=0;
    this.results=new Map();
  }

  loadout(){
    const {name,units}=RangerTrial.patterns[this.pattern];
    const rune=(uid,id,x,y,rot=0)=>({uid,id,x,y,rot,rank:0,resale:0,locked:false});
    return {...Rift.fresh(),heroClass:'ranger',energy:0,
      rangerTrial:{pattern:this.pattern,encounter:{name,units,duration:38}},
      items:[rune(1,'fire',0,0),rune(2,'slash',0,1),rune(3,'dodge',2,1,this.rotation),
        rune(4,'fork',this.fork?2:null,this.fork?0:null)],nextId:5};
  }

  record(run,battle){
    if(run.items.find(rune=>rune.id==='dodge').rot!==0)return;
    const filled=run.items.find(rune=>rune.id==='fork').x!==null;
    this.results.set(run.rangerTrial.pattern+'/'+filled,battle.defense.lost);
  }

  render(container,launch){
    const run=this.loadout(),dodge=run.items.find(rune=>rune.id==='dodge');
    const leavesStep=Rift.canLeaveStep(run,dodge);
    const arrow=['↑','→','↓','←'][dodge.rot];
    const destination=['C1','D2','C3','B2'][dodge.rot];
    const ground=this.fork?'分岔<small>移至備用</small>':'C1 空地<small>放入分岔</small>';
    const slot=(coord)=>destination===coord?' data-facing="true"':'';
    container.innerHTML='<div class="trial-rounds" role="group" aria-label="攻擊方式">'+Object.entries(RangerTrial.patterns).map(([id,pattern])=>
      '<button data-pattern="'+id+'" aria-pressed="'+(this.pattern===id)+'"><b>'+pattern.name+'</b>'+pattern.hint+'</button>').join('')+'</div>'+
      '<div class="trial-board ranger-board" role="group" aria-label="六格技能盤"><span class="trial-fire">火矢 →</span>'+
      '<button id="rangerFork"'+slot('C1')+' aria-pressed="'+this.fork+'" aria-label="'+(this.fork?'將 C1 分岔移至備用':'把分岔放入 C1 空地')+'">'+ground+'</button>'+
      '<span>輕斬</span><span class="ranger-empty"'+slot('B2')+'>B2 空地</span><button id="rangerRotate" aria-label="旋轉側閃，目前朝'+['上','右','下','左'][dodge.rot]+'">'+arrow+' 側閃<small>旋轉 ↻</small></button></div>'+
      '<p class="step-preview"><b>'+(leavesStep?'留步 · 兩下各減 2 傷':'側閃 · 一下減 3 傷')+'</b><small>朝 '+destination+' · 1.8 秒就緒，持續 2 秒</small></p>'+
      '<button id="launchRanger" class="primary">開始試演</button>'+
      '<div class="trial-scores"><table><caption>側閃朝上時的實測承傷</caption><thead><tr><th>木偶出招</th><th>C1 留空</th><th>C1 放分岔</th></tr></thead><tbody>'+
      Object.entries(RangerTrial.patterns).map(([id,pattern])=>'<tr><th scope="row">'+pattern.name+'</th>'+
        [false,true].map(filled=>{const value=this.results.get(id+'/'+filled);return '<td>'+(value==null?'待試':'−'+value+' 生命')+'</td>';}).join('')+
        '</tr>').join('')+'</tbody></table></div>';
    const redraw=(target)=>{
      this.render(container,launch);
      container.querySelector(target).focus({preventScroll:true});
    };
    for(const button of container.querySelectorAll('[data-pattern]'))button.onclick=()=>{
      this.pattern=button.dataset.pattern;
      redraw('[data-pattern="'+this.pattern+'"]');
    };
    container.querySelector('#rangerFork').onclick=()=>{this.fork=!this.fork;redraw('#rangerFork');};
    container.querySelector('#rangerRotate').onclick=()=>{this.rotation=(this.rotation+1)%4;redraw('#rangerRotate');};
    container.querySelector('#launchRanger').onclick=()=>launch(run);
  }
}
