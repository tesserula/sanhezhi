// SPDX-License-Identifier: MPL-2.0
'use strict';
// Only editing the MoonBit kernels needs a compiler. All other builds
// consume precompiled releases, including the two offline game modes.
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {spawnSync}=require('node:child_process');
const {root,field,atlas}=require('./site.cjs');
const {battleKernel}=require('../src/battle/engine.js');
const {instantiate}=require('../src/world/raster.js');
const targets={battle:[field,battleKernel],world:[atlas,instantiate]};
const target=process.argv[2];
if(!Object.hasOwn(targets,target))throw Error('请选择要编译的模块 battle 或 world');
const [asset,validate]=targets[target];
const cwd=path.join(root,'src',target,'moonbit');
function run(name,args){
  const file=process.platform==='win32'?name+'.exe':name;
  const local=process.env.MOON_BIN;
  let executable=local?(name==='moon'?local:path.join(path.dirname(local),file)):file;
  let result=spawnSync(executable,args,{cwd,stdio:'inherit'});
  if(!local&&result.error?.code==='ENOENT'){
    executable=path.join(os.homedir(),'.moon','bin',file);
    result=spawnSync(executable,args,{cwd,stdio:'inherit'});
  }
  if(result.error)throw new Error('找不到 '+file+'，请安装完整的 MoonBit 工具链或设置 MOON_BIN',{cause:result.error});
  if(result.status!==0)process.exit(result.status||1);
}
run('moon',['build','--target','wasm','--release']);
const input=path.join(cwd,'_build/wasm/release/build',path.basename(asset));
// Optimize separately from Moon's incremental build output. Keep floating
// point semantics strict for deterministic replays and texture parity.
run('moon-wasm-opt',[input,'-O3','--enable-bulk-memory','--enable-nontrapping-float-to-int',
  '--enable-sign-ext','--enable-simd','--enable-multivalue','-o',input+'.opt']);
const bytes=fs.readFileSync(input+'.opt');
if(!validate(new WebAssembly.Module(bytes)))throw Error(asset+' 接口不匹配');
const output=path.join(root,asset);
if(process.argv.includes('--check')){
  if(!bytes.equals(fs.readFileSync(output)))throw Error('请重新生成 '+asset+'，并检查本地 MoonBit 版本');
}else fs.writeFileSync(output,bytes);
console.log(asset+' · '+bytes.length+' bytes');
