import { INTRO_VIDEO, LOCAL_INTRO_VIDEO } from '../config/media';
import { useEffect, useState } from 'react';
import { ArrowRight, Pause, Play } from 'lucide-react';
import { useRef } from 'react';
import { useReducedMotion } from 'motion/react';
import { getErrorMessage } from '../services/api';
import { cmsService, type SiteSettings } from '../services/cms.service';
import '../styles/opening.css';

export default function OpeningPage({ onExplore }: { onExplore: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const reduced = useReducedMotion();
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(null);
  const [settingsError, setSettingsError] = useState('');

  useEffect(() => {
    let active = true;
    cmsService.getPublicSiteSettings().then((settings) => {
      if (active) setSiteSettings(settings);
    }).catch((error: unknown) => {
      if (active) {
        setSettingsError(getErrorMessage(error));
        setSiteSettings({
          intro_video_url: INTRO_VIDEO,
          intro_enabled: true,
        });
      }
    });

    return () => {
      active = false;
    };
  }, []);

  const showVideo = siteSettings !== null && siteSettings.intro_enabled !== false;
  const introVideoUrl = siteSettings?.intro_video_url || INTRO_VIDEO;

  return (
    <main className="renime-opening">
      {showVideo && !failed && (
        <video
          ref={video}
          className="opening-video"
          src={introVideoUrl}
          autoPlay={!reduced}
          muted
          loop
          playsInline
          preload={reduced ? "none" : "auto"}
          aria-hidden="true"
          onError={(event) => {
            const element = event.currentTarget;

            if (!element.dataset.fallback) {
              element.dataset.fallback = "true";
              element.src = LOCAL_INTRO_VIDEO;
              element.load();

              if (!reduced) {
                void element.play().catch(() => {});
              }
            } else {
              setFailed(true);
            }
          }}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
        />
      )}
      <div className="opening-overlay" />
      <div className="opening-content">
        <p className="opening-kicker">THE NEXT GENERATION OF ANIME DISCOVERY</p>
        <h1 className="opening-wordmark"><img src={`${import.meta.env.BASE_URL}images/renime-wordmark.png`} alt="アニメ レコメンド — RENIME" /></h1>
        <p className="opening-tagline">Your Anime Universe. Reimagined.</p>
        <button className="opening-explore" onClick={onExplore}>EXPLORE <ArrowRight size={20} /></button>
        {settingsError && (
          <p className="mt-4 max-w-lg text-xs text-[#FFF4DE]/80" role="status">
            Opening video settings are unavailable; using the default video.
          </p>
        )}
      </div>
      {showVideo && !failed && <button className="opening-play" aria-label={playing ? 'Pause background video' : 'Play background video'} onClick={() => { const v = video.current; if (!v) return; if (v.paused) void v.play().catch(() => setFailed(true)); else v.pause(); }}>{playing ? <Pause size={18}/> : <Play size={18}/>}</button>}
      <div className="opening-footer">RENIME 2.0 <span>·</span> POWERED BY AI</div>
    </main>
  );
}
