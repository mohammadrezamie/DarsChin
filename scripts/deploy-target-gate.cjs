#!/usr/bin/env node
'use strict';

// Read-only, fail-closed staging/production gate for DarsChin's Express API.
// No deployment, service restart, database mutation, proxy modification or secrets access.
const posix = require('node:path').posix;
const fs = require('node:fs');
const MAX_JSON_BYTES = 64 * 1024;
const {execFile} = require('node:child_process');
const {promisify} = require('node:util');
const runFile = promisify(execFile);
const targets = require('../deploy/targets.json');
const SHA = /^[0-9a-f]{40}$/i;
const UNITS = /^[a-z0-9-]+\.service$/;
const RESERVED = ['/var/www/tna', '/var/www/tna-releases', '/var/www/tna-shared',
  '/var/lib/mysql', '/etc/tna', '/var/backups/tna'];

function isWithin(parent, child) {
  const rel = posix.relative(parent, child);
  return rel === '' || (rel !== '..' && !rel.startsWith('../') && !posix.isAbsolute(rel));
}

function validateTargets(settings = targets) {
  const names = ['staging', 'production'];
  for (const name of names) {
    const t = settings[name];
    if (!t || t.name !== name || t.host !== '127.0.0.1' ||
        !Number.isInteger(t.port) || t.port < 1024 || t.port > 65535 ||
        !UNITS.test(t.service)) throw new Error('Invalid ' + name + ' deployment identity or loopback port');
    for (const key of ['releaseRoot', 'currentLink', 'dataDir', 'envFile']) {
      const v = t[key];
      if (typeof v !== 'string' || !v.startsWith('/') || v === '/' ||
          posix.normalize(v) !== v) throw new Error('Invalid ' + name + ' ' + key);
      if (RESERVED.some(other => isWithin(other, v) || isWithin(v, other))) {
        throw new Error('Protected external infrastructure path in ' + name + ' ' + key);
      }
    }
    if (isWithin(t.releaseRoot, t.dataDir)) throw new Error(name + ' database must remain outside release directories');
    if (isWithin(t.releaseRoot, t.currentLink)) throw new Error(name + ' current link must remain outside release directories');
    const fields = ['releaseRoot', 'currentLink', 'dataDir', 'envFile'];
    for (let i=0;i<fields.length;i++) for(let j=i+1;j<fields.length;j++) {
      if(isWithin(t[fields[i]],t[fields[j]])||isWithin(t[fields[j]],t[fields[i]])) {
        throw new Error(name + ': overlapping local deployment paths: ' + fields[i] + ' / ' + fields[j]);
      }
    }
  }
  const a = settings.staging, b = settings.production;
  if (a.port === b.port || a.service === b.service) {
    throw new Error('Staging and production must use different ports and systemd units');
  }
  for (const keyA of ['releaseRoot', 'currentLink', 'dataDir', 'envFile']) {
    for (const keyB of ['releaseRoot', 'currentLink', 'dataDir', 'envFile']) {
      if (isWithin(a[keyA], b[keyB]) || isWithin(b[keyB], a[keyA])) {
        throw new Error('Overlapping deployment targets: ' + keyA + ' / ' + keyB);
      }
    }
  }
  return settings;
}

