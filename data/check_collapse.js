'use strict';
const path=require('path');
const ROOT=path.join(__dirname,'..');
const MC=require(path.join(ROOT,'js','core.js'));
require(path.join(ROOT,'js','levels.js'));
let bad=0;
for(const def of MC.LEVELS){
  if(!def.collapse) continue;
  const lv=MC.parseLevel(def);
  const hit=def.bestPath.filter(c=>def.collapse.cells.some(a=>a[0]===c[0]&&a[1]===c[1]&&a[2]===c[2]));
  console.log('L'+def.id+' 塌方格 '+JSON.stringify(def.collapse.cells)+' 最优路径命中: '+(hit.length?JSON.stringify(hit):'无'));
  if(hit.length) bad++;
}
if(bad) { console.error('✗ 有塌方格压在最优路径上'); process.exit(1); }
console.log('✅ 11/12 关塌方格全部避开最优路径');
