import { ArrowRight, Compass, MessageCircle, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { HeroSection } from "../components/home/HeroSection";
import { PopularSection } from "../components/home/PopularSection";
import { TrendingSection } from "../components/home/TrendingSection";

export function Home() {
  return (
    <>
      <HeroSection />
      <div className="home-content">
        <div className="home-intro">
          <div>
            <p className="eyebrow">A LITTLE LESS SCROLLING, A LOT MORE FEELING</p>
            <h2>Stories worth staying up for.</h2>
          </div>
          <p>
            From the shows everyone loves to the one you somehow missed,
            your next favorite is somewhere in here.
          </p>
        </div>
        <PopularSection />
        <section className="discovery-banner">
          <div className="discovery-banner__icon"><Sparkles size={20} /></div>
          <div>
            <p className="eyebrow">MADE FOR YOUR KIND OF STORY</p>
            <h2>Not sure what you’re in the mood for?</h2>
            <p>Tell RENIME AI what you love. It’ll find something that fits.</p>
          </div>
          <Link className="button button--primary" to="/ai-chat">
            Ask the assistant <ArrowRight size={16} />
          </Link>
        </section>
        <TrendingSection />
        <div className="home-quicklinks">
          <Link to="/explore"><Compass size={18} /> Browse the full catalog</Link>
          <Link to="/ai-chat"><MessageCircle size={18} /> Find a show by describing it</Link>
        </div>
      </div>
    </>
  );
}
