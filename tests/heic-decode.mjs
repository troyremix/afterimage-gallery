import { Worker as NodeWorker } from 'node:worker_threads';
import { resolveObjectURL } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const workers=[];
// Adapt the browser's messaging and ImageData containers only. The production
// heic-to/csp module supplies its unchanged libheif decoder and real pixel data.
const bootstrap=`
const {parentPort}=require('node:worker_threads');
globalThis.process=undefined;
globalThis.WorkerGlobalScope=class {};
globalThis.self=globalThis;
self.location={href:'https://heic-test.invalid/worker.js'};
globalThis.ImageData=class {constructor(width,height){this.width=width;this.height=height;this.data=new Uint8ClampedArray(width*height*4)}};
globalThis.onmessage=null;
globalThis.postMessage=(data)=>parentPort.postMessage(data);
parentPort.on('message',data=>globalThis.onmessage({data}));
`;
class WorkerShim {
  listeners=new Map();
  constructor(url){
    this.ready=resolveObjectURL(url).text().then(source=>{
      this.worker=new NodeWorker(bootstrap+source,{eval:true});workers.push(this.worker);
      this.worker.on('message',data=>this.emit('message',{data,currentTarget:this}));
      this.worker.on('error',error=>{this.emit('error',{data:error.message,currentTarget:this});});
      return this.worker;
    });
  }
  emit(type,event){for(const fn of this.listeners.get(type)||[])fn(event)}
  addEventListener(type,fn){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(fn)}
  removeEventListener(type,fn){this.listeners.get(type)?.delete(fn)}
  postMessage(message){this.ready.then(worker=>worker.postMessage(message))}
}
globalThis.Worker=WorkerShim;
globalThis.createImageBitmap=async imageData=>imageData;
let timer;
try{
  const {heicTo,isHeic}=await import('heic-to/csp');
  const bytes=await readFile('tests/fixtures/color-swatches.heic');
  const blob=new Blob([bytes],{type:'image/heic'});
  assert.equal(await isHeic(blob),true);
  const bitmap=await Promise.race([heicTo({blob,type:'bitmap'}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('HEIC decode timed out')),20000)})]);
  assert.equal(bitmap.data.length,bitmap.width*bitmap.height*4);
  assert.equal(bitmap.width,128);
  assert.equal(bitmap.height,96);
  const sample=(x,y)=>Array.from(bitmap.data.slice((y*bitmap.width+x)*4,(y*bitmap.width+x)*4+4));
  const actual=[sample(32,24),sample(96,24),sample(32,72),sample(96,72)];
  const expected=[[81,35,38,255],[217,170,88,255],[139,171,158,255],[240,230,195,255]];
  for(let swatch=0;swatch<expected.length;swatch++)for(let channel=0;channel<4;channel++)
    assert.ok(Math.abs(actual[swatch][channel]-expected[swatch][channel])<=3,'decoded color swatch differs');
  console.log('PASS: production heic-to/csp decodes the real HEIC fixture to 128x96 RGBA with four expected color swatches.');
}catch(error){console.error('HEIC decode check failed:',String(error?.message||error));process.exitCode=1}
finally{clearTimeout(timer);await Promise.all(workers.map(worker=>worker.terminate()))}
