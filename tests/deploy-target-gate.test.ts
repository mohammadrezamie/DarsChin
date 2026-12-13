import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, symlinkSync, unlinkSync, linkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

const require = createRequire(import.meta.url);
const gate = require('../scripts/deploy-target-gate.cjs');
const SHA = 'f'.repeat(40);
const cloned = () => JSON.parse(JSON.stringify(gate.targets));
const ok = (sha = SHA) => new Response(JSON.stringify({status:'ok',product:'درس‌چین',releaseSha:sha}),{
  status:200,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'},
});
const missing = () => new Response(JSON.stringify({success:false,error:'Not Found'}),{
  status:404,headers:{'content-type':'application/json','cache-control':'no-store'},
});

describe('isolated staging and production deployment gate', () => {
  it('defines separate staging/production services, ports, data and credentials', () => {
    expect(gate.validateTargets()).toBe(gate.targets);
    const {staging,production} = gate.targets;
    expect(staging.host).toBe('127.0.0.1');
    expect(production.host).toBe('127.0.0.1');
    for(const field of ['port','service','releaseRoot','currentLink','dataDir','envFile']){
      expect(staging[field]).not.toBe(production[field]);
    }
    expect(staging.port).toBe(3002);
    expect(production.port).toBe(3001);
  });

  it('refuses shared ports/services and nested persistent databases',()=>{
    const sharedPort=cloned();sharedPort.staging.port=3001;
    expect(()=>gate.validateTargets(sharedPort)).toThrow(/different ports/);
    const sharedService=cloned();sharedService.staging.service='darschyn.service';
    expect(()=>gate.validateTargets(sharedService)).toThrow(/different ports/);
    const sharedData=cloned();sharedData.staging.dataDir='/var/lib/darschyn/children';
    expect(()=>gate.validateTargets(sharedData)).toThrow(/Overlapping/);
    const nestedRelease=cloned();nestedRelease.staging.dataDir='/opt/darschyn-staging/releases/data';
    expect(()=>gate.validateTargets(nestedRelease)).toThrow(/outside release/);
  });

  it('rejects reverse nesting and aliases inside the same target',()=>{
    for(const [field,value] of [['dataDir','/opt/darschyn-staging'],['envFile','/var/lib/darschyn-staging/config'],['currentLink','/var/lib/darschyn-staging']]){
      const settings=cloned();settings.staging[field]=value;
      expect(()=>gate.validateTargets(settings)).toThrow(/overlapping local deployment paths/);
    }
  });

  it('rejects paths owned by TakinTech or the shared database',()=>{
    for(const p of ['/var/www/tna','/var/www/tna/data','/var/backups/tna/db','/var/lib/mysql','/etc/tna/production.env']){
      const settings=cloned();settings.staging.dataDir=p;
      expect(()=>gate.validateTargets(settings),p).toThrow(/Protected external infrastructure/);
    }
  });

  it('requires loopback, 40-character SHA and rejects --apply',()=>{
    const unsafe=cloned();unsafe.staging.host='0.0.0.0';
    expect(()=>gate.validateTargets(unsafe)).toThrow();
    expect(()=>gate.parseArgs(['--target','staging','--sha','1234567'])).toThrow(/Usage/);
    expect(()=>gate.parseArgs(['--target','production','--sha',SHA,'--apply'])).toThrow(/Usage/);
    expect(()=>gate.parseArgs(['--target','staging','--sha',SHA,'--samples','1'])).toThrow(/Usage/);
  });

  it('prints a read-only dry run by default',()=>{
    const args=gate.parseArgs(['--target','staging','--sha',SHA]);
    const plan=gate.releasePlan(args);
    expect(args.check).toBe(false);
    expect(plan.mode).toContain('dry-run');
    expect(plan.dataDir).toBe('/var/lib/darschyn-staging');
    expect(plan).not.toHaveProperty('credentials');
  });

  it('checks staging repeatedly for matching health and JSON 404',async()=>{
    const urls:string[]=[];
    const x=await gate.verifyDeployment({target:'staging',sha:SHA,samples:3},{
      fetchImpl:async (url:string)=>{urls.push(url);return url.endsWith('/api/health')?ok():missing();},
      sleep:async()=>{},
    });
    expect(x).toHaveLength(1);
    expect(urls).toHaveLength(6);
    expect(urls.every(u=>u.startsWith('http://127.0.0.1:3002/api/'))).toBe(true);
  });

  it('checks the exact SHA on staging before any production request',async()=>{
    const urls:string[]=[];
    const x=await gate.verifyDeployment({target:'production',sha:SHA,samples:2},{
      fetchImpl:async(url:string)=>{urls.push(url);return url.endsWith('/api/health')?ok():missing();},
      sleep:async()=>{},
    });
    expect(x.map((o:{target:string})=>o.target)).toEqual(['staging','production']);
    expect(urls).toHaveLength(8);
    expect(urls.slice(0,4).every(u=>u.includes(':3002/'))).toBe(true);
    expect(urls.slice(4).every(u=>u.includes(':3001/'))).toBe(true);
  });

  it('refuses a production check when staging has a different SHA',async()=>{
    const urls:string[]=[];
    await expect(gate.verifyDeployment({target:'production',sha:SHA,samples:2},{
      fetchImpl:async(url:string)=>{urls.push(url);return url.endsWith('/api/health')?ok('0'.repeat(40)):missing();},
      sleep:async()=>{},
    })).rejects.toThrow(/release SHA/);
    expect(urls.every(u=>u.includes(':3002/'))).toBe(true);
  });

  it('rejects frontend HTML being served for an unknown API route',async()=>{
    await expect(gate.verifyDeployment({target:'staging',sha:SHA,samples:2},{
      fetchImpl:async(url:string)=>url.endsWith('/api/health')?ok():new Response('<html>SPA</html>',{
        status:200,headers:{'content-type':'text/html'},
      }),
      sleep:async()=>{},
    })).rejects.toThrow(/JSON 404/);
  });

  it('rejects an invalid 404 body even if Content-Type pretends to be JSON',async()=>{
    await expect(gate.verifyDeployment({target:'staging',sha:SHA,samples:2},{
      fetchImpl:async(url:string)=>url.endsWith('/api/health')?ok():new Response('<html>not JSON</html>',{
        status:404,headers:{'content-type':'application/json','cache-control':'no-store'},
      }),
      sleep:async()=>{},
    })).rejects.toThrow(/valid JSON/);
  });

  it('never follows HTTP redirects or accepts spoofed JSON content types',async()=>{
    const options:RequestInit[]=[];
    await gate.verifyDeployment({target:'staging',sha:SHA,samples:2},{
      fetchImpl:async(url:string,init:RequestInit)=>{options.push(init);return url.endsWith('/api/health')?ok():missing();},
      sleep:async()=>{},
    });
    expect(options.every(o=>o.redirect==='error')).toBe(true);
    await expect(gate.verifyDeployment({target:'staging',sha:SHA,samples:2},{
      fetchImpl:async()=>new Response('{}',{status:200,headers:{'content-type':'text/application/json-spoof'}}),
      sleep:async()=>{},
    })).rejects.toThrow(/HTTP 200 JSON/);
    await expect(gate.verifyDeployment({target:'staging',sha:SHA,samples:2},{
      fetchImpl:async()=>new Response(JSON.stringify({status:'ok',product:'درس‌چین',releaseSha:123}),{status:200,headers:{'content-type':'application/json','cache-control':'no-store'}}),
      sleep:async()=>{},
    })).rejects.toThrow(/release SHA/);
  });

  it('fails closed when the staging service is unreachable',async()=>{
    await expect(gate.verifyDeployment({target:'staging',sha:SHA,samples:2},{
      fetchImpl:async()=>{throw new Error('connection refused');},
      sleep:async()=>{},
    })).rejects.toThrow(/loopback probe unavailable/);
  });

  it('uses real ephemeral HTTP listeners for stage-then-production verification and fail-closed mismatch',async()=>{
    const settings=cloned();
    let wrongStage=false;
    let productionRequests=0;
    const serve=async(kind:'staging'|'production')=>{
      const server=createServer((req,res)=>{
        if(kind==='production')productionRequests+=1;
        const health=req.url==='/api/health';
        res.writeHead(health?200:404,{'content-type':'application/json','cache-control':'no-store'});
        res.end(JSON.stringify(health
          ? {status:'ok',product:'درس‌چین',releaseSha:kind==='staging'&&wrongStage?'0'.repeat(40):SHA}
          : {success:false,error:'not found'}));
      });
      await new Promise<void>((resolve,reject)=>{
        server.once('error',reject);
        server.listen(0,'127.0.0.1',resolve);
      });
      settings[kind].port=(server.address() as AddressInfo).port;
      return server;
    };
    const staging=await serve('staging');
    const production=await serve('production');
    try{
      const verified=await gate.verifyDeployment({target:'production',sha:SHA,samples:2},{
        settings,sleep:async()=>{},
      });
      expect(verified.map((row:{target:string})=>row.target)).toEqual(['staging','production']);
      expect(productionRequests).toBeGreaterThan(0);
      const before=productionRequests;
      wrongStage=true;
      await expect(gate.verifyDeployment({target:'production',sha:SHA,samples:2},{
        settings,sleep:async()=>{},
      })).rejects.toThrow(/release SHA/);
      expect(productionRequests).toBe(before);
    }finally{
      await Promise.all([staging,production].map(server=>
        new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()))));
    }
  });

  it('ships a staging-only hardened service and excludes the TNA VPS paths',()=>{
    const unit=readFileSync(resolve(process.cwd(),'deploy/darschyn-staging.service.example'),'utf8');
    expect(unit).toContain('EnvironmentFile=/etc/darschyn/staging.env');
    expect(unit).toContain('WorkingDirectory=/opt/darschyn-staging/current');
    expect(unit).toContain('Environment=PORT=3002');
    expect(unit).toContain('Environment=HOST=127.0.0.1');
    expect(unit).toContain('ReadWritePaths=/var/lib/darschyn-staging');
    expect(unit).not.toContain('/var/www/tna');
  });
});