function parseArgs(argv) {
  let target = '', sha = '', samples = 3, check = false, systemd = false, filesystem = false;
  const seen = new Set();
  for (let i = 0; i < argv.length; i++) {
    if (seen.has(argv[i])) throw new Error('Duplicate deployment option');
    seen.add(argv[i]);
    if (argv[i] === '--target' && i + 1 < argv.length) target = argv[++i];
    else if (argv[i] === '--sha' && i + 1 < argv.length) sha = argv[++i];
    else if (argv[i] === '--samples' && i + 1 < argv.length) {
      const count = argv[++i];
      if (!/^\d+$/.test(count)) throw new Error('Invalid samples');
      samples = Number(count);
    } else if (argv[i] === '--check') check = true;
    else if (argv[i] === '--systemd') systemd = true;
    else if (argv[i] === '--filesystem') filesystem = true;
    else throw new Error('Usage: --target staging|production --sha <40-hex> [--check [--systemd] [--filesystem]] [--samples 2..10]');
  }
  if (!['staging', 'production'].includes(target) || !SHA.test(sha) ||
      !Number.isInteger(samples) || samples < 2 || samples > 10 || ((systemd || filesystem) && !check)) {
    throw new Error('Usage: --target staging|production --sha <40-hex> [--check [--systemd] [--filesystem]] [--samples 2..10]');
  }
  return {target, sha: sha.toLowerCase(), samples, check, systemd, filesystem};
}

function releasePlan(input, settings = targets) {
  validateTargets(settings);
  const t = settings[input.target];
  if (!t || !SHA.test(input.sha)) throw new Error('Unknown target or invalid release SHA');
  return {
    target: input.target, sha: input.sha.toLowerCase(),
    service: t.service, host: t.host, port: t.port,
    releaseRoot: t.releaseRoot, currentLink: t.currentLink,
    dataDir: t.dataDir, envFile: t.envFile,
    prerequisite: input.target === 'production' ? 'same-SHA staging readiness' : 'isolated qa:full and backups',
    mode: input.check ? 'read-only HTTP verification' + (input.systemd ? ' + systemd stability' : '') + (input.filesystem ? ' + filesystem metadata' : '') : 'dry-run; no deployment performed',
  };
}

function isJson(response) {
  return (response.headers.get('content-type')||'').split(';',1)[0].trim().toLowerCase()==='application/json';
}
function noStore(response) {
  return /(?:^|,)\s*no-store\s*(?:,|$)/i.test(response.headers.get('cache-control')||'');
}
async function boundedJSON(response) {
  const declared=response.headers.get('content-length');
  if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>MAX_JSON_BYTES)){
    await response.body?.cancel().catch(()=>{});
    throw Error('response body limit');
  }
  if(!response.body)throw Error('missing response body');
  const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
  let bytes=0,text='';
  try {
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      bytes+=value.byteLength;
      if(bytes>MAX_JSON_BYTES)throw Error('response body limit');
      text+=decoder.decode(value,{stream:true});
    }
    return JSON.parse(text+decoder.decode());
  } finally {await reader.cancel().catch(()=>{});reader.releaseLock();}
}
async function readProbe(name, url, status, fetchImpl) {
  let response;
  try {
    response=await fetchImpl(url,{method:'GET',headers:{accept:'application/json','cache-control':'no-cache'},redirect:'error',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(3500)});
  } catch {throw Error(name+': loopback probe unavailable');}
  const reject=async reason=>{await response.body?.cancel().catch(()=>{});throw Error(name+': '+reason);};
  if(response.redirected||response.status!==status||!isJson(response))
    return reject(status===200?'health is not HTTP 200 JSON':'API fallback must return JSON 404, not a frontend page');
  if(!noStore(response))return reject('probe response must be non-cacheable');
  try{return await boundedJSON(response);}catch{throw Error(name+': probe must return bounded valid JSON');}
}

