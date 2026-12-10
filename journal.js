'use strict';
const Journal=(()=>{
  const training={
    life:{name:'生命',step:5,description:'生命上限',icon:'heart'},
    power:{name:'攻擊',step:1,description:'主動攻擊首擊傷害',icon:'blade'},
    guard:{name:'開戰盾',step:2,description:'開戰護盾',icon:'shield'}
  };
  const sites=[
    {id:'tower',name:'試煉之塔',unlock:0,floors:6,reward:3,foes:['守階石蟲','迴旋翼','鐘樓守衛'],levels:[0,1,2]},
    {id:'den',name:'靈寵地下城',unlock:0,floors:3,reward:4,foes:['苔球精','逐光蝠','守巢之靈'],levels:[0,1,3]},
    {id:'keep',name:'勇者地下城',unlock:4,floors:4,reward:5,foes:['殘甲衛','巡門像','石冠騎士'],levels:[2,2,3]},
    {id:'grove',name:'祝福地下城',unlock:8,floors:4,reward:6,foes:['白枝守衛','露光蝶','祭壇守望者'],levels:[0,1,3]}
  ];
  const boardTiers=[
    ['0,2','1,2','2,2'],[Rift.clockPassCell,'3,1','3,2','0,3'],['1,3','2,3','3,3','4,3'],
    ['4,0','4,1','4,2','4,4'],['0,4','1,4','2,4','3,4']
  ];
  function nextBoard(j){
    for(const [index,tier] of boardTiers.entries()){
      const cells=tier.filter(cell=>!j.board.includes(cell));
      if(cells.length){
        const discount=index===1&&j.clockPassCleared&&!cells.includes(Rift.clockPassCell)?1:0;
        return {cells,cost:3+2*index-discount};
      }
    }
    return null;
  }
  function unlockBoard(j){
    const next=nextBoard(j);
    if(!next||j.stars<next.cost)return false;
    j.stars-=next.cost;j.board.push(...next.cells);
    return next.cells.length;
  }
  function applyBoard(run,j){
    run.open=[...new Set([...Rift.starterCells,...run.open,...j.board])];
  }
  function clockPassReward(j){
    if(j.clockPassCleared)return null;
    return j.board.includes(Rift.clockPassCell)?'stars':'cell';
  }
  function clearClockPass(j,run){
    if(run.phase!=='battle'||Rift.currentRoute(run)?.id!=='side')return null;
    const reward=clockPassReward(j);
    if(reward==='cell')j.board.push(Rift.clockPassCell);
    if(reward==='stars')j.stars++;
    if(reward)j.clockPassCleared=true;
    return reward;
  }
  const milestones=[1,3,4,6,8,10,12];
  function restore(run){
    const best=(run.region||0)*4+run.level+(run.phase==='won'?1:0);
    const data=run.journal||{};
    return {stars:8,claimed:[],pet:'moss',...data,best:Math.max(best,data.best||0),
      board:data.board??run.open.filter(cell=>!Rift.starterCells.includes(cell)),
      levels:{life:0,power:0,guard:0,...data.levels},clears:{...data.clears}};
  }
  const price=level=>4+2*level;
  function train(j,key){
    if(!Object.hasOwn(training,key))return false;
    const level=j.levels[key];
    if(level>=5||j.stars<price(level))return false;
    j.stars-=price(level);j.levels[key]++;return true;
  }
  const rewardAt=n=>3+n;
  function claim(j,n){
    if(!milestones.includes(n)||j.best<n||j.claimed.includes(n))return false;
    j.stars+=rewardAt(n);j.claimed.push(n);return true;
  }
  function equip(run,j){
    applyBoard(run,j);
    const max=30+j.levels.life*training.life.step;
    run.hp=Math.min(max,run.hp+max-(run.maxHP||30));run.maxHP=max;
    run.power=j.levels.power;run.guard=j.levels.guard*training.guard.step;run.pet=j.pet;
  }
  function challenge(run,j,site){
    const floor=(j.clears[site.id]||0)+1;
    if(j.best<site.unlock||floor>site.floors)return null;
    const copy=JSON.parse(JSON.stringify(run)),index=(floor-1)%site.levels.length;
    delete copy.guided;
    copy.region=Math.min(2,Math.floor(site.unlock/4));copy.level=site.levels[index];
    const foe=Rift.encounter(copy),name=site.foes[index];
    const units=foe.units.map((unit,n)=>{
      const u=unit.slice();if(!n)u[0]=name;
      u[2]+=2*(floor-1);return u;
    });
    copy.challenge={id:site.id,name:site.name,floor,encounter:{name,units}};
    equip(copy,j);copy.hp=copy.maxHP;copy.energy=5;copy.phase='shop';
    return copy;
  }
  function clear(j,quest){
    const site=sites.find(s=>s.id===quest.id);
    if(!site||j.best<site.unlock||quest.floor>site.floors||quest.floor!==(j.clears[site.id]||0)+1)return false;
    j.clears[site.id]=quest.floor;j.stars+=site.reward;return true;
  }
  return {training,sites,milestones,restore,price,train,nextBoard,unlockBoard,applyBoard,clockPassReward,clearClockPass,claim,rewardAt,equip,challenge,clear};
})();