describe('direct systemd stability is an opt-in read-only release gate',()=>{
  const snapshot=(name:'staging'|'production'='staging', overrides:Record<string,string>={})=>{
    const values={LoadState:'loaded',ActiveState:'active',SubState:'running',MainPID:'123',NRestarts:'2',
      InvocationID:'1'.repeat(32),User:name==='staging'?'darschyn-staging':'darschyn',
      WorkingDirectory:gate.targets[name].currentLink,...overrides};
    return Object.entries(values).map(([k,v])=>k+'='+v).join('\n')+'\n';
  };
  it('requires explicit check, refuses duplicate flags and leaves HTTP-only default intact',()=>{
    expect(()=>gate.parseArgs(['--target','staging','--sha',SHA,'--systemd'])).toThrow();
    expect(()=>gate.parseArgs(['--target','staging','--sha',SHA,'--check','--check'])).toThrow();
    expect(gate.parseArgs(['--target','staging','--sha',SHA,'--check','--systemd']).systemd).toBe(true);
    expect(gate.parseArgs(['--target','staging','--sha',SHA,'--check']).systemd).toBe(false);
  });
  it('rejects unloaded, inactive, restarting, wrong account/path and malformed unit properties',()=>{
    expect(gate.parseServiceSnapshot(snapshot(),'staging')).toEqual({pid:123,restarts:2,invocation:'1'.repeat(32)});
    for(const override of [{LoadState:'not-found'},{ActiveState:'failed'},{SubState:'auto-restart'},{MainPID:'0'},
      {NRestarts:'-1'},{InvocationID:'0'.repeat(32)},{User:'root'},{WorkingDirectory:'/opt/other/current'}])
      expect(()=>gate.parseServiceSnapshot(snapshot('staging',override),'staging')).toThrow();
    expect(()=>gate.parseServiceSnapshot(snapshot()+'MainPID=1\n','staging')).toThrow();
    expect(()=>gate.parseServiceSnapshot(snapshot()+'Environment=private\n','staging')).toThrow();
  });
  it('queries only the canonical unit and bounded nonsecret properties without a shell',async()=>{
    const calls:unknown[][]=[];
    const execute=async (...args:unknown[])=>{calls.push(args);return {stdout:snapshot(),stderr:''};};
    expect(await gate.readServiceSnapshot('staging',gate.targets,execute)).toHaveProperty('pid',123);
    expect(calls[0][0]).toBe('systemctl');
    expect(calls[0][1]).toEqual(['show','--no-pager','--property=LoadState,ActiveState,SubState,MainPID,NRestarts,InvocationID,User,WorkingDirectory','darschyn-staging.service']);
    const wrong=cloned();wrong.staging.service='unrelated.service';
    await expect(gate.readServiceSnapshot('staging',wrong,execute)).rejects.toThrow(/Unexpected service identity/);
    expect(calls).toHaveLength(1);
    await expect(gate.readServiceSnapshot('staging',gate.targets,async()=>{throw Error('private command output')})).rejects.toThrow('staging: systemd observation unavailable');
  });
  it('samples process identity before and after each HTTP pair without touching systemd on HTTP-only checks',async()=>{
    const observed:string[]=[],delays:number[]=[];
    const deps={fetchImpl:async(url:string)=>url.endsWith('/api/health')?ok():missing(),
      sleep:async(ms:number)=>{delays.push(ms);},
      observeService:async(name:'staging'|'production')=>{observed.push(name);return gate.parseServiceSnapshot(snapshot(name),name);}};
    const results=await gate.verifyDeployment({target:'production',sha:SHA,samples:2,check:true,systemd:true},deps);
    expect(observed).toEqual(['staging','staging','staging','production','production','production']);
    expect(delays).toEqual([2000,2000]);
    expect(results.every((r:{systemdVerified:boolean})=>r.systemdVerified)).toBe(true);
    observed.length=0;
    await gate.verifyDeployment({target:'staging',sha:SHA,samples:2},deps);
    expect(observed).toEqual([]);
  });
  it('refuses production HTTP when staging restarts despite healthy HTTP',async()=>{
    for(const changed of [{pid:456,restarts:2,invocation:'1'.repeat(32)},{pid:123,restarts:3,invocation:'1'.repeat(32)},{pid:123,restarts:2,invocation:'2'.repeat(32)}]){
      let reads=0;const urls:string[]=[];
      await expect(gate.verifyDeployment({target:'production',sha:SHA,samples:2,check:true,systemd:true},{
        observeService:async()=>++reads===1?{pid:123,restarts:2,invocation:'1'.repeat(32)}:changed,
        fetchImpl:async(url:string)=>{urls.push(url);return url.endsWith('/api/health')?ok():missing();},
        sleep:async()=>{},
      })).rejects.toThrow(/service restarted or changed/);
      expect(urls.length).toBeGreaterThan(0);
      expect(urls.every(u=>u.includes(':3002/'))).toBe(true);
    }
  });
  it('aligns direct-systemd production and Nginx examples while leaving Docker port independent',()=>{
    const unit=readFileSync(resolve(process.cwd(),'deploy/darschyn.service.example'),'utf8');
    const proxy=readFileSync(resolve(process.cwd(),'deploy/nginx-darschyn.conf.example'),'utf8');
    expect(unit).toContain('Environment=PORT='+gate.targets.production.port);
    expect(unit).toContain('Environment=DARSCHYN_DATA_DIR='+gate.targets.production.dataDir);
    expect(unit).toContain('ExecStartPre=/usr/bin/test -d '+gate.targets.production.dataDir);
    expect(unit).toContain('StartLimitBurst=4');
    expect(proxy.match(/proxy_pass http:\/\/127\.0\.0\.1:3001/g)).toHaveLength(2);
    expect(readFileSync(resolve(process.cwd(),'deploy/Caddyfile'),'utf8')).toContain('reverse_proxy darschin:3000');
  });
});

