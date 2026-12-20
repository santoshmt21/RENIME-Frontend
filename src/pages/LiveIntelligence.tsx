import { useEffect, useState } from 'react';
import { Activity, RefreshCw } from 'lucide-react';

type Data = Record<string, any>;
const paths = ['health','stats','evaluation','ai/status'] as const;
const panel = 'rounded-2xl bg-[#101017] border border-[#24242E] p-5';
const number = (v: unknown, digits=0) => typeof v === 'number' && Number.isFinite(v) ? v.toLocaleString('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits}) : '—';
const metric = (v: unknown) => number(v,5);
export default function LiveIntelligence({baseUrl}:{baseUrl:string}) {
  const [data,setData]=useState<Record<string,Data>>({});
  const [errors,setErrors]=useState<Record<string,string>>({});
  const [loading,setLoading]=useState(true);
  const [revision,setRevision]=useState(0);
  const [updated,setUpdated]=useState('');
  useEffect(()=>{
    const controller=new AbortController();
    setLoading(true);setErrors({});setData({});
    const timer=setTimeout(()=>controller.abort(),15000);
    let mounted=true;
    Promise.all(paths.map(async path=>{
      try {const r=await fetch(`${baseUrl.replace(/\/$/,'')}/${path}`,{signal:controller.signal});
        if(!r.ok && !(path==='health' && r.status===503)) throw new Error(`HTTP ${r.status}`);
        const value=await r.json(); if(!value || typeof value!=='object')throw new Error('Invalid response');
        if(mounted)setData(old=>({...old,[path]:value}));
      } catch(e){if(mounted)setErrors(old=>({...old,[path]:controller.signal.aborted?'Request timed out':e instanceof Error?e.message:'Request failed'}));}
    })).finally(()=>{clearTimeout(timer);if(mounted){setLoading(false);setUpdated(new Date().toLocaleTimeString());}});
    return()=>{mounted=false;clearTimeout(timer);controller.abort();};
  },[baseUrl,revision]);
  const health=data.health, stats=data.stats, evaluation=data.evaluation, rag=data['ai/status'];
  const rows:Data[]=Array.isArray(evaluation?.results)?evaluation.results.filter((r:Data)=>r && typeof r.model==='string'):[];
  const selected=rows.find(r=>r.model==='Hybrid V3 Tuned'||r.model===evaluation?.selected_model);
  const max=Math.max(0.00001,...rows.map(r=>typeof r.ndcg==='number'?r.ndcg:0));
  const status=(v:unknown)=>v===true?'Ready':v===false?'Unavailable':'Unknown';
  const statsEntries=Object.entries(stats||{});
  return <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-16 space-y-7">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs uppercase tracking-widest text-[#EF233C]">ML engineering telemetry</p><h1 className="text-3xl sm:text-4xl font-extrabold">AI Intelligence & Model Explainability</h1><p className="text-sm text-[#A1A1AA] mt-2">Live service status and saved offline evaluation results</p></div><button disabled={loading} onClick={()=>setRevision(v=>v+1)} className="flex items-center gap-2 rounded-xl border border-[#24242E] px-4 py-3 bg-[#14141C] disabled:opacity-50"><RefreshCw size={16} className={loading?'animate-spin':''}/>{loading?'Loading…':'Refresh telemetry'}</button></header>
    <div className="text-xs text-[#A1A1AA]">{updated?`Last checked: ${updated}`:'Connecting to backend…'} · {baseUrl}</div>
    {Object.entries(errors).map(([path,error])=><div key={path} role="alert" className="rounded-xl border border-red-900 p-3 text-sm text-red-300">/{path}: {error}. Use Refresh telemetry to retry.</div>)}
    <section className={panel}><h2 className="flex items-center gap-2 text-xl font-bold"><Activity size={20}/> Live system health</h2><div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">{[['Backend',health?.status??'Unknown'],['Database',status(health?.database_connected)],['Recommendation models',status(health?.models?.hybrid_loaded)],['Personalization',status(health?.models?.personalization_loaded)],['Semantic search',status(health?.models?.semantic_search_loaded)],['Hybrid search',status(health?.models?.hybrid_search_loaded)],['RAG',status(rag?.rag_loaded)],['Model startup',typeof health?.models?.load_time_seconds==='number'?`${number(health.models.load_time_seconds,2)} s`:'—']].map(([label,value])=><div key={label} className="rounded-xl bg-[#14141C] p-4 border border-[#24242E]"><p className="text-xs text-[#A1A1AA]">{label}</p><p className={`font-bold mt-1 ${value==='Ready'||value==='healthy'?'text-green-400':value==='Unavailable'||value==='degraded'?'text-red-400':''}`}>{value}</p></div>)}</div><p className="text-xs text-[#A1A1AA] mt-4">LLM: {rag?.llm_model??'Unknown'} · RAG version: {rag?.rag_version??'Unknown'}</p></section>
    <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">{[['NDCG lift vs popularity',typeof evaluation?.ndcg_improvement_percent==='number'?`${number(evaluation.ndcg_improvement_percent,2)}%`:'—'],['Hit Rate',typeof selected?.hit_rate==='number'?`${number(selected.hit_rate*100,1)}%`:'—'],['Held-out users',number(evaluation?.test_users)],['Selected model',evaluation?.selected_model??'—']].map(([label,value])=><div key={label} className={panel}><p className="text-2xl font-extrabold text-[#EF233C] break-words">{value}</p><p className="text-sm mt-2">{label}</p><p className="text-xs text-[#A1A1AA] mt-1">Offline evaluation</p></div>)}</section>
    <section className={panel}><h2 className="text-xl font-bold mb-4">Dataset & model statistics</h2>{statsEntries.length===0?<p className="text-sm text-[#A1A1AA]">{loading?'Loading…':'Statistics unavailable'}</p>:<div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">{statsEntries.map(([key,value])=><div key={key} className="rounded-xl bg-[#14141C] p-4 border border-[#24242E]"><p className="text-xs capitalize text-[#A1A1AA]">{key.replace(/_/g,' ')}</p><div className="mt-2 text-sm break-words whitespace-pre-wrap">{typeof value==='number'?number(value):typeof value==='object'?JSON.stringify(value,null,2):String(value??'—')}</div></div>)}</div>}</section>
    <section className={panel}><h2 className="text-xl font-bold">Offline ranking comparison</h2><p className="text-xs text-[#A1A1AA] mt-2">{evaluation?.evaluation_type??'Evaluation unavailable'} · K = {evaluation?.top_k??'—'}</p><div className="overflow-x-auto mt-4"><table className="w-full text-xs text-left"><thead><tr className="text-[#A1A1AA] border-b border-[#24242E]">{['Model','Precision','Recall','NDCG','Hit Rate','MRR','Coverage'].map(h=><th key={h} className="p-3 whitespace-nowrap">{h}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={`${r.model}-${i}`} className={`border-b border-[#24242E] ${r===selected?'bg-[#EF233C]/10':''}`}><td className="p-3 font-semibold">{r.model}</td>{['precision','recall','ndcg','hit_rate','mrr','coverage'].map(k=><td key={k} className="p-3 tabular-nums">{metric(r[k])}</td>)}</tr>)}</tbody></table></div>{!rows.length&&<p className="p-4 text-sm text-[#A1A1AA]">No evaluation rows available.</p>}</section>
    <section className={panel}><h2 className="text-xl font-bold mb-4">NDCG ranking comparison</h2><div className="space-y-4">{rows.map((r,i)=><div key={`${r.model}-${i}`}><div className="flex justify-between text-sm mb-1"><span>{r.model}</span><span>{metric(r.ndcg)}</span></div><div className="h-2.5 rounded-full bg-[#24242E] overflow-hidden"><div className={`h-full ${r===selected?'bg-[#EF233C]':'bg-[#71717A]'}`} style={{width:`${typeof r.ndcg==='number'?Math.max(0,Math.min(100,r.ndcg/max*100)):0}%`}}/></div></div>)}</div><p className="text-xs text-[#A1A1AA] mt-5">Offline held-out rating metrics are not overall AI accuracy or live user satisfaction. Bars are scaled to the largest returned NDCG.</p></section>
    <section className={panel}><h2 className="text-xl font-bold mb-4">System architecture</h2><div className="grid md:grid-cols-4 gap-3">{[['Data','PostgreSQL catalog and user interactions'],['Recommendations','TF-IDF, semantic, metadata and SVD collaborative retrieval; popularity-aware fusion'],['Search','Lexical + dense retrieval; optional cross-encoder reranking'],['Assistant','Catalog-grounded RAG and personalized user queries']].map(([title,description])=><div key={title} className="bg-[#14141C] rounded-xl p-4 border border-[#24242E]"><h3 className="font-bold text-[#EF233C]">{title}</h3><p className="text-sm text-[#A1A1AA] mt-2">{description}</p></div>)}</div></section>
  </div>;
}
