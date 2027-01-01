import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createWorker} from './worker.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const assets=new Map([['/',['index.html','text/html; charset=utf-8']],['/index.html',['index.html','text/html; charset=utf-8']],['/styles.css',['styles.css','text/css; charset=utf-8']],['/app.mjs',['app.mjs','text/javascript; charset=utf-8']],['/core.mjs',['core.mjs','text/javascript; charset=utf-8']],['/api.mjs',['api.mjs','text/javascript; charset=utf-8']],['/connect.html',['connect.html','text/html; charset=utf-8']],['/launcher.js',['launcher.js','text/javascript; charset=utf-8']],['/config.mjs',['config.mjs','text/javascript; charset=utf-8']]]);
const worker=createWorker((url,options)=>fetch(url,{...options,signal:AbortSignal.timeout(45000)}));
const port=Number(process.env.PORT||8787),host=process.env.HOST||'127.0.0.1';
const server=http.createServer(async(req,res)=>{
 try{
  const scheme=String(req.headers['x-forwarded-proto']||'').split(',')[0].trim()==='https'?'https':'http';
  const proxyHost=String(req.headers['x-forwarded-host']||req.headers.host).split(',')[0].trim();
  const incomingOrigin=new URL(`${scheme}://${proxyHost}`);
  const loopback=['localhost','127.0.0.1','[::1]'].includes(incomingOrigin.hostname);
  const url=new URL(req.url,!loopback&&process.env.PUBLIC_ORIGIN?process.env.PUBLIC_ORIGIN:incomingOrigin.origin);
  const name=url.pathname.replace(/^\/quick-screen(?=\/)/,'');
  if(req.method==='GET'&&assets.has(name)){
   const [file,type]=assets.get(name);const content=await readFile(path.join(root,file));
   res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'});res.end(content);return;
  }
  if(!['/health','/v1/login','/v1/catalog','/v1/sets','/v1/words','/v1/sync'].includes(url.pathname)){
   res.writeHead(404,{'Content-Type':'application/json'});res.end('{"error":"不存在的地址"}');return;
  }
  let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>40000){res.writeHead(413);res.end();return;}chunks.push(chunk);}
  const response=await worker.fetch(new Request(url,{method:req.method,headers:req.headers,...(!['GET','HEAD'].includes(req.method)?{body:Buffer.concat(chunks)}:{})}));
  res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
 }catch{if(!res.headersSent)res.writeHead(502,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end('{"error":"服务暂时不可用，请稍后重试"}');}
});
server.requestTimeout=300000;
server.listen(port,host,()=>console.log(`Andover screening server listening on http://${host}:${port}`));
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>server.close(()=>process.exit(0)));
