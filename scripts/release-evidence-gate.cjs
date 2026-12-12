#!/usr/bin/env node
'use strict';
const fs=require('node:fs');
const {makeEvidenceTemplate,evaluateEvidence,phases}=require('./release-evidence-policy.cjs');
const MAX_BYTES=64*1024;
function parseArgs(args){
  if(args.length===3&&args[0]==='--template'&&args[1]==='--sha')return {template:true,sha:args[2]};
  if(args.length===6&&args[0]==='--sha'&&args[2]==='--phase'&&args[4]==='--file'&&phases.includes(args[3]))return {template:false,sha:args[1],phase:args[3],file:args[5]};
  throw Error('Usage: --template --sha <full-sha> OR --sha <full-sha> --phase staging|promotion|announcement --file <local-json>');
}
function readInventory(file){
  // Read only a regular, bounded file; do not print the caller-supplied path or contents.
  const info=fs.lstatSync(file);
  if(!info.isFile()||info.size>MAX_BYTES)throw Error('Expected a bounded regular evidence JSON file.');
  const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
  try{
    const stat=fs.fstatSync(fd);
    if(!stat.isFile()||stat.size>MAX_BYTES)throw Error('Expected a bounded regular evidence JSON file.');
    const bytes=Buffer.alloc(MAX_BYTES+1);
    let length=0,n;
    while(length<bytes.length&&(n=fs.readSync(fd,bytes,length,bytes.length-length,null))>0)length+=n;
    if(length>MAX_BYTES)throw Error('Evidence file too large.');
    return JSON.parse(bytes.subarray(0,length).toString('utf8'));
  }finally{fs.closeSync(fd);}
}
function main(args){
  const config=parseArgs(args);
  if(config.template){console.log(JSON.stringify(makeEvidenceTemplate(config.sha),null,2));return 0;}
  const result=evaluateEvidence(readInventory(config.file),config.sha,config.phase);
  console.log(JSON.stringify(result,null,2));
  console.log('Inventory only: independent evidence and explicit operator approval are still required.');
  return result.inventoryComplete?0:1;
}
if(require.main===module){
  try{process.exitCode=main(process.argv.slice(2));}
  catch{console.error('FAIL: invalid release evidence request or unreadable inventory. No deployment performed.');process.exitCode=2;}
}
module.exports={parseArgs,readInventory,main};
