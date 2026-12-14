(function(){
 try{
  const arg=typeof $argument==='string'?$argument:'',m=/(?:^|&)board_token=([A-Za-z0-9_-]{40,128})(?:&|$)/.exec(arg);
  if(m)$persistentStore.write(m[1],'gzd_board_token');
  const read=k=>$persistentStore.read(k)||'';let pending=0;
  for(const t of ['loon_bottle','loon_mi','loon_v2ex','loon_cmcc','loon_tuhu']){try{const q=JSON.parse(read('gzd_board_outbox_'+t)||'[]');if(Array.isArray(q))pending+=q.length;}catch(_){}}
  const message='上报配置：'+(read('gzd_board_token')?'已就绪':'未配置，请更新服务器完整配置或星枢签到插件')+'\n最近回执：'+(read('gzd_board_last_report')||'尚无任务回执')+'\n待补报：'+pending+' 条\n看板：https://proxy.231127.xyz:8443/checkins/';
  console.log('[星枢回执] '+message);$notification.post('星枢签到回执','本机诊断',message);
 }catch(_){console.log('[星枢回执] 诊断未完成，请检查本机存储');}finally{$done();}
})();
