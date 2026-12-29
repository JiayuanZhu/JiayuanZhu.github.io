export const labels={known:'认识',learn:'待背',unsure:'不确定',unseen:'还没筛'};
export function parseMarker(note){return String(note||'').match(/^\[Andover快筛 v1\] (known|learn|unsure) \| ([^\r\n]+)$/m)?.[0]||null;}
export function statusOf(w){if(w.marked)return 'learn';return w.local?.status||w.remote?.match(/v1\] (\w+)/)?.[1]||'unseen';}
export function mergeWords(previous,incoming,subject,setIds){const map=new Map(previous.map(w=>[w.vocabularyId,w]));for(const raw of incoming){const old=map.get(raw.vocabularyId),remote=parseMarker(raw.studentComent);map.set(raw.vocabularyId,{...raw,remote,local:old?.local,subjects:[...new Set([...(old?.subjects||[]),subject])],setIds:[...new Set([...(old?.setIds||[]),...setIds])]});}return [...map.values()];}
export function csv(words){const rows=[['word','meaning','status','vocabularyId'],...words.map(w=>[w.englishText,w.chineseText,labels[statusOf(w)],w.vocabularyId])];return '\ufeff'+rows.map(row=>row.map(s=>'"'+String(s??'').replaceAll('"','""')+'"').join(',')).join('\r\n');}

export function listKey(subjectId,setId){return `${subjectId}:${setId}`;}
export function makeList(subject,set,incoming,previous){
 const hearts=incoming.filter(w=>w.marked).length;
 return {key:listKey(subject.id,set.id),id:set.id,name:set.name,subjectId:subject.id,subjectName:subject.name,wordIds:[...new Set(incoming.map(w=>w.vocabularyId))],initialHeartCount:previous?.initialHeartCount??hearts,skipExistingHeart:previous?.started?false:hearts>0,started:previous?.started||false};
}
export function mergeListWords(previous,incoming,list){
 const map=new Map(previous.map(w=>[w.vocabularyId,w]));
 for(const raw of incoming){const old=map.get(raw.vocabularyId),memberships=[...(old?.memberships||[]).filter(m=>m.key!==list.key),{key:list.key,id:list.id,name:list.name,subjectId:list.subjectId,subjectName:list.subjectName}];map.set(raw.vocabularyId,{...raw,remote:parseMarker(raw.studentComent),local:old?.local||null,memberships,setIds:[...new Set(memberships.map(m=>m.id))],subjects:[...new Set(memberships.map(m=>m.subjectName))]});}
 return [...map.values()];
}
export function nextList(lists,words,selected,currentKey){
 const map=new Map(words.map(w=>[w.vocabularyId,w]));
 const available=lists.filter(l=>selected.includes(l.subjectId)&&!l.skipExistingHeart);
 const unfinished=l=>l.wordIds.some(id=>map.has(id)&&statusOf(map.get(id))==='unseen');
 const current=available.find(l=>l.key===currentKey);
 return current&&unfinished(current)?current:available.find(unfinished)||available[0]||null;
}
export function confirmedUpdate(reply,sent){return reply.ok===true&&(!sent.addHeart||reply.marked===true);}
