export const labels={known:'认识',learn:'待背',unsure:'不确定',unseen:'还没筛'};
export function parseMarker(note){return String(note||'').match(/^\[Andover快筛 v1\] (known|learn|unsure) \| ([^\r\n]+)$/m)?.[0]||null;}
export function statusOf(w){return w.local?.status||w.remote?.match(/v1\] (\w+)/)?.[1]||'unseen';}
export function mergeWords(previous,incoming,subject,setIds){const map=new Map(previous.map(w=>[w.vocabularyId,w]));for(const raw of incoming){const old=map.get(raw.vocabularyId),remote=parseMarker(raw.studentComent);map.set(raw.vocabularyId,{...raw,remote,local:old?.local,subjects:[...new Set([...(old?.subjects||[]),subject])],setIds:[...new Set([...(old?.setIds||[]),...setIds])]});}return [...map.values()];}
export function csv(words){const rows=[['word','meaning','status','vocabularyId'],...words.map(w=>[w.englishText,w.chineseText,labels[statusOf(w)],w.vocabularyId])];return '\ufeff'+rows.map(row=>row.map(s=>'"'+String(s??'').replaceAll('"','""')+'"').join(',')).join('\r\n');}
