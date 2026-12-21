import { useEffect, useState } from 'react';
import { animeAPI } from '../services/api';
import axios from 'axios';

interface Anime {
  id: number; title: string; original_title?: string; japanese_title?: string | null;
  poster_url?: string | null; banner_url?: string | null; year?: number | null;
  type?: string | null; episodes?: number | null; score?: number | null; rating_count?: number | null;
  genres?: string[]; synopsis?: string | null; studios?: string[]; producers?: string[];
  themes?: string[]; source_material?: string | null; content_rating?: string | null;
  related_anime?: Anime[]; matched_genres?: string[]; matched_themes?: string[];
}
function Poster({ anime, className = '' }: { anime: Anime; className?: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [anime.poster_url]);
  return anime.poster_url && !failed ? <img src={anime.poster_url} alt={anime.title} onError={() => setFailed(true)} className={`object-cover rounded-lg ${className}`} loading="lazy" /> : <div className={`bg-[#24242E] rounded-lg grid place-items-center text-xs text-gray-400 ${className}`}>No poster</div>;
}
const meta = (a: Anime) => [a.year, a.type, a.episodes == null ? null : `${a.episodes} ep`].filter(Boolean).join(' · ');
export function LiveTitleResults({ query, onSelect }: { query: string; onSelect: (id: number) => void }) {
  const [items, setItems] = useState<Anime[]>([]);
  const [state, setState] = useState('idle');
  useEffect(() => {
    let active = true; setItems([]);
    if (query.trim().length < 2) { setState('idle'); return; }
    setState('loading');
    const timer = window.setTimeout(async () => {
      try { const data = await animeAPI.search(query.trim(), 10); if (active) { setItems(data.items); setState('done'); } }
      catch { if (active) setState('error'); }
    }, 300);
    return () => { active = false; window.clearTimeout(timer); };
  }, [query]);
  return <div className="space-y-1">
    {state === 'idle' && <p className="p-3 text-xs text-gray-400">Enter at least two characters.</p>}
    {state === 'loading' && <p className="p-3 text-sm text-gray-400">Searching live catalog…</p>}
    {state === 'error' && <p className="p-3 text-sm text-red-400">Search unavailable. Check the backend connection.</p>}
    {state === 'done' && !items.length && <p className="p-3 text-sm text-gray-400">No matching titles.</p>}
    {items.map(a => <button key={a.id} onClick={() => onSelect(a.id)} className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-[#24242E] text-left"><Poster anime={a} className="w-12 h-16 shrink-0"/><div className="flex-1 min-w-0"><p className="text-sm font-semibold">{a.title}</p><p className="text-xs text-gray-400">{meta(a)}</p></div><span className="text-xs text-[#EF233C]">★ {a.score?.toFixed(2) ?? 'N/A'}</span></button>)}
  </div>;
}
export function LiveAnimeDetails({ id, onSelect, onBack, controls }: { controls?: import("react").ReactNode; id: number; onSelect: (id: number) => void; onBack: () => void }) {
  const [anime, setAnime] = useState<Anime | null>(null);
  const [error, setError] = useState('');
  const [similar, setSimilar] = useState<Anime[]>([]);
  const [similarState, setSimilarState] = useState('loading');
  useEffect(() => {
    let active = true; setAnime(null); setError(''); setSimilar([]); setSimilarState('loading');
    animeAPI.details(id).then(a => { if (active) setAnime(a); }).catch(e => { if (active) setError(axios.isAxiosError(e) && e.response?.status === 404 ? 'Anime not found in the live catalog.' : 'Unable to connect to the anime details API.'); });
    animeAPI.similar(id, 10).then(r => { if (active) { setSimilar(r.recommendations); setSimilarState('done'); } }).catch(() => { if (active) setSimilarState('error'); });
    return () => { active = false; };
  }, [id]);
  const cards = (items: Anime[]) => <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">{items.map(a => <button key={a.id} onClick={() => onSelect(a.id)} className="text-left rounded-xl bg-[#14141C] border border-[#24242E] overflow-hidden hover:border-[#EF233C] p-3"><Poster anime={a} className="w-full aspect-[2/3]"/><p className="font-semibold mt-3 text-sm">{a.title}</p><p className="text-xs text-gray-400">{meta(a)} · ★ {a.score?.toFixed(2) ?? 'N/A'}</p>{!!a.matched_themes?.length && <p className="text-xs text-gray-400 mt-2">Shared themes: {a.matched_themes.slice(0,3).join(', ')}</p>}</button>)}</div>;
  return <div className="max-w-7xl mx-auto px-5 pt-28 pb-16 space-y-8"><button onClick={onBack} className="text-sm text-gray-400 hover:text-white">← Back to Discovery</button>{error ? <p className="text-red-400">{error}</p> : !anime ? <p>Loading anime details…</p> : <><div className="grid md:grid-cols-[260px_1fr] gap-8"><Poster anime={anime} className="w-full max-w-[300px] aspect-[2/3]"/><div className="space-y-4"><p className="text-xs tracking-widest text-[#EF233C]">LIVE CATALOG · #{anime.id}</p><p className="text-gray-400">{anime.japanese_title || anime.original_title}</p><h1 className="text-4xl font-black">{anime.title}</h1><p className="text-gray-300">★ {anime.score?.toFixed(2) ?? 'N/A'} · {meta(anime)} · {anime.content_rating}</p><div className="flex flex-wrap gap-2">{anime.genres?.map(g => <span key={g} className="rounded-full border border-[#24242E] px-3 py-1 text-xs">{g}</span>)}</div><p className="leading-relaxed text-gray-300 whitespace-pre-line">{anime.synopsis || 'Synopsis unavailable.'}</p><p className="text-sm text-gray-400">Studio: {anime.studios?.join(', ') || 'Unknown'} · Source: {anime.source_material || 'Unknown'}</p>{controls}</div></div><section><h2 className="text-2xl font-bold mb-4">Related anime</h2>{anime.related_anime?.length ? cards(anime.related_anime) : <p className="text-gray-400">No related titles available.</p>}</section><section><h2 className="text-2xl font-bold mb-4">AI-generated similar anime</h2>{similarState === 'loading' ? <p>Generating recommendations…</p> : similarState === 'error' ? <p className="text-red-400">Recommendations unavailable.</p> : similar.length ? cards(similar) : <p>No recommendations found.</p>}</section></>}</div>;
}
