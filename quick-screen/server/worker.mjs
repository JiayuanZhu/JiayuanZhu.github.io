const STATIC_ASSETS=globalThis.__SCREEN_ASSETS__||{};
const UPSTREAM='https://api.andover.com.cn';
const LABELS={known:'认识',learn:'待背',unsure:'不确定'};
const pattern=/^\[Andover快筛 v1\] (known|learn|unsure) \| ([^\r\n]+)$/m;
export function marker(note=''){const m=String(note||'').match(pattern);return m?m[0]:null;}
export function mergeNote(note,status,stamp){const rest=String(note||'').replace(pattern,'').replace(/^\n|\n$/g,'');return [rest,`[Andover快筛 v1] ${status} | ${stamp}`].filter(Boolean).join('\n');}
export function createWorker(fetcher=fetch){return {async fetch(request){
 const origin=request.headers.get('Origin'),url=new URL(request.url);
 const allowed=origin==='https://jiayuanzhu.github.io'||origin===url.origin||(/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin||'')&&['localhost','127.0.0.1'].includes(url.hostname));
 const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Vary':'Origin','X-Content-Type-Options':'nosniff',...(allowed?{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Content-Type, Authorization','Access-Control-Allow-Methods':'POST, GET, OPTIONS'}:{})};
 const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
 try{
  if(origin&&!allowed)return reply({error:'来源不受支持'},403);
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(request.method==='GET'&&STATIC_ASSETS[url.pathname]){const a=STATIC_ASSETS[url.pathname];return new Response(a.body,{headers:{'Content-Type':a.type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});}
  if(url.pathname==='/health')return reply({ok:true,service:'Andover快筛中转'});
  if(request.method!=='POST')return reply({error:'请使用快筛网页登录'},405);
  if(!request.headers.get('content-type')?.includes('application/json'))return reply({error:'需要 JSON'},415);
  const raw=await request.text();if(raw.length>40000)return reply({error:'请求过大'},413);const body=JSON.parse(raw);
  let token=request.headers.get('Authorization')?.replace(/^Bearer /,'');let uid;
  const call=async(path,params={},post)=>{const u=new URL(path,UPSTREAM);for(const [k,v]of Object.entries(params))for(const x of Array.isArray(v)?v:[v])u.searchParams.append(k,x);const r=await fetcher(u,{method:post?'POST':'GET',headers:{...(token?{Authorization:`Bearer ${token}`} :{}),...(post?{'Content-Type':'application/json'}:{})},...(post?{body:JSON.stringify(post)}:{}),redirect:'error'});if(!r.ok)throw Object.assign(new Error(r.status===401?'登录已过期，请重新登录':'Andover 暂时无法完成请求'),{status:r.status===401?401:502});return r.json();};
  if(url.pathname==='/v1/login'){
   if(typeof body.username!=='string'||typeof body.password!=='string'||body.username.length>100||body.password.length>200)return reply({error:'请输入账户和密码'},400);
   const a=await call('/api/account',{username:body.username,password:body.password});if(!a?.token||!a.enabled||a.roleName!=='Student')return reply({error:'请使用有效的 Andover 学生账户'},401);
   return reply({token:a.token,userId:a.userId,userName:a.userName,name:a.chineseName});
  }
  try{const p=JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));uid=Number(p.userId);if(!Number.isSafeInteger(uid)||uid<=0||p.exp*1000<Date.now()||p['http://schemas.microsoft.com/ws/2008/06/identity/claims/role']!=='Student')throw 0;}catch{return reply({error:'请重新登录'},401);}
  // Never use a caller-supplied account ID. The protected upstream validates the JWT.
  if(url.pathname==='/v1/catalog')return reply(await call('/VocProject',{userId:uid,type:0}));
  if(url.pathname==='/v1/sets'){if(!Number.isSafeInteger(body.subjectId))return reply({error:'无效词库'},400);return reply(await call('/GetVocSetBySubjectId',{userId:uid,subjectId:body.subjectId}));}
  if(!Array.isArray(body.setIds)||!body.setIds.length||body.setIds.length>150||body.setIds.some(x=>!Number.isSafeInteger(x)||x<=0))return reply({error:'无效单元'},400);
  const read=()=>call('/MarkedVocabulary',{userId:uid,setIds:body.setIds});
  if(url.pathname==='/v1/words')return reply(await read());
  if(url.pathname!=='/v1/sync')return reply({error:'不存在的接口'},404);
  if(!Array.isArray(body.updates)||body.updates.length>20||body.updates.some(x=>!Number.isSafeInteger(x.id)||!Object.hasOwn(LABELS,x.status)||(x.addHeart!==undefined&&typeof x.addHeart!=='boolean')||typeof x.stamp!=='string'||!/^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(x.stamp)))return reply({error:'无效同步内容'},400);
  const fresh=await read(),map=new Map(fresh.map(w=>[w.vocabularyId,w])),results=[];
  for(let start=0;start<body.updates.length;start+=3)await Promise.all(body.updates.slice(start,start+3).map(async x=>{const w=map.get(x.id);if(!w){results.push({id:x.id,error:'词条不在所选单元中'});return;}const current=marker(w.studentComent),expected=`[Andover快筛 v1] ${x.status} | ${x.stamp}`;if(current!==expected&&current!==(x.expected??null)){results.push({id:x.id,conflict:true,remote:current});return;}
   try{if(x.addHeart&&!w.marked)await call('/MarkedVocabulary',{}, {userId:uid,vocabularyId:x.id,count:Math.max(1,Number(w.count)||0),marked:true,isBlack:!!w.isBlack,updatedBy:uid});if(current!==expected)await call('/VocabularyComment',{}, {userId:uid,vocabularyId:x.id,studentComment:mergeNote(w.studentComent,x.status,x.stamp),updatedByTeacher:uid});results.push({id:x.id,expected,addHeart:!!x.addHeart});}catch{results.push({id:x.id,error:'写入失败，请重试'});}
  }));
  const after=new Map((await read()).map(w=>[w.vocabularyId,w]));
  return reply(results.map(r=>{const w=after.get(r.id);if(!r.expected)return {...r,marked:w?.marked===true,count:w?.count};const ok=marker(w?.studentComent)===r.expected&&(!r.addHeart||w?.marked===true);return {id:r.id,ok,marker:marker(w?.studentComent),marked:w?.marked===true,count:w?.count,error:ok?null:'未能核实心形或备注保存，请重试'};}));
 }catch(e){return reply({error:e.status?e.message:'请求失败，请检查网络后重试'},e.status||400);}
}};}
export default createWorker();
