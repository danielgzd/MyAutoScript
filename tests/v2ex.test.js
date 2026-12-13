const fs=require('fs'),vm=require('vm'),assert=require('assert');const source=fs.readFileSync(__dirname+'/../scripts/loon-v2ex-checkin.js','utf8');
const now=Date.parse('2026-12-12T01:00:00Z');class Clock extends Date{constructor(...x){super(...(x.length?x:[now]));}static now(){return now;}}
const secrets=['synthetic-cookie-A','synthetic-cookie-B'];
const page=(name,body)=>'<!doctype html><html><div id="Top"><a href="/" class="top">首页</a><a href="/member/'+name+'" class="top">'+name+'</a><a href="/settings" class="top">设置</a></div><div id="Wrapper">'+body+'</div></html>';
const unsigned=name=>page(name,'<input type="button" value="领取 X 铜币" onclick="location.href = \'/mission/daily/redeem?once=12345\';">');
const claimed=name=>page(name,'每日登录奖励已领取，已连续登录 3 天');
const account=(username,cookie)=>({username,origin:'https://v2ex.com',cookie:'A2='+cookie,ua:'synthetic-agent',capturedAt:'2026-12-11T01:00:00Z'});
const alice=account('Alice',secrets[0]),bob=account('Bob',secrets[1]);
function execute(initial={},request=null,response=null,server=null,arg='mode=manual'){
 let data={...initial},calls=[],logs=[],notices=[];
 return new Promise(resolve=>{
  const context={Date:Clock,$argument:arg,console:{log:x=>logs.push(x)},$persistentStore:{read:k=>data[k]??null,write:(v,k)=>(data[k]=v,true)},$notification:{post:(...x)=>notices.push(x)},$done:()=>{for(const s of secrets){assert(!JSON.stringify(logs).includes(s));assert(!JSON.stringify(notices).includes(s));}resolve({data,calls,logs,notices});},$httpClient:{get:(o,cb)=>{const u=new URL(o.url);assert(['v2ex.com','www.v2ex.com'].includes(u.hostname));assert(/^\/mission\/daily(?:\/redeem)?$/.test(u.pathname));assert.equal(o['auto-cookie'],false);assert.equal(o['auto-redirect'],false);assert(o.timeout<=12000);calls.push(o);if(server)server(o,cb);else cb('unexpected-network');}}};
  if(request)context.$request=request;if(response)context.$response=response;vm.runInNewContext(source,context);
 });
}
const req=(name,cookie)=>({url:'https://v2ex.com/mission/daily',headers:{Cookie:'A2='+cookie,'User-Agent':'synthetic-agent'}});
const resp=html=>({status:200,headers:{'Content-Type':'text/html'},body:html});
const base={gzd_v2ex_accounts:JSON.stringify([alice,bob])};
(async()=>{
 let x=await execute({},req('Alice',secrets[0]),resp(unsigned('Alice')));assert.equal(JSON.parse(x.data.gzd_v2ex_accounts)[0].username,'Alice');assert.equal(x.calls.length,0);
 x=await execute(x.data,req('Bob',secrets[1]),resp(unsigned('Bob')));assert.equal(JSON.parse(x.data.gzd_v2ex_accounts).length,2);
 x=await execute(x.data,req('Alice',secrets[0]),resp(claimed('Alice')));assert.equal(JSON.parse(x.data.gzd_v2ex_accounts).length,2);
 let old=x.data.gzd_v2ex_accounts;
 x=await execute(x.data,{...req('Alice',secrets[0]),url:'https://evil.test/mission/daily'},resp(unsigned('Mallory')));assert.equal(x.data.gzd_v2ex_accounts,old);
 x=await execute(x.data,req('Alice',secrets[0]),resp('<!doctype html><a href="/member/Other">Other</a><p>请登录</p>'));assert.equal(x.data.gzd_v2ex_accounts,old);
 x=await execute(x.data,req('Alice',secrets[0]),{status:403,headers:{},body:unsigned('Alice')});assert.equal(x.data.gzd_v2ex_accounts,old);
 x=await execute(x.data,req('Alice',secrets[0]),{status:200,headers:{'Content-Type':'application/javascript'},body:'console.log("static")'});assert.equal(x.data.gzd_v2ex_accounts,old);
 const state={Alice:false,Bob:false};let submits=0;
 function server(o,cb){const user=o.headers.Cookie.includes(secrets[0])?'Alice':'Bob';assert(o.headers.Cookie.includes(user==='Alice'?secrets[0]:secrets[1]));if(o.url.includes('/redeem?')){submits++;state[user]=true;return cb(null,{status:302,headers:{Location:'/mission/daily'}},'');}cb(null,{status:200,headers:{}},state[user]?claimed(user):unsigned(user));}
 x=await execute(base,null,null,server,'mode=cron');assert.equal(submits,2);assert.equal(JSON.parse(x.data.gzd_v2ex_state).alice.status,'verified');assert.equal(JSON.parse(x.data.gzd_v2ex_state).bob.status,'verified');
 const again=await execute(x.data,null,null,server,'mode=cron');assert.equal(again.calls.length,0);assert.equal(submits,2);
 x=await execute(base,null,null,(o,cb)=>{if(o.headers.Cookie.includes(secrets[0]))return cb(null,{status:302,headers:{Location:'/signin'}},'');cb(null,{status:200,headers:{}},claimed('Bob'));});assert.equal(JSON.parse(x.data.gzd_v2ex_last_result).status,'partial_or_failure');assert.equal(JSON.parse(x.data.gzd_v2ex_state).bob.status,'verified');
 x=await execute({gzd_v2ex_accounts:JSON.stringify([alice])},null,null,(o,cb)=>cb(null,{status:200,headers:{}},unsigned('Bob')));assert.equal(x.calls.length,1);assert(!x.calls.some(o=>o.url.includes('/redeem')));
 x=await execute({...base,gzd_v2ex:JSON.stringify({disabled_accounts:'Alice'})},null,null,(o,cb)=>{assert(o.headers.Cookie.includes(secrets[1]));cb(null,{status:200,headers:{}},claimed('Bob'));});assert.equal(x.calls.length,1);
 x=await execute({...base,gzd_v2ex:JSON.stringify({delete_accounts:'Alice'})},null,null,(o,cb)=>cb(null,{status:200,headers:{}},claimed('Bob')));assert.deepEqual(JSON.parse(x.data.gzd_v2ex_accounts).map(a=>a.username),['Bob']);assert.equal(JSON.parse(x.data.gzd_v2ex).delete_accounts,'');
 const one={gzd_v2ex_accounts:JSON.stringify([alice])};let mutations=0;
 const uncertain=(o,cb)=>{if(o.url.includes('/redeem')){mutations++;cb('timeout');}else cb(null,{status:200,headers:{}},unsigned('Alice'));};
 x=await execute(one,null,null,uncertain);await execute(x.data,null,null,uncertain);assert.equal(mutations,1);
 x=await execute(one,null,null,(o,cb)=>cb(null,{status:302,headers:{Location:'https://evil.test/mission/daily'}},''));assert.equal(x.calls.length,1);
 x=await execute({...base,gzd_v2ex:JSON.stringify({enabled:false})});assert.equal(x.calls.length,0);
 x=await execute(base,null,null,null,'mode=notify-test');assert.equal(x.calls.length,0);assert(x.notices.length);
 x=await execute();assert.equal(x.calls.length,0);assert(x.notices.length);
 x=await execute({},req('Alice',secrets[0]));assert(x.data.gzd_v2ex_request_seen_at);assert(!x.data.gzd_v2ex_accounts);
 x=await execute({},req('Alice',secrets[0]),{status:304,headers:{},body:''});assert(x.data.gzd_v2ex_response_seen_at);assert(x.data.gzd_v2ex_capture_status.includes('304'));assert(!x.data.gzd_v2ex_accounts);
 x=await execute(base,null,null,null,'mode=diagnose');assert.equal(x.calls.length,0);assert(x.notices.some(n=>n.join('').includes('v2ex2')));
 x=await execute(one,null,null,(o,cb)=>cb(null,{status:200,headers:{}},page('Alice','Daily login reward has been claimed')));assert.equal(JSON.parse(x.data.gzd_v2ex_state).alice.status,'verified');assert.equal(x.calls.length,1);
 console.log('Capture diagnostics checks passed: request hit, cached response, no-secret manual diagnostics, English claimed marker');
 console.log('18 V2EX groups passed: multi-account capture/update, HTML-only and host guards, per-account cookies, independent failures, identity mismatch, dedup, enable/remove, uncertain claims, redirect guard, notifications and privacy');
})();