// Inspect only metadata of the canonical target paths. Never open an env file
// or traverse a symlink ancestor. The current link is the sole allowed symlink.
function layoutSnapshot(name, sha, settings=targets, io=fs) {
  if(!['staging','production'].includes(name)||typeof sha!=='string'||!SHA.test(sha))throw Error('Invalid filesystem observation');
  validateTargets(settings);
  const target=settings[name],release=posix.join(target.releaseRoot,sha.toLowerCase());
  function inspect(path,kind){
    const parts=path.split('/').filter(Boolean);
    let at='';
    for(let i=0;i<parts.length;i++){
      at+='/'+parts[i];
      const stat=io.lstatSync(at,{bigint:true});
      const final=i===parts.length-1;
      const expected=final?kind:'directory';
      if(expected==='directory'?!stat.isDirectory():expected==='file'?!stat.isFile()||stat.nlink!==1n:!stat.isSymbolicLink())
        throw Error('unexpected path type');
      if(final)return stat;
    }
    throw Error('invalid path');
  }
  try{
    const root=inspect(target.releaseRoot,'directory');
    const data=inspect(target.dataDir,'directory');
    const env=inspect(target.envFile,'file');
    const current=inspect(target.currentLink,'link');
    const link=io.readlinkSync(target.currentLink);
    if(posix.resolve(posix.dirname(target.currentLink),link)!==release)throw Error('wrong release link');
    const active=inspect(release,'directory');
    const identity=stat=>String(stat.dev)+':'+String(stat.ino);
    const identities=[root,data,env,current,active].map(identity);
    if(new Set(identities).size!==identities.length)throw Error('aliased target metadata');
    return {identities,linkIdentity:identity(current)+':'+String(current.ctimeNs)};
  }catch{throw Error(name+': filesystem layout does not match isolated exact-SHA contract');}
}
function assertSameLayout(before, after, name) {
  if(JSON.stringify(before)!==JSON.stringify(after))throw Error(name+': filesystem layout changed during readiness sampling');
}
function assertSeparateLayouts(staging, production) {
  if(staging.identities.some(value=>production.identities.includes(value)))throw Error('Staging and production filesystem metadata aliases overlap');
}

const serviceProperties = ['LoadState','ActiveState','SubState','MainPID','NRestarts','InvocationID','User','WorkingDirectory'];
const decimal = value => typeof value === 'string' && /^(0|[1-9]\d*)$/.test(value) && Number.isSafeInteger(Number(value));
function parseServiceSnapshot(raw, name, settings = targets) {
  if (!['staging','production'].includes(name) || typeof raw !== 'string' || raw.length > 8192) throw Error('Invalid service observation');
  const expectedUser = name === 'staging' ? 'darschyn-staging' : 'darschyn';
  const values = Object.create(null);
  for (const line of raw.trim().split(/\r?\n/)) {
    const idx=line.indexOf('=');
    if(idx<1)throw Error(name + ': malformed service observation');
    const key=line.slice(0,idx);
    if(!serviceProperties.includes(key)||Object.hasOwn(values,key))throw Error(name + ': unexpected or duplicate service property');
    values[key]=line.slice(idx+1);
  }
  if(serviceProperties.some(key=>!Object.hasOwn(values,key)) ||
    values.LoadState!=='loaded'||values.ActiveState!=='active'||values.SubState!=='running'||
    !decimal(values.MainPID)||Number(values.MainPID)<1||!decimal(values.NRestarts)||
    !/^[0-9a-f]{32}$/i.test(values.InvocationID)||/^0{32}$/.test(values.InvocationID)||
    values.User!==expectedUser||values.WorkingDirectory!==settings[name].currentLink)
    throw Error(name + ': systemd service not running with the expected identity');
  return {pid:Number(values.MainPID),restarts:Number(values.NRestarts),invocation:values.InvocationID.toLowerCase()};
}
async function readServiceSnapshot(name, settings = targets, execute = runFile) {
  // Restrict systemctl queries to these two exact units, never neighboring services.
  if (!['staging','production'].includes(name) || settings[name].service!==targets[name].service)
    throw Error('Unexpected service identity');
  let output;
  try {
    output=await execute('systemctl',['show','--no-pager','--property='+serviceProperties.join(','),settings[name].service],
      {encoding:'utf8',timeout:5000,maxBuffer:16384,windowsHide:true});
  } catch { throw Error(name + ': systemd observation unavailable'); }
  return parseServiceSnapshot(output.stdout,name,settings);
}
function assertSameService(before, after, name) {
  if(before.pid!==after.pid||before.restarts!==after.restarts||before.invocation!==after.invocation)
    throw Error(name + ': service restarted or changed during readiness sampling');
}

