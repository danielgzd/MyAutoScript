/** Quark Actions credential capture. Stores credentials only in Loon. */
(function(){
 const key='gzd_quark_actions_cookie',status='gzd_quark_actions_status';
 const tell=(title,body)=>{console.log('[夸克凭证] '+title+'：'+body);$notification.post('星枢凭证 · 夸克网盘',title,body);};
 try {
  if(typeof $request==='undefined'){tell('凭证获取说明','开启星枢凭证 · 夸克网盘，打开夸克App网盘签到页；结果保存在BoxJS，供GitHub Secrets使用。');return;}
  if(!/^https:\/\/drive-m\.quark\.cn\/1\/clouddrive\/capacity\/growth\/(?:info|sign)(?:[?#]|$)/i.test($request.url))return;
  const fields={};for(const pair of ($request.url.split('?')[1]||'').split('#')[0].split('&')){const i=pair.indexOf('=');if(i>0)fields[decodeURIComponent(pair.slice(0,i))]=decodeURIComponent(pair.slice(i+1));}
  if(!['kps','sign','vcode'].every(k=>typeof fields[k]==='string'&&fields[k]&&!/[;\r\n]/.test(fields[k]))){$persistentStore.write('已命中，但缺少kps/sign/vcode；请进入App网盘签到页',status);return;}
  const value='user=账号1; kps='+fields.kps+'; sign='+fields.sign+'; vcode='+fields.vcode+';';
  if(value!==$persistentStore.read(key)){
   if(!$persistentStore.write(value,key))throw Error('storage');
   $persistentStore.write('已保存GitHub Actions参数；仅存本机',status);tell('参数已保存','到BoxJS夸克网盘凭证读取COOKIE_QUARK并填入GitHub Secrets；请关闭捕获插件。');
  }
 }catch(_){tell('获取未完成','请检查本机存储及App签到页；凭证未写入日志。');}finally{$done({});}
})();
