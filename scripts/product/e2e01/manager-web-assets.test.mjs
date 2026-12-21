import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,symlinkSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {readManagerWebAssets} from './manager-web-assets.mjs';

const base='/manager-assets/assets/';
const valid=`<script type="module" src="${base}entry-1.js"></script><link rel="stylesheet" href='${base}styles-1.css'>`;
function fixture(t,html=valid){
 const dir=mkdtempSync(join(tmpdir(),'geox-web-assets-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const dist=join(dir,'dist'), assets=join(dist,'assets'), index=join(dist,'index.html');
 mkdirSync(assets,{recursive:true});
 writeFileSync(index,html);
 for(const name of ['styles-1.css','leaflet-1.js','entry-1.js'])writeFileSync(join(assets,name),'test');
 return {dir,dist,assets,index};
}
test('returns the same deterministic asset mapping used by gateway',t=>{
 const {dir,dist,index,assets}=fixture(t);
 assert.deepEqual(readManagerWebAssets(dist),{index,assets:['entry-1.js','leaflet-1.js','styles-1.css'].map(n=>[base+n,join(assets,n)])});
 assert.deepEqual(readdirSync(dir),['dist']);
});
test('missing exact entry is rejected even while Leaflet and CSS remain',t=>{
 const {dist,assets}=fixture(t);
 rmSync(join(assets,'entry-1.js'));
 assert.throws(()=>readManagerWebAssets(dist),/WEB_BUILD_ENTRY_ASSET_NOT_SERVED/);
});
test('missing exact stylesheet is rejected',t=>{
 const {dist,assets}=fixture(t);
 rmSync(join(assets,'styles-1.css'));
 assert.throws(()=>readManagerWebAssets(dist),/WEB_BUILD_ENTRY_ASSET_NOT_SERVED/);
});
test('rejects references outside the gateway mapping',async t=>{
 for(const replacement of [base+'../entry-1.js',base+'entry-1.js?download=1','/assets/entry-1.js','https://example.test/entry-1.js']){
  await t.test(replacement,t=>{
   const {dist}=fixture(t,valid.replace(base+'entry-1.js',replacement));
   assert.throws(()=>readManagerWebAssets(dist),/WEB_BUILD_ENTRY_ASSET_NOT_SERVED/);
  });
 }
});
test('a zero-byte file, directory, or symlink cannot stand in for the entry',async t=>{
 for(const kind of ['empty','directory','symlink']){
  await t.test(kind,t=>{
   const {dist,assets}=fixture(t), entry=join(assets,'entry-1.js');
   rmSync(entry);
   if(kind==='empty')writeFileSync(entry,'');
   if(kind==='directory')mkdirSync(entry);
   if(kind==='symlink')symlinkSync(join(assets,'leaflet-1.js'),entry);
   assert.throws(()=>readManagerWebAssets(dist),/WEB_BUILD_ASSET_NOT_REGULAR/);
  });
 }
});
