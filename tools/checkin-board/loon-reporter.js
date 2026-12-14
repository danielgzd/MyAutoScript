/* Generated into each Loon producer. Never contains authentication material. */
var gzdReport = (function () {
 const task = '__TASK__', originalDone = typeof $done === 'function' ? $done : function(){}, arg = typeof $argument === 'string' ? $argument : '';
 const active = typeof $request === 'undefined' && !/(?:^|&)mode=(?:capture(?:-only)?|notify-test|diagnose|inspect)(?:&|$)/.test(arg);
 const read = k => { try { return typeof $persistentStore !== 'undefined' ? $persistentStore.read(k) : ''; } catch (_) { return ''; } };
 const write = (k,v) => { try { if (typeof $persistentStore !== 'undefined') $persistentStore.write(typeof v==='string'?v:JSON.stringify(v),k); } catch (_) {} };
 const match = /(?:^|&)board_token=([A-Za-z0-9_-]{40,128})(?:&|$)/.exec(arg);
 const token = match ? match[1] : read('gzd_board_token');
 if (match) write('gzd_board_token',token);
 const outbox = 'gzd_board_outbox_'+task.replace(/\./g,'_');
 const queue = {}, run = Date.now().toString(36)+':'+Math.random().toString(36).slice(2,10); let ended=false;
 const allowed = ['success','already','failed','partial','unconfigured','skipped','unknown'];
 function alias(value) { if(!value)return 'default';let a=2166136261,b=5381;for(let i=0;i<value.length;i++){a=Math.imul(a^value.charCodeAt(i),16777619);b=Math.imul(b,33)^value.charCodeAt(i);}return 'a'+(a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0'); }
 function event(status,account,reason) { if(!active || !allowed.includes(status))return;const id=alias(account||'');queue[id]={task,status,at:new Date().toISOString(),account:id,run,reason:reason||'business',id:task+':'+run+':'+id}; }
 function done(value) {
  if(ended)return;ended=true;
  if(!active || !/^[A-Za-z0-9_-]{40,128}$/.test(token||'') || typeof $httpClient==='undefined'){originalDone(value);return;}
  if(!Object.keys(queue).length)event('unknown','','no_receipt');
  let previous=[];try{previous=JSON.parse(read(outbox)||'[]');}catch(_){}
  if(!Array.isArray(previous))previous=[];
  const pending=previous.concat(Object.values(queue)), batch=pending.slice(0,100), ids=new Set(batch.map(e=>e.id));
  write(outbox,pending);let finished=false;
  const finish=()=>{if(finished)return;finished=true;originalDone(value);};
  const timer = typeof setTimeout === 'function' ? setTimeout(finish,6000) : null;
  try {$httpClient.post({url:'https://proxy.231127.xyz:8443/api/checkin/events',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({events:batch}),timeout:5000,'auto-cookie':false,'auto-redirect':false},(error,res,body)=>{
   let accepted=false;try{accepted=!error&&Number(res.statusCode||res.status)===200&&JSON.parse(body).ok===true;}catch(_){}
   if(accepted){let live=[];try{live=JSON.parse(read(outbox)||'[]');}catch(_){}write(outbox,Array.isArray(live)?live.filter(e=>!ids.has(e.id)):[]);write('gzd_board_last_report',new Date().toISOString()+' · 回执已送达');console.log('[星枢回执] 已送达');}
   else {write('gzd_board_last_report',new Date().toISOString()+' · 上报未确认，已保留待重试');console.log('[星枢回执] 上报未确认；不改变签到结果');}
   if(timer && typeof clearTimeout==='function')clearTimeout(timer);finish();
  });}catch(_){if(timer && typeof clearTimeout==='function')clearTimeout(timer);write('gzd_board_last_report','上报未确认，已保留待重试');finish();}
 }
 return {event,done};
})();
