export class ConnectionError extends Error {}
export async function requestJSON(url,{body,token,timeoutMs=60000,fetcher=globalThis.__ANDOVER_SCREEN_FETCH__||fetch}={}){
 const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),timeoutMs);
 try{
  let response;
  try{response=await fetcher(url,{method:body===undefined?'GET':'POST',headers:{Accept:'application/json',...(body===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:controller.signal,cache:'no-store',credentials:'omit'});}
  catch{throw new ConnectionError(controller.signal.aborted?'连接登录服务超时，请检查连接后重试。':'当前网络无法连接登录服务，请点“检查连接”查看。');}
  let data;try{data=await response.json();}catch{throw new ConnectionError('登录服务返回了异常页面，请点“检查连接”查看。');}
  if(!response.ok)throw Error(data.error||'请求失败，请稍后重试。');
  return data;
 }finally{clearTimeout(timer);}
}
