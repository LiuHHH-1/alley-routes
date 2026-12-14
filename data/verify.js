'use strict';
const path=require('path');
const assert=require('assert');
const ROOT=path.join(__dirname,'..');
const src=require(path.join(ROOT,'js','levels.src.js'));
const cand=require(path.join(__dirname,'candidates.js'));
const MC=require(path.join(ROOT,'js','core.js'));
assert.deepStrictEqual(JSON.parse(JSON.stringify(src)), JSON.parse(JSON.stringify(cand)), 'levels.src.js 与草稿不一致');
const SPEC={1:[0.70,Infinity,'normal'],2:[0.72,Infinity,'normal'],3:[0.74,Infinity,'normal'],4:[0.74,3,'obstacle'],5:[0.76,Infinity,'normal'],6:[0.78,Infinity,'normal'],7:[0.78,3,'obstacle'],8:[0.82,Infinity,'normal'],9:[0.84,Infinity,'normal'],10:[0.84,2,'obstacle'],11:[0.88,Infinity,'normal'],12:[0.90,0,'obstacle']};
for(const def of src){
  const lv=MC.parseLevel(def);
  const sp=SPEC[def.id];
  assert.strictEqual(def.alpha,sp[0],'L'+def.id+' alpha');
  assert.strictEqual(def.tickets,sp[1],'L'+def.id+' tickets');
  assert.strictEqual(def.type,sp[2],'L'+def.id+' type');
  assert.ok(lv.W<=15,'L'+def.id+' W');
  assert.ok(lv.H<=10,'L'+def.id+' H');
  assert.ok(lv.shops.length>=3&&lv.shops.length<=9,'L'+def.id+' shops');
  assert.ok(lv.dock>=0,'L'+def.id+' dock');
  // 中转站必须同 (x,y) 两层都是 %
  for(let z=0;z+1<lv.L;z++) for(let y=0;y<lv.H;y++) for(let x=0;x<lv.W;x++){
    const a=(def.layers[z].rows[y]||'')[x]||' ', b=(def.layers[z+1].rows[y]||'')[x]||' ';
    if((a==='%')!==(b==='%')) throw new Error('L'+def.id+' 中转站不成对 @('+x+','+y+')');
  }
  // 塌方格：必须是空地、不在 bestPath 上（bestPath 见 levels.js，这里只查地形）
  if(def.collapse){
    for(const [cz,cx,cy] of def.collapse.cells){
      const i=MC.idxOf(lv,cz,cy,cx);
      assert.strictEqual(lv.type_[i],MC.T.FLOOR,'L'+def.id+' 塌方格不是空地');
      assert.ok((def.collapse.after||0)>=8,'L'+def.id+' collapse after<8');
    }
  }
  // 商铺格不能是死胡同（度数 <=1）
  for(const s of lv.shops){
    const deg=MC.neighbors(lv,s.idx).length;
    if(deg<=1) console.log('  ⚠ L'+def.id+' 商铺 '+s.id+' 在死胡同（度数 '+deg+'）');
  }
  // 机制检查
  const tw=lv.type_.filter(t=>t===MC.T.TRANSFER).length;
  if(def.id===5||def.id===7){ assert.ok(lv.L===2,'L'+def.id+' 需两层'); assert.ok(tw>=4,'L'+def.id+' 中转站'); }
  if(def.id===6){ assert.ok(lv.type_.filter(t=>t===MC.T.NARROW).length>=3,'L6 窄巷'); }
  if(def.id===7){ assert.ok(lv.type_.filter(t=>t===MC.T.ONEWAY).length>=2,'L7 单向'); }
  if(def.id===9||def.id===10){ assert.strictEqual((def.fog||[]).length,2,'L'+def.id+' fog'); }
  if(def.id===11){ assert.strictEqual(def.collapse.cost,0); assert.strictEqual(def.collapse.bury,false); }
  if(def.id===12){ assert.strictEqual(def.collapse.cost,4); assert.strictEqual(def.collapse.bury,true); }
}
console.log('✅ 12 关结构与课程表校验全部通过');
