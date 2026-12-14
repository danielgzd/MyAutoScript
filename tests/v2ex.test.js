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
 let x;
 for (const response of [null,resp(unsigned('Alice')),{status:304,headers:{},body:''}]) { x=await execute(base,req('Alice',secrets[0]),response);assert.deepEqual(x.data,base);assert.equal(x.calls.length,0);assert.equal(x.notices.length,0); }
 x=await execute({},req('Alice',secrets[0]),resp(unsigned('Alice')),null,'mode=capture-only');assert.equal(JSON.parse(x.data.gzd_v2ex_accounts)[0].username,'Alice');
 x=await execute(x.data,req('Bob',secrets[1]),resp(unsigned('Bob')),null,'mode=capture-only');assert.equal(JSON.parse(x.data.gzd_v2ex_accounts).length,2);
 const saved=x.data.gzd_v2ex_accounts;
 x=await execute(x.data,{url:'https://v2ex.com/signin',headers:{Cookie:'A2='+secrets[0]}},resp(unsigned('Alice')),null,'mode=capture-only');assert.equal(x.data.gzd_v2ex_accounts,saved);assert.equal(x.calls.length,0);
 x=await execute(x.data,{url:'https://v2ex.com/_captcha?once=123',headers:{}},resp(unsigned('Alice')),null,'mode=capture-only');assert.equal(x.data.gzd_v2ex_accounts,saved);
 x=await execute({},req('Alice',secrets[0]),{status:200,headers:{'Content-Type':'text/html','Set-Cookie':['A2=bad; Domain=evil.test; Path=/','A2=scoped; Path=/signin','aux=ok; Path=/']},body:unsigned('Alice')},null,'mode=capture-only');assert(JSON.parse(x.data.gzd_v2ex_accounts)[0].cookie.includes('A2='+secrets[0]));assert(JSON.parse(x.data.gzd_v2ex_accounts)[0].cookie.includes('aux=ok'));
 x=await execute({},{url:'https://v2ex.com/mission/daily',headers:{Cookie:'other=value'}},resp(unsigned('Alice')),null,'mode=capture-only');assert(!x.data.gzd_v2ex_accounts);
 x=await execute({}, {...req('Alice',secrets[0]),url:'https://v2ex.com/'},resp(unsigned('Alice')),null,'mode=capture-only');assert.equal(JSON.parse(x.data.gzd_v2ex_accounts).length,1);assert(x.notices.length);
 x=await execute(x.data,{...req('Bob',secrets[1]),url:'https://v2ex.com/balance'},resp(unsigned('Bob')),null,'mode=capture-only');assert.equal(JSON.parse(x.data.gzd_v2ex_accounts).length,2);assert(x.notices.length);
 x=await execute(x.data,{...req('Bob',secrets[1]),url:'https://v2ex.com/settings'},resp(unsigned('Bob')),null,'mode=capture-only');assert.equal(JSON.parse(x.data.gzd_v2ex_accounts).length,2);assert(x.notices.length);
 x=await execute(base,req('Alice',secrets[0]),{status:304,headers:{},body:''},null,'mode=capture-only');assert(x.notices.length);assert.equal(x.data.gzd_v2ex_accounts,base.gzd_v2ex_accounts);
 x=await execute(base,req('Alice',secrets[0]),resp('<html>Sign in</html>'),null,'mode=capture-only');assert(x.notices.length);assert.equal(x.data.gzd_v2ex_accounts,base.gzd_v2ex_accounts);
 x=await execute({},req('Alice',secrets[0]),null,null,'mode=capture-only');assert(x.data.gzd_v2ex_request_seen_at);assert.equal(x.calls.length,0);
 const mobilePage=name=>'<html><header id = "Top"><nav><a href = "/member/'+name+'/" class="user-avatar">'+name+'</a><a href="/settings">Settings</a></nav></header><main id = "Main">daily</main></html>';
 x=await execute({},req('Alice',secrets[0]),resp(mobilePage('Alice')),null,'mode=capture-only');assert.equal(JSON.parse(x.data.gzd_v2ex_accounts)[0].username,'Alice');
 x=await execute(x.data,req('Bob',secrets[1]),resp(mobilePage('Bob')),null,'mode=capture-only');assert.equal(JSON.parse(x.data.gzd_v2ex_accounts).length,2);
 const preserved=x.data.gzd_v2ex_accounts;
 x=await execute(x.data,req('Bob',secrets[1]),resp('<header><a href="/member/Alice">Alice</a><a href="/member/Bob">Bob</a><a href="/settings">settings</a></header>'),null,'mode=capture-only');assert.equal(x.data.gzd_v2ex_accounts,preserved);assert(x.notices.length);
 x=await execute(x.data,req('Bob',secrets[1]),resp('<header><a href="/signin">Sign in</a></header><main><a href="/member/Other">Other</a></main>'),null,'mode=capture-only');assert.equal(x.data.gzd_v2ex_accounts,preserved);
 x=await execute({},req('Alice',secrets[0]),resp('<div id="Top"><a href="/">Home</a></div><div id="Wrapper"><div id="Rightbar"><div class="box"><a href="/member/Alice">Alice</a><a href="/balance">Balance</a><a href="/mission/daily">Daily</a></div><div class="box"><a href="/member/Other">Other</a></div></div><div id="Main"></div>'),null,'mode=capture-only');assert.equal(JSON.parse(x.data.gzd_v2ex_accounts)[0].username,'Alice');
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
 x=await execute(base,null,null,null,'mode=diagnose');assert.equal(x.calls.length,0);assert(x.notices.some(n=>n.join('').includes('v2ex6')));
 x=await execute(one,null,null,(o,cb)=>cb(null,{status:200,headers:{}},page('Alice','Daily login reward has been claimed')));assert.equal(JSON.parse(x.data.gzd_v2ex_state).alice.status,'verified');assert.equal(x.calls.length,1);
 console.log('V2EX v6 regression passed: HTTP pass-through, existing-account daily claims, identity checks, independent failures, dedup, deletion, redirect guard, privacy');
})();
