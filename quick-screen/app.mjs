import {requestJSON,ConnectionError} from './api.mjs?v=1';
import {labels,statusOf,mergeListWords,makeList,nextList,csv,confirmedUpdate} from './core.mjs?v=5';
const {API_ORIGIN}=await import('./config.mjs?v='+Date.now());
if(globalThis.__ANDOVER_SCREEN_FETCH__){const {createWorker}=await import('./server/worker.mjs?client=5');const transport=globalThis.parent!==globalThis?globalThis.parent.fetch.bind(globalThis.parent):fetch.bind(globalThis);const directWorker=createWorker(transport);globalThis.__ANDOVER_SCREEN_FETCH__=(url,options)=>directWorker.fetch(new Request(url,options));}
const BASE=globalThis.__ANDOVER_SCREEN_API_ORIGIN__||(location.hostname==='jiayuanzhu.github.io'?API_ORIGIN:location.origin);
const $=id=>document.getElementById(id);
let account,words=[],lists=[],selectedSubjects=[3982],activeListKey=null,subjects=[],batch=[],seen=new Set(),undo=[],loading=false,syncing=false,syncTimer,lastStamp=0;
const inFlight=new Set();
const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('andover-quick-screen',1);r.onupgradeneeded=()=>r.result.createObjectStore('accounts');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
const getSaved=uid=>new Promise((resolve,reject)=>{const r=db.transaction('accounts').objectStore('accounts').get(uid);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
const save=()=>new Promise((resolve,reject)=>{const t=db.transaction('accounts','readwrite');t.objectStore('accounts').put({words,lists,selectedSubjects,activeListKey},account.userId);t.oncomplete=resolve;t.onerror=()=>{message('本机保存失败，请导出备份后再继续。');reject(t.error);};});
function message(t){$('message').textContent=t;}
async function api(path,body){try{return await requestJSON(BASE+'/v1/'+path,{body,token:account?.token,timeoutMs:path==='sync'?240000:60000});}catch(e){if(e instanceof ConnectionError)$('connectionTools').hidden=false;throw e;}}
function el(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;}
function pending(){return words.filter(w=>w.local);}
function currentList(){return lists.find(l=>l.key===activeListKey);}
function currentWords(){const ids=new Set(currentList()?.wordIds||[]);return words.filter(w=>ids.has(w.vocabularyId));}
function chosenLists(){return lists.filter(l=>selectedSubjects.includes(l.subjectId));}
function selectDefault(){activeListKey=nextList(lists,words,selectedSubjects,activeListKey)?.key||null;}
function stamp(){lastStamp=Math.max(Date.now(),lastStamp+1);return new Date(lastStamp).toISOString();}
globalThis.__ANDOVER_SCREEN_HAS_PENDING__=()=>pending().length>0;
function updateLists(){
 const map=new Map(words.map(w=>[w.vocabularyId,w]));
 $('list').replaceChildren(...chosenLists().map(l=>{const completed=l.wordIds.filter(id=>map.has(id)&&statusOf(map.get(id))!=='unseen').length;const n=el('option',`${l.subjectName} · ${l.name}${l.skipExistingHeart?' · 已有心形，跳过':` · ${completed}/${l.wordIds.length}`}`);n.value=l.key;n.disabled=l.skipExistingHeart;return n;}));
 if(activeListKey)$('list').value=activeListKey;
 const skipped=chosenLists().filter(l=>l.skipExistingHeart).length;
 $('listSummary').textContent=`已跳过 ${skipped} 个有心形的 List · 待筛 ${chosenLists().length-skipped} 个 List。`;
 $('activeListName').textContent=currentList()?`${currentList().subjectName} · ${currentList().name}`:'没有需要筛选的 List';
}
function stats(){
 const scoped=currentWords(),counts={known:0,learn:0,unsure:0,unseen:0};for(const w of scoped)counts[statusOf(w)]++;
 $('stats').replaceChildren(...['unseen','known','learn','unsure'].map(k=>{const n=el('div',undefined,'stat');n.append(el('strong',counts[k]),el('span',k==='learn'?'不会':labels[k]));return n;}));
 $('bar').style.width=(scoped.length?100*(1-counts.unseen/scoped.length):0)+'%';
 $('pending').textContent=syncing?'正在同步并核实…':pending().length?`${pending().length} 个结果待同步`:'全部结果已同步';
 $('syncNote').textContent=`当前 List 共 ${scoped.length} 词 · 进度已保存到本机`;
 $('footer').hidden=!lists.length;$('screen').hidden=!lists.length;$('sync').disabled=syncing||loading||!pending().length;
 $('undo').disabled=!undo.length;updateLists();
}
const observer=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting)seen.add(Number(e.target.dataset.id));},{threshold:.65});
function draw(){
 observer.disconnect();const map=new Map(words.map(w=>[w.vocabularyId,w]));$('words').replaceChildren();
 for(const id of batch){const w=map.get(id);if(!w)continue;const state=statusOf(w),row=el('div',undefined,'word '+state);row.dataset.id=id;
 const term=el('button',w.englishText,'term');term.append(el('small',`${state==='learn'?'不会':labels[state]}${w.marked?' · ♥ 已同步':w.local?.addHeart?' · ♥ 待同步':''}${w.studentMarked?' · 原站星标':''}${w.syncError?' · 同步需重试':w.local&&!w.local.addHeart?' · 待同步':''}`));
 term.onclick=()=>{if(state==='learn'&&(w.marked||w.local?.addHeart))return;act([id],'learn',true);};term.setAttribute('aria-label',`${w.englishText}，${state==='learn'?'不会':'点击标记不会并同步心形'}`);
 const unsure=el('button','?','mini');unsure.setAttribute('aria-label',w.englishText+' 不确定');unsure.onclick=()=>{if(w.marked||w.local?.addHeart)return message('这个词已标记为不会，保留原站心形。');act([id],'unsure');};
 const detail=el('button','释义','mini');detail.onclick=()=>{$('detailTitle').textContent=w.englishText;$('detailText').textContent=[w.chineseText,...(w.memberships||[]).map(m=>`${m.subjectName} · ${m.name}`),w.studentComent?'原站备注：'+w.studentComent:''].filter(Boolean).join('\n\n');$('detail').showModal();};
 row.append(term,unsure,detail);$('words').append(row);observer.observe(row);
 }
 stats();$('batchInfo').textContent=batch.length?`本批 ${batch.length} 词 · ${$('filter').selectedOptions[0].textContent}`:'当前分类没有更多词条，可以切换分类或进入下一 List。';$('known').disabled=!batch.length||loading;
}
function newBatch(){const f=$('filter').value;batch=currentWords().filter(w=>f==='all'||statusOf(w)===f).slice(0,Number($('batch').value)).map(w=>w.vocabularyId);seen=new Set();draw();}
function scheduleSync(){clearTimeout(syncTimer);syncTimer=setTimeout(()=>synchronize(true),650);}
async function act(ids,status,addHeart=false){
 if(loading||!ids.length)return;
 const selected=new Set(ids),nextStamp=stamp(),previous=words.filter(w=>selected.has(w.vocabularyId)).map(w=>({id:w.vocabularyId,local:w.local?{...w.local}:null,remote:w.remote,nextStamp}));undo.push(previous);
 for(const w of words)if(selected.has(w.vocabularyId)){w.local={status,stamp:nextStamp,expected:w.local?w.local.expected??null:w.remote??null,addHeart:addHeart||!!w.local?.addHeart,autoSync:true};w.syncError=null;}
 const l=currentList();if(l)l.started=true;draw();await save();scheduleSync();
}
async function catalog(){
 try{message('正在读取词库目录…');const projects=await api('catalog',{});subjects=projects.flatMap(p=>(p.vocSubjects||[]).map(s=>({...s,project:p.name})));$('subjects').replaceChildren();
 for(const p of projects){const group=el('details');group.open=p.name==='TOEFL';group.append(el('summary',p.name));for(const s of p.vocSubjects||[]){const label=el('label'),input=el('input');input.type='checkbox';input.value=s.id;input.checked=selectedSubjects.includes(s.id);label.append(input,document.createTextNode(s.name+(s.id===65?'（复习候选）':'')));group.append(label);}$('subjects').append(group);}
 $('catalog').hidden=!!chosenLists().length;message('');return true;
 }catch(e){message(e.message+'；已保存的 List 仍可继续筛选。');return false;}
}
async function loadSelection(){
 if(syncing)return message('正在同步心形，请完成后再重新读取词库。');
 const selected=[...$('subjects').querySelectorAll('input:checked')].map(n=>Number(n.value));if(!selected.length)return message('请至少选择一个词库。');
 loading=true;$('load').disabled=true;clearTimeout(syncTimer);
 try{
  selectedSubjects=selected;
  for(const sid of selected){const subject=subjects.find(s=>s.id===sid);const sets=(await api('sets',{subjectId:sid})).sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
   for(let offset=0;offset<sets.length;offset+=3){message(`读取 ${subject.name} 的 List 心形与词条（${Math.min(offset+3,sets.length)}/${sets.length}）…`);
    const group=sets.slice(offset,offset+3);const incoming=await Promise.all(group.map(s=>api('words',{setIds:[s.id]})));
    for(let i=0;i<group.length;i++){const set=group[i],old=lists.find(l=>l.subjectId===sid&&l.id===set.id),l=makeList(subject,set,incoming[i],old);lists=lists.filter(x=>x.key!==l.key);lists.push(l);words=mergeListWords(words,incoming[i],l);}
    await save();
   }
  }
  lists.sort((a,b)=>a.subjectId-b.subjectId||a.name.localeCompare(b.name,undefined,{numeric:true}));selectDefault();await save();$('catalog').hidden=true;newBatch();message(currentList()?`从 ${currentList().subjectName} · ${currentList().name} 开始。点不会的词，会自动同步一个心形。`:'所选词库的 List 都已有心形记录，已全部跳过。');
 }catch(e){selectDefault();newBatch();message(e.message+'。已读取的 List 已保留，可以重试。');}
 finally{loading=false;$('load').disabled=false;stats();if(pending().some(w=>w.local.autoSync))scheduleSync();}
}
async function enter(){
 const stored=await getSaved(account.userId);words=stored?.words||[];lists=stored?.lists||[];selectedSubjects=stored?.selectedSubjects?.length?stored.selectedSubjects:[3982];activeListKey=stored?.activeListKey||null;selectDefault();
 $('login').hidden=true;$('workspace').hidden=false;$('logout').hidden=false;$('account').textContent=account.name||account.userName;newBatch();
 const ok=await catalog();if(ok&&!chosenLists().length)await loadSelection();else if(pending().some(w=>w.local.autoSync))scheduleSync();
}
function chunksFor(queue){const chunks=[];let chunk=[],ids=new Set();for(const w of queue){const next=new Set([...ids,...w.setIds]);if(chunk.length&&(chunk.length>=20||next.size>150)){chunks.push(chunk);chunk=[];ids=new Set();}chunk.push(w);for(const id of w.setIds)ids.add(id);}if(chunk.length)chunks.push(chunk);return chunks;}
async function synchronize(automatic=false){
 if(syncing||loading||!account)return;clearTimeout(syncTimer);
 const queue=pending().filter(w=>!automatic||w.local.autoSync).map(w=>({id:w.vocabularyId,setIds:[...w.setIds],...w.local}));if(!queue.length)return;
 const attempted=new Set(queue.map(w=>`${w.id}:${w.stamp}`));syncing=true;for(const w of queue)inFlight.add(w.id);undo=undo.filter(entry=>entry.every(x=>!inFlight.has(x.id)));stats();let failed=false;
 try{
  let done=0;for(const chunk of chunksFor(queue)){const setIds=[...new Set(chunk.flatMap(w=>w.setIds))];const result=await api('sync',{setIds,updates:chunk.map(({id,status,stamp,expected,addHeart})=>({id,status,stamp,expected,addHeart:!!addHeart}))});
   for(const r of result){const w=words.find(w=>w.vocabularyId===r.id),sent=chunk.find(x=>x.id===r.id);if(!w)continue;
    if(r.marked){w.marked=true;if(Number.isFinite(r.count))w.count=r.count;}
    if(confirmedUpdate(r,sent)){w.remote=r.marker;w.studentComent=[String(w.studentComent||'').replace(/^\[Andover快筛 v1\].*$/m,'').trim(),r.marker].filter(Boolean).join('\n');w.syncError=null;if(w.local?.stamp===sent.stamp)w.local=null;else if(w.local)w.local.expected=r.marker;}
    else{failed=true;w.syncError=r.conflict?'原站备注有冲突':'同步未核实';if(r.conflict&&!automatic&&w.local?.stamp===sent.stamp){if(confirm(`${w.englishText} 的原站快筛备注被修改。保留本机选择并在下次同步时覆盖？取消则采用原站状态。`)){w.local.expected=r.remote;}else{w.remote=r.remote;w.local=null;w.syncError=null;}}}
   }
   done+=chunk.length;await save();draw();if(!automatic)message(`已处理并核实 ${done}/${queue.length} 个结果。`);
  }
  if(failed)message('部分结果尚未确认保存，已保存在本机。请点击“同步到 Andover”重试。');else if(!pending().length)message('已重新读取核实：不会的词已加心形，快筛进度已保存到 Andover。');
 }catch(e){failed=true;message(e.message+'。未确认的结果保留在本机，请稍后重试同步。');}
 finally{syncing=false;for(const w of queue)inFlight.delete(w.id);draw();if(pending().some(w=>w.local.autoSync&&!attempted.has(`${w.vocabularyId}:${w.local.stamp}`)))scheduleSync();}
}
function advance(confirmed=true){
 if($('filter').value==='unseen'&&confirmed){selectDefault();newBatch();save();return;}
 const eligible=currentWords().filter(w=>$('filter').value==='all'||statusOf(w)===$('filter').value).map(w=>w.vocabularyId),last=Math.max(-1,...batch.map(id=>eligible.indexOf(id)));const following=eligible.slice(last+1,last+1+Number($('batch').value));if(!following.length)return message('这是当前 List 的最后一批。确认筛选结果后，可进入下一 List。');batch=following;seen=new Set();draw();
}
$('connectionCheck').onclick=async()=>{const button=$('connectionCheck');button.disabled=true;message('正在检查登录服务连接…');try{const result=await requestJSON(BASE+'/health',{timeoutMs:15000});if(!result.ok)throw Error();message('连接正常，可以重新登录。');}catch{message('当前网络无法连接登录服务，请使用 Andover 原站直连模式。');}finally{button.disabled=false;}};
$('directEntry').href=BASE;
$('loginForm').onsubmit=async e=>{e.preventDefault();const button=e.submitter||e.target.querySelector('button[type=submit]');button.disabled=true;try{const form=new FormData(e.target);message('正在验证 Andover 账户…');account=await api('login',{username:String(form.get('username')).trim(),password:form.get('password')});sessionStorage.setItem('andover-session',JSON.stringify(account));e.target.reset();await enter();}catch(e){account=null;message(e.message);}finally{button.disabled=false;}};
$('loginForm').querySelector('button[type=submit]').disabled=false;
$('choose').onclick=()=>{$('catalog').hidden=!$('catalog').hidden;};$('load').onclick=loadSelection;
$('list').onchange=async()=>{activeListKey=$('list').value;newBatch();await save();};
$('filter').onchange=newBatch;$('batch').onchange=newBatch;
$('known').onclick=async()=>{const untouched=batch.filter(id=>!['learn','unsure'].includes(statusOf(words.find(w=>w.vocabularyId===id))));const unseen=untouched.filter(id=>!seen.has(id));if(unseen.length&&!confirm(`还有 ${unseen.length} 个词尚未在屏幕中完整显示。确认已看过本批，并把其余 ${untouched.length} 个标为认识？`))return;await act(untouched,'known');advance();window.scrollTo({top:0,behavior:'smooth'});};
$('allLearn').onclick=async()=>{if(confirm(`本批 ${batch.length} 个词全部标为不会，并同步心形？`))await act(batch,'learn',true);};
$('undo').onclick=async()=>{const last=undo.at(-1);if(!last)return;const map=new Map(words.map(w=>[w.vocabularyId,w]));if(last.some(x=>inFlight.has(x.id)||map.get(x.id)?.local?.stamp!==x.nextStamp||map.get(x.id)?.remote!==x.remote))return message('这次操作已经开始同步，不能撤销。原站心形会继续保留。');undo.pop();for(const x of last)map.get(x.id).local=x.local;if(!last.every(x=>batch.includes(x.id)))batch=last.map(x=>x.id);draw();await save();};
$('next').onclick=()=>advance(false);
$('nextList').onclick=async()=>{const available=chosenLists().filter(l=>!l.skipExistingHeart);const index=available.findIndex(l=>l.key===activeListKey);const next=available[index+1];if(!next)return message('已经是最后一个可筛选的 List。');activeListKey=next.key;newBatch();await save();};
$('sync').onclick=()=>synchronize(false);
function download(name,text,type){const u=URL.createObjectURL(new Blob([text],{type}));const a=el('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
$('export').onclick=()=>{download('andover-screen-backup.json',JSON.stringify({version:2,userId:account.userId,words,lists,selectedSubjects,activeListKey}),'application/json');message('已导出完整备份，包含 List 进度及未同步心形。');};
$('exportCsv').onclick=()=>download('andover-screen-results.csv',csv(currentWords()),'text/csv;charset=utf-8');
$('importButton').onclick=()=>$('import').click();
$('import').onchange=async e=>{try{if(syncing||loading)throw Error('请先等待当前读取或同步完成');const data=JSON.parse(await e.target.files[0].text());if(![1,2].includes(data.version)||data.userId!==account.userId||!Array.isArray(data.words)||data.words.some(w=>!Number.isSafeInteger(w.vocabularyId)||!Array.isArray(w.setIds)||typeof w.englishText!=='string'||(w.local&&(!labels[w.local.status]||!/^\d{4}-/.test(w.local.stamp)))))throw Error('文件无效或不属于当前账户');if(!confirm('恢复将替换本机进度，请先备份。继续？'))return;words=data.words;lists=Array.isArray(data.lists)?data.lists:[];selectedSubjects=data.selectedSubjects||[3982];activeListKey=data.activeListKey||null;undo=[];selectDefault();await save();newBatch();$('catalog').hidden=!!lists.length;message(lists.length?'已恢复，待同步结果会重新核实原站状态。':'旧版备份已恢复，请重新读取 HAPPY 以建立 List 对应关系。');}catch(e){message('恢复失败：'+e.message);}e.target.value='';};
$('closeDetail').onclick=()=>$('detail').close();
$('logout').onclick=()=>{if(syncing||loading)return message('请等待当前操作完成。');if(pending().length&&!confirm('还有结果待同步，已保存在本机。确定退出？'))return;sessionStorage.removeItem('andover-session');location.reload();};
window.addEventListener('beforeunload',e=>{if(pending().length){e.preventDefault();e.returnValue='';}});
try{const saved=sessionStorage.getItem('andover-session');if(saved){account=JSON.parse(saved);await enter();}}catch{sessionStorage.removeItem('andover-session');message('请重新登录继续，本机筛选进度仍保留。');}
