const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const helper=fs.readFileSync(path.join(__dirname,'../tools/checkin-board/loon-reporter.js'),'utf8').replace('__TASK__','loon.v2ex');
function run({request,mode='mode=manual',token=true,failure=false,initial={},events=[['success','PrivateUser']]}={}){
 const data={...initial},calls=[],done=[];const context={Date,Math,Set,JSON,console:{log:()=>{}},$argument:mode+(token?'&board_token='+'A'.repeat(48):''),$persistentStore:{read:k=>data[k],write:(v,k)=>{data[k]=v;return true}},$done:v=>done.push(v),$httpClient:{post:(o,cb)=>{calls.push(o);cb(failure?'network':null,{status:failure?503:200},failure?'':JSON.stringify({ok:true}))}}};
 if(request)context.$request=request;vm.createContext(context);vm.runInContext(helper,context);for(const e of events)context.gzdReport.event(...e);context.gzdReport.done({});return{data,calls,done};
}
test('two account receipts remain separate and do not include cookies or usernames',()=>{const r=run({events:[['success','PrivateUser'],['already','SecondUser']]});assert.equal(r.done.length,1);const body=JSON.parse(r.calls[0].body);assert.equal(body.events.length,2);assert.notEqual(body.events[0].account,body.events[1].account);assert(!r.calls[0].body.includes('PrivateUser'));assert(!r.calls[0].body.includes('SecondUser'));assert.equal(r.calls[0]['auto-redirect'],false)});
test('capture and notification/inspection modes do not create check-in outcomes',()=>{for(const options of [{request:{url:'https://v2ex.com/'}},{mode:'mode=notify-test'},{mode:'mode=inspect'},{mode:'mode=diagnose'}]){const r=run(options);assert.equal(r.calls.length,0);assert.equal(r.done.length,1)}});
test('missing report authentication keeps business completion working',()=>{const r=run({token:false});assert.equal(r.calls.length,0);assert.equal(r.done.length,1)});
test('offline reports stay in per-task outbox and next run retries them',()=>{const first=run({failure:true});assert.equal(JSON.parse(first.data.gzd_board_outbox_loon_v2ex).length,1);const next=run({initial:first.data});assert.equal(JSON.parse(next.calls[0].body).events.length,2);assert.deepEqual(JSON.parse(next.data.gzd_board_outbox_loon_v2ex),[]);assert.equal(next.done.length,1)});
test('no measured business result is explicitly unknown',()=>{const r=run({events:[]});assert.equal(JSON.parse(r.calls[0].body).events[0].status,'unknown')});
test('bottle outcomes are queued even when phone notifications are disabled',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../scripts/loon-bottle-checkin.js'),'utf8');const a=source.indexOf('  function statusNotice('),b=source.indexOf('  function hash(',a);const measured=[];const context={gzdReport:{event:(...e)=>measured.push(e)},log:()=>{},enabled:()=>false,isManual:false};vm.createContext(context);vm.runInContext(source.slice(a,b),context);context.statusNotice('success','签到成功','今日已签到',false);context.statusNotice('failure','执行失败','',false);context.statusNotice('waiting','尚未获取登录凭证','',false);assert.deepEqual(measured.map(e=>e[0]),['already','failed','unconfigured']);
});
test('Tuhu aggregates both channels separately for every account',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'../scripts/tuhu.js'),'utf8'),a=source.indexOf('async function main() {'),b=source.indexOf('async function getToken()',a),events=[];
 const state={codeList:[],tokenArr:['synthetic-one','synthetic-two'],log:()=>{}};
 const context={$:state,gzdReport:{event:(...e)=>events.push(e)},getWxCode:async()=>{},getToken:async()=>{},whoami:async()=>{},getBlackBox:async()=>{},getIntegral:async()=>{},checkin:async type=>{state.boardStates.push(state.boardAccount==='2'&&type==='wxapp'?'failed':'success')}};
 vm.createContext(context);vm.runInContext(source.slice(a,b),context);await context.main();assert.deepEqual(events.map(e=>e[0]),['success','partial']);assert.deepEqual(events.map(e=>e[1]),['1','2']);
});
