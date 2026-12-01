const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const source=fs.readFileSync(path.join(__dirname,'../scripts/loon-cmcc-checkin.js'),'utf8');
const fixed=Date.parse('2026-12-01T03:00:00Z');class Clock extends Date {constructor(...args){super(...(args.length?args:[fixed]));}static now(){return fixed;}}
const secret='synthetic-session-private';const stored={cookie:'_zw_kvani5r=synthetic-waf; QWHD_SESSION_TOKEN='+secret,headers:{'user-agent':'synthetic'},capturedAt:'2026-11-15T00:00:00Z'};
function envelope(status){return {code:'SUCCESS',success:true,status:null,data:{markstatus:[{date:'20261201',status:String(status)}]}};}
function run(initial={},request=null,response=null,server=null,arg='mode=cron'){
 let data={...initial},calls=[],notices=[],logs=[];
 return new Promise(resolve=>{let ctx={Date:Clock,$argument:arg,console:{log:x=>logs.push(x)},$persistentStore:{read:k=>data[k]??null,write:(v,k)=>(data[k]=v,true)},$notification:{post:(...a)=>notices.push(a)},$httpClient:{post:(o,cb)=>{
 const p=o.url.slice('https://wx.10086.cn/qwhdhub/api/mark/'.length);assert(['mark31/markstatus','mark31/domark'].includes(p));assert.equal(o.timeout,12000);assert.equal(o['auto-cookie'],false);assert.equal(o['auto-redirect'],false);assert(!o.headers.Host);calls.push(p);server?server(p,o,cb):cb('unexpected network');}},$done:()=>{assert(!JSON.stringify(logs).includes(secret));assert(!JSON.stringify(notices).includes(secret));resolve({data,calls,notices,logs});}};
 if(request)ctx.$request=request;if(response)ctx.$response=response;vm.runInNewContext(source,ctx);});
}
(async()=>{
 const req={url:'https://wx.10086.cn/qwhdhub/api/mark/mark31/markstatus',headers:{Cookie:'_zw_kvani5r=synthetic-waf',Referer:'https://wx.10086.cn/qwhdhub/qwhdmark/1021122301?ticket=private-ticket'}};
 const resp={status:200,headers:{'Set-Cookie':'qwhd_center_router=; Max-Age=0, qwhd_center_router=route; Path=/, QWHD_SESSION_TOKEN='+secret+'; Expires=Wed, 02 Dec 2026 03:00:00 GMT; HttpOnly'},body:JSON.stringify(envelope(0))};
 let x=await run({},req,resp);let c=JSON.parse(x.data.gzd_cmcc_credentials);assert(c.cookie.includes('QWHD_SESSION_TOKEN='+secret));assert(c.cookie.includes('qwhd_center_router=route'));assert(!c.headers.referer.includes('?'));assert.equal(x.calls.length,0);
 x=await run({},req,{...resp,headers:{'set-cookie':['qwhd_center_router=route; Path=/', 'QWHD_SESSION_TOKEN='+secret+'; HttpOnly']}});assert(JSON.parse(x.data.gzd_cmcc_credentials).cookie.includes(secret));
 const base={gzd_cmcc_credentials:JSON.stringify(stored)};
 x=await run(base,req,{...resp,status:401});assert.equal(x.data.gzd_cmcc_credentials,base.gzd_cmcc_credentials);
 x=await run({}, {...req,url:'https://evil.test/qwhdhub/api/mark/mark31/markstatus'},resp);assert(!x.data.gzd_cmcc_credentials);
 x=await run({},req,{...resp,headers:{}});assert(!x.data.gzd_cmcc_credentials);
 x=await run(base,null,null,(p,o,cb)=>cb(null,{status:200},JSON.stringify(envelope(1))));assert.deepEqual(x.calls,['mark31/markstatus']);assert.equal(JSON.parse(x.data.gzd_cmcc_last_result).status,'success');
 let signed=false;const signServer=(p,o,cb)=>{if(p==='mark31/domark'){assert.deepEqual(JSON.parse(o.body),{date:'20261201'});signed=true;return cb(null,{status:200},JSON.stringify({code:'SUCCESS',success:true,status:'PRIZE_NO_CONFIG',msg:'未配置对应奖品',data:{}}));}cb(null,{status:200},JSON.stringify(envelope(signed?1:0)));};
 x=await run(base,null,null,signServer);assert.deepEqual(x.calls,['mark31/markstatus','mark31/domark','mark31/markstatus']);assert.equal(JSON.parse(x.data.gzd_cmcc_last_result).status,'success');assert(JSON.parse(x.data.gzd_cmcc_last_result).text.includes('未配置'));
 // A timed-out submission that actually succeeded is confirmed by readback.
 signed=false;x=await run(base,null,null,(p,o,cb)=>{if(p==='mark31/domark'){signed=true;cb('timeout');}else cb(null,{status:200},JSON.stringify(envelope(signed?1:0)));});assert.equal(JSON.parse(x.data.gzd_cmcc_last_result).status,'success');
 // Uncertain submissions cannot be repeated by the next scheduled run.
 let submits=0;const uncertain=(p,o,cb)=>{if(p==='mark31/domark'){submits++;cb('timeout');}else cb(null,{status:200},JSON.stringify(envelope(0)));};
 x=await run(base,null,null,uncertain);assert.equal(JSON.parse(x.data.gzd_cmcc_last_result).status,'failure');await run(x.data,null,null,uncertain);assert.equal(submits,1);
 x=await run(base,null,null,(p,o,cb)=>cb(null,{status:200},JSON.stringify({code:'SUCCESS',success:true,data:{markstatus:[]}})));assert.deepEqual(x.calls,['mark31/markstatus']);assert.equal(JSON.parse(x.data.gzd_cmcc_last_result).status,'failure');
 x=await run(base,null,null,(p,o,cb)=>cb(null,{status:302},''));assert.equal(x.calls.length,1);assert.equal(JSON.parse(x.data.gzd_cmcc_last_result).status,'failure');
 x=await run({...base,gzd_cmcc_lock:JSON.stringify({at:fixed,id:'other'})});assert.equal(x.calls.length,0);
 x=await run({...base,gzd_cmcc:JSON.stringify({enabled:false})});assert.equal(x.calls.length,0);
 x=await run();assert.equal(x.calls.length,0);assert(x.notices.length);
 x=await run(base,null,null,null,'mode=notify-test');assert.equal(x.calls.length,0);assert(x.notices.length);
 const allBox=JSON.parse(fs.readFileSync(path.join(__dirname,'../boxjs/signin.boxjs.json')));assert.equal(allBox.apps.filter(a=>a.id==='gzd_cmcc').length,1);
 assert(!source.includes('taskAward/'));assert(!source.includes('redoMark'));
 // Multiline Set-Cookie is valid capture input too.
 x=await run({},req,{...resp,headers:{'set-cookie':'qwhd_center_router=route; Path=/\nQWHD_SESSION_TOKEN='+secret+'; HttpOnly'}});assert(JSON.parse(x.data.gzd_cmcc_credentials).cookie.includes(secret));
 // Request and HTML landing captures are candidates, not trusted credentials.
 const landing={url:'https://wx.10086.cn/qwhdhub/qwhdmark/1021122301',headers:{Cookie:'QWHD_SESSION_TOKEN='+secret}};
 x=await run({},landing);assert(x.data.gzd_cmcc_candidate);assert(!x.data.gzd_cmcc_credentials);assert(x.data.gzd_cmcc_capture_seen_at);
 let pending=x.data;
 x=await run(pending,null,null,(p,o,cb)=>cb(null,{status:200},JSON.stringify(envelope(1))));assert(x.data.gzd_cmcc_credentials);assert.equal(x.data.gzd_cmcc_candidate,'');assert.equal(JSON.parse(x.data.gzd_cmcc_last_result).status,'success');
 x=await run({},landing,{status:302,headers:{'Set-Cookie':'QWHD_SESSION_TOKEN='+secret},body:''});assert(x.data.gzd_cmcc_candidate);assert(!x.data.gzd_cmcc_credentials);
 // Invalid candidates must not destroy a working saved session.
 x=await run({...base,gzd_cmcc_candidate:JSON.stringify({cookie:'QWHD_SESSION_TOKEN=bad-candidate',headers:{}})},null,null,(p,o,cb)=>{if(o.headers.Cookie.includes('bad-candidate'))return cb(null,{status:401},'');cb(null,{status:200},JSON.stringify(envelope(1)));});assert.equal(JSON.parse(x.data.gzd_cmcc_last_result).status,'success');assert.equal(JSON.parse(x.data.gzd_cmcc_credentials).cookie,stored.cookie);
 x=await run({},null,null,null,'mode=diagnose');assert.equal(x.calls.length,0);assert(x.notices.some(n=>n.join('').includes('尚未命中')));
 console.log('Additional checks passed: multiline cookies, request/landing candidate capture, validation and fallback, empty-state diagnostics');
 console.log('15 CMCC groups passed: response-cookie capture, cookie arrays/expiry, privacy, host guard, old credentials, verified sign-in/no-prize, timeout readback, no repeat submits, unknown schema, auth errors, locks/settings, notifications and merge');
})();