async function checkOne(name, sha, samples, {
  fetchImpl = globalThis.fetch,
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)),
  settings = targets,
  systemd = false,
  observeService = readServiceSnapshot,
  verifyLayout = null,
} = {}) {
  const initial = systemd ? await observeService(name, settings) : null;
  const base = 'http://127.0.0.1:' + settings[name].port;
  for (let i = 0; i < samples; i++) {
    const data=await readProbe(name,base+'/api/health',200,fetchImpl);
    if(data?.status!=='ok'||data?.product!=='درس‌چین'||typeof data?.releaseSha!=='string'||data.releaseSha.toLowerCase()!==sha.toLowerCase())
      throw Error(name+': unexpected health status or release SHA');
    const missingBody=await readProbe(name,base+'/api/__darschin_release_probe_not_found__',404,fetchImpl);
    if(!missingBody||typeof missingBody!=='object'||Array.isArray(missingBody)||missingBody.success!==false||typeof missingBody.error!=='string')
      throw Error(name+': API 404 body must be valid JSON failure envelope');
    if(verifyLayout)verifyLayout();
    if (initial) assertSameService(initial, await observeService(name,settings),name);
    if (i + 1 < samples) await sleep(systemd ? 2000 : 250);
  }
  return {target: name, port: settings[name].port, sha, samples, ok: true, systemdVerified: Boolean(initial), filesystemVerified: Boolean(verifyLayout)};
}

async function verifyDeployment(input, deps = {}) {
  validateTargets(deps.settings || targets);
  if (!['staging', 'production'].includes(input.target) || !SHA.test(input.sha) ||
      !Number.isInteger(input.samples) || input.samples < 2 || input.samples > 10) {
    throw new Error('Invalid release verification request');
  }
  if ((input.systemd||input.filesystem) && input.check !== true) throw Error('Systemd/filesystem verification requires --check');
  const settings=deps.settings||targets;
  const observeLayout=deps.observeLayout||layoutSnapshot;
  const options={...deps,systemd:input.systemd===true};
  const result=[];
  let stagingLayout=null;
  async function checkTarget(name){
    let initial=null;
    if(input.filesystem){
      initial=observeLayout(name,input.sha,settings);
      if(name==='staging')stagingLayout=initial;
      else if(stagingLayout)assertSeparateLayouts(stagingLayout,initial);
    }
    const verifyLayout=initial?()=>assertSameLayout(initial,observeLayout(name,input.sha,settings),name):null;
    return checkOne(name,input.sha,input.samples,{...options,verifyLayout});
  }
  if(input.target==='production'){
    // Complete staging checks before probing production. Recheck staging layout
    // after production sampling to detect observed switches in either target.
    result.push(await checkTarget('staging'));
  }
  result.push(await checkTarget(input.target));
  if(input.target==='production'&&stagingLayout)assertSameLayout(stagingLayout,observeLayout('staging',input.sha,settings),'staging');
  return result;
}

if (require.main === module) {
  (async () => {
    try {
      const config = parseArgs(process.argv.slice(2));
      console.log(JSON.stringify(releasePlan(config), null, 2));
      if (!config.check) {
        console.log('DRY RUN: no files, services, databases, websites or VPS settings were changed.');
        return;
      }
      const result = await verifyDeployment(config);
      console.log('PASS: ' + result.map(x => x.target + ' release=' + x.sha + ' port=' + x.port + (x.systemdVerified ? ' systemd-stable' : ' HTTP-only') + (x.filesystemVerified ? ' filesystem-metadata-verified' : '')).join('; '));
    } catch (err) {
      console.error('FAIL: ' + (err instanceof Error ? err.message : 'release readiness check failed'));
      process.exitCode = 1;
    }
  })();
}
module.exports = {targets, isWithin, validateTargets, parseArgs, releasePlan, checkOne, verifyDeployment, parseServiceSnapshot, readServiceSnapshot, layoutSnapshot};
