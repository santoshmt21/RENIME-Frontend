import { useState } from 'react';
import { ArrowRight, Pause, Play } from 'lucide-react';
import { useRef } from 'react';
import { useReducedMotion } from 'motion/react';
import '../styles/opening.css';

export default function OpeningPage({ onExplore }: { onExplore: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const reduced = useReducedMotion();
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <main className="renime-opening">
      {!failed && <video ref={video} className="opening-video" autoPlay={!reduced} muted loop playsInline preload="metadata" aria-hidden="true" onError={() => setFailed(true)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}>
        <source src={`${import.meta.env.BASE_URL}videos/renime-intro.mp4`} type="video/mp4" />
      </video>}
      <div className="opening-overlay" />
      <div className="opening-content">
        <p className="opening-kicker">THE NEXT GENERATION OF ANIME DISCOVERY</p>
        <h1 className="opening-wordmark"><img src={`${import.meta.env.BASE_URL}images/renime-wordmark.png`} alt="アニメ レコメンド — RENIME" /></h1>
        <p className="opening-tagline">Your Anime Universe. Reimagined.</p>
        <button className="opening-explore" onClick={onExplore}>EXPLORE <ArrowRight size={20} /></button>
      </div>
      {!failed && <button className="opening-play" aria-label={playing ? 'Pause background video' : 'Play background video'} onClick={() => { const v = video.current; if (!v) return; if (v.paused) void v.play().catch(() => setFailed(true)); else v.pause(); }}>{playing ? <Pause size={18}/> : <Play size={18}/>}</button>}
      <div className="opening-footer">RENIME 2.0 <span>·</span> POWERED BY AI</div>
    </main>
  );
}