describe('read-only filesystem and bounded HTTP release evidence',()=>{
  function fixture(){
    const root=mkdtempSync(resolve(tmpdir(),'vahedchi-layout-'));
    const settings=cloned();
    for(const name of ['staging','production']){
      const base=resolve(root,name);
      const target=settings[name];
      Object.assign(target,{releaseRoot:resolve(base,'releases'),dataDir:resolve(base,'data'),envFile:resolve(base,'config'),currentLink:resolve(base,'current')});
      mkdirSync(resolve(target.releaseRoot,SHA),{recursive:true});
      mkdirSync(target.dataDir);
      writeFileSync(target.envFile,'synthetic-only');
      symlinkSync(resolve(target.releaseRoot,SHA),target.currentLink,'dir');
    }
    return {settings,cleanup:()=>rmSync(root,{recursive:true,force:true})};
  }
  const input={target:'production',sha:SHA,samples:2,check:true,filesystem:true};
  const fetchImpl=async(url:string)=>url.endsWith('/api/health')?ok():missing();
  const sleep=async()=>{};
  it('requires explicit --check for filesystem metadata and never inspects layout by default',async()=>{
    expect(()=>gate.parseArgs(['--target','staging','--sha',SHA,'--filesystem'])).toThrow();
    expect(gate.parseArgs(['--target','staging','--sha',SHA,'--check','--filesystem']).filesystem).toBe(true);
    const results=await gate.verifyDeployment({target:'staging',sha:SHA,samples:2},{fetchImpl,sleep,observeLayout:()=>{throw Error('must not inspect');}});
    expect(results[0].filesystemVerified).toBe(false);
  });
  it('qualifies real isolated disposable directories and direct exact-SHA links',async()=>{
    const f=fixture();
    try{
      const results=await gate.verifyDeployment(input,{settings:f.settings,fetchImpl,sleep});
      expect(results.map((x:any)=>[x.target,x.filesystemVerified])).toEqual([['staging',true],['production',true]]);
    }finally{f.cleanup();}
  });
  it('refuses wrong release links, directory symlinks, and hard-linked configuration before any staging HTTP request',async()=>{
    for(const mutate of [
      (s:any)=>{unlinkSync(s.staging.currentLink);symlinkSync(s.production.releaseRoot,s.staging.currentLink,'dir');},
      (s:any)=>{rmSync(s.staging.dataDir,{recursive:true});symlinkSync(s.production.dataDir,s.staging.dataDir,'dir');},
      (s:any)=>{unlinkSync(s.staging.envFile);linkSync(s.production.envFile,s.staging.envFile);},
      (s:any)=>{rmSync(s.staging.dataDir,{recursive:true});const parent=resolve(s.staging.dataDir,'..','alias');symlinkSync(resolve(s.production.dataDir,'..'),parent,'dir');s.staging.dataDir=resolve(parent,'data');},
    ]){
      const f=fixture();let calls=0;
      try{
        mutate(f.settings);
        await expect(gate.verifyDeployment(input,{settings:f.settings,sleep,fetchImpl:async(url:string)=>{calls++;return fetchImpl(url);}})).rejects.toThrow(/filesystem layout/);
        expect(calls).toBe(0);
      }finally{f.cleanup();}
    }
  });
  it('blocks production probing on observed staging layout changes or cross-target inode aliases',async()=>{
    for(const alias of [false,true]){
      let reads=0;const urls:string[]=[];
      await expect(gate.verifyDeployment(input,{sleep,fetchImpl:async(url:string)=>{urls.push(url);return fetchImpl(url);},
        observeLayout:(name:string)=>({identities:[name==='staging'?(alias||++reads===1?'1:1':'1:2'):'1:1'],linkIdentity:'stable'}),
      })).rejects.toThrow(alias?/aliases overlap/:/layout changed/);
      expect(urls.length).toBeGreaterThan(0);
      expect(urls.every(u=>u.includes(':3002/'))).toBe(true);
    }
  });
  it('rejects cacheable health, malformed failure envelopes, oversized declared or streamed JSON and invalid UTF-8',async()=>{
    const headers={'content-type':'application/json','cache-control':'no-store'};
    for(const response of [
      ()=>new Response(JSON.stringify({status:'ok',product:'درس‌چین',releaseSha:SHA}),{headers:{'content-type':'application/json'}}),
      ()=>new Response('{}',{headers:{...headers,'content-length':'65537'}}),
      ()=>new Response(' '.repeat(65537),{headers}),
      ()=>new Response(new Uint8Array([0xff]),{headers}),
    ]){
      await expect(gate.verifyDeployment({target:'staging',sha:SHA,samples:2},{sleep,fetchImpl:async()=>response()})).rejects.toThrow(/non-cacheable|bounded valid JSON/);
    }
    await expect(gate.verifyDeployment({target:'staging',sha:SHA,samples:2},{sleep,fetchImpl:async(url:string)=>url.endsWith('/api/health')?ok():new Response('{}',{status:404,headers})})).rejects.toThrow(/failure envelope/);
  });
  it('does not disclose fetch exception details',async()=>{
    await expect(gate.verifyDeployment({target:'staging',sha:SHA,samples:2},{sleep,fetchImpl:async()=>{throw Error('synthetic private response');}})).rejects.toThrow(/^staging: loopback probe unavailable$/);
  });
});
