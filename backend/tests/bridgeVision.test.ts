import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import type { Place } from '@prisma/client';
import { matchBridgeImage, resolveBridge } from '../src/lib/bridgeVision';

const photos = (id:string) => sharp('public/images/'+id+'.jpg');
const places = [
  {id:'dn09', name:'Cầu Sông Hàn (Cầu Quay Sông Hàn)', is_active:true, description:'Sông Hàn'},
  {id:'dn10', name:'Cầu Trần Thị Lý', is_active:true, description:'Trần Thị Lý'},
] as Place[];

test('a recompressed photo overrides a conflicting bridge prediction',async()=>{
  const input = await photos('dn09').resize(388).jpeg({quality:42}).toBuffer();
  const evidence = await matchBridgeImage(input);
  assert.equal(evidence?.id,'dn09');
  const result=resolveBridge(places,evidence,'Cầu Trần Thị Lý','tall_leaning_sail','dn10','vi');
  assert.equal(result?.matchedPlace.id,'dn09');
  assert.equal(result?.title,'Cầu Sông Hàn');
  assert.equal(result?.howToEat,'');
});

test('a full-width bridge inside a portrait screenshot still matches',async()=>{
  const photo=await photos('dn09').resize(388).png().toBuffer();
  const screenshot=await sharp({create:{width:388,height:861,channels:3,background:'white'}})
    .composite([{input:photo,top:104,left:0}]).png().toBuffer();
  assert.equal((await matchBridgeImage(screenshot))?.id,'dn09');
});

test('other bridges retain their own identities, food and blank frames do not match',async()=>{
  for(const id of ['dn02','dn10','dn11','dn12','dn13','dn14']) {
    assert.equal((await matchBridgeImage(await photos(id).resize(500).jpeg().toBuffer()))?.id,id);
  }
  assert.equal(await matchBridgeImage(await photos('ha03').jpeg().toBuffer()),null);
  assert.equal(await matchBridgeImage(await sharp({create:{width:200,height:150,channels:3,background:'black'}}).png().toBuffer()),null);
});

test('ambiguous and contradictory features do not select a bridge without a photo match',()=>{
  assert.equal(resolveBridge(places,null,'Cầu Trần Thị Lý','unclear','dn10','vi'),null);
  assert.equal(resolveBridge(places,null,'Cầu Trần Thị Lý','upright_symmetric_fans','dn10','vi'),null);
  assert.equal(resolveBridge(places,null,'Cầu Sông Hàn','tall_leaning_sail','','vi'),null);
  assert.equal(resolveBridge(places,null,'Cầu Sông Hàn','upright_symmetric_fans','dn09','vi')?.matchedPlace.id,'dn09');
  assert.equal(resolveBridge([], {id:'dn09',score:1},'Cầu Sông Hàn','upright_symmetric_fans','dn09','vi'),null);
  assert.equal(resolveBridge(places,null,'Bánh mì','none','ha03','vi'),undefined);
});
