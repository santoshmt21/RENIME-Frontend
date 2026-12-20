import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { animeAPI } from '../services/api';

type Anime = { id: number; mal_id: number; title: string; poster_url?: string | null; banner_url?: string | null; score?: number | null; year?: number | null; type?: string; episodes?: number | null };
type Preview = { id: number; posterGradient: string; bannerGradient?: string };
const titles: [number, number, string][] = [
 [9253,9253,'Steins;Gate'], [1535,1535,'Death Note'], [52991,52991,'Frieren'],
 [1575,1575,'Code Geass'], [32281,32281,'Kimi no Na wa'], [28851,28851,'Koe no Katachi'],
 [19,19,'Monster'], [31043,31043,'Boku dake ga Inai Machi'], [13601,13601,'Psycho-Pass'],
 [5114,5114,'Fullmetal Alchemist: Brotherhood'], [55701,57334,'Dandadan'], [54492,54492,'Kusuriya no Hitorigoto'],
];
const Artwork = createContext<Record<number, Anime>>({});
let pending: Promise<Record<number, Anime>> | undefined;
function loadArtwork() {
 if (!pending) pending = Promise.all(titles.map(async ([previewId, malId, query]) => {
   try { const data = await animeAPI.search(query, 100); const match = (data.items as Anime[]).find(a => a.mal_id === malId); return match ? [previewId, match] as const : null; }
   catch { return null; }
 })).then(entries => Object.fromEntries(entries.filter((entry): entry is NonNullable<typeof entry> => entry !== null))).finally(() => { pending = undefined; });
 return pending;
}
export function ArtworkProvider({children}: {children: ReactNode}) {
 const [items,setItems] = useState<Record<number,Anime>>({});
 useEffect(() => { let active = true; loadArtwork().then(data => { if(active) setItems(data); }); return () => {active=false;}; },[]);
 return <Artwork.Provider value={items}>{children}</Artwork.Provider>;
}
export function useArtwork() {
 const items = useContext(Artwork);
 return {
   liveId: (id: number) => items[id]?.id,
   background: (a: Preview, hero = false) => {
     const item = items[a.id]; const url = hero ? item?.banner_url || item?.poster_url : item?.poster_url;
     const fallback = hero ? a.bannerGradient || a.posterGradient : a.posterGradient;
     if (!url || !/^https?:\/\//i.test(url)) return fallback;
     const image = `url(${JSON.stringify(url)})`;
     return hero ? `linear-gradient(90deg,#08080C 12%,rgba(8,8,12,.75) 42%,transparent 78%), ${image} right center / auto 100% no-repeat, ${fallback}` : `linear-gradient(180deg,rgba(0,0,0,.15),transparent 40%,rgba(0,0,0,.45)), ${image} center / cover no-repeat, ${fallback}`;
   }
 };
}
function Poster({anime}: {anime: Anime}) {
 const [failed,setFailed]=useState(false);
 return anime.poster_url && !failed ? <img src={anime.poster_url} alt={anime.title} loading="lazy" onError={()=>setFailed(true)} className="w-full aspect-[2/3] object-cover transition-transform duration-300 group-hover:scale-105"/> : <div className="w-full aspect-[2/3] grid place-items-center bg-[#24242E] text-gray-400 text-xs">No poster available</div>;
}
export function LiveAnimeRow({kind,onSelect}: {kind:'popular'|'topRated'|'latest';onSelect:(id:number)=>void}) {
 const [items,setItems]=useState<Anime[]>([]); const [status,setStatus]=useState('loading'); const [retry,setRetry]=useState(0);
 useEffect(()=>{let active=true; setStatus('loading'); animeAPI[kind](5).then(data=>{if(active){setItems(data.items);setStatus('done');}}).catch(()=>{if(active)setStatus('error');});return()=>{active=false;};},[kind,retry]);
 if(status==='loading')return <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">{Array.from({length:5},(_,i)=><div key={i} className="aspect-[2/3] rounded-xl bg-[#14141C] animate-pulse"/>)}</div>;
 if(status==='error')return <div className="p-5 rounded-xl border border-[#24242E] text-gray-400">Catalog unavailable. <button onClick={()=>setRetry(v=>v+1)} className="text-[#EF233C] underline">Retry</button></div>;
 if(!items.length)return <p className="text-gray-400">No titles available.</p>;
 return <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">{items.map(a=><button key={a.id} onClick={()=>onSelect(a.id)} className="group text-left overflow-hidden rounded-xl border border-[#24242E] bg-[#14141C] hover:border-[#EF233C] transition-colors"><div className="relative overflow-hidden"><Poster anime={a}/><span className="absolute top-3 left-3 bg-black/80 rounded-md px-2 py-1 text-xs text-white">★ {a.score?.toFixed(2) ?? 'N/A'}</span></div><div className="p-3"><p className="font-semibold text-sm line-clamp-2">{a.title}</p><p className="text-xs text-gray-400 mt-2">{[a.year,a.type,a.episodes==null?null:`${a.episodes} ep`].filter(Boolean).join(' · ')}</p></div></button>)}</div>;
}
