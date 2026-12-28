(async()=>{
 const HOST='https://jiayuanzhu.github.io/quick-screen/';
 if(location.hostname!=='vocabulary.andover.com.cn'){alert('请先打开 https://vocabulary.andover.com.cn，再运行“单词快筛”书签。');return;}
 if(document.getElementById('andover-screen-overlay'))return;
 try{
  const [response,module]=await Promise.all([fetch(HOST+'index.html?launcher=4',{cache:'no-store'}),import(HOST+'server/worker.mjs?launcher=4')]);
  if(!response.ok)throw Error('load');
  let html=await response.text();html=html.replace('<head>','<head><base href="'+HOST+'">');
  const overlay=document.createElement('div');overlay.id='andover-screen-overlay';overlay.style.cssText='position:fixed;inset:0;z-index:2147483647;background:white;display:flex;flex-direction:column;padding-top:env(safe-area-inset-top)';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-label','Andover 单词快筛');
  const top=document.createElement('div');top.style.cssText='display:flex;align-items:center;justify-content:space-between;padding:6px 14px;background:#eff7f6;border-bottom:1px solid #c7dcd8;font:16px -apple-system,sans-serif;color:#173139;min-height:48px';
  const label=document.createElement('span');label.textContent='原站直连 · 单词快筛';const close=document.createElement('button');close.textContent='返回原站';close.style.cssText='padding:9px 12px;border:1px solid #bdd5d0;border-radius:8px;background:white;font:16px -apple-system,sans-serif;color:#173139';
  const frame=document.createElement('iframe');frame.title='单词快筛';frame.style.cssText='border:0;width:100%;flex:1;min-height:0;background:#f3f7f8';
  const oldOverflow=document.documentElement.style.overflow;document.documentElement.style.overflow='hidden';close.onclick=()=>{if(frame.contentWindow.__ANDOVER_SCREEN_HAS_PENDING__?.()&&!confirm('还有快筛结果未同步，已保存在本机。确定返回原站？'))return;overlay.remove();document.documentElement.style.overflow=oldOverflow;};
  top.append(label,close);overlay.append(top,frame);document.body.append(overlay);
  const worker=module.createWorker(fetch.bind(window));
  const install=()=>{frame.contentWindow.__ANDOVER_SCREEN_API_ORIGIN__=location.origin;frame.contentWindow.__ANDOVER_SCREEN_FETCH__=(url,options)=>worker.fetch(new Request(url,options));};
  install();frame.contentDocument.open();frame.contentDocument.write(html);frame.contentDocument.close();install();
 }catch{alert('快筛界面未能加载。请确认当前网络可以打开 GitHub Pages，然后重试。');}
})();
