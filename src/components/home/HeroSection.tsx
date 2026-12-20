import { useState, type FormEvent } from "react";
import { ArrowDown, ArrowRight, Search, Sparkles } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "../common/Button";

export function HeroSection() {
  const [query, setQuery] = useState("");
  const navigate = useNavigate();

  const search = (event: FormEvent) => {
    event.preventDefault();
    const value = query.trim();
    navigate(value ? `/explore?q=${encodeURIComponent(value)}` : "/explore");
  };

  return (
    <section className="hero">
      <div className="hero__backdrop" />
      <div className="hero__orb hero__orb--one" />
      <div className="hero__orb hero__orb--two" />
      <div className="hero__content">
        <div className="hero__badge"><Sparkles size={14} /> YOUR NEXT FAVORITE STORY STARTS HERE</div>
        <h1>Find the anime<br />that <span>feels like you.</span></h1>
        <p>
          Explore thousands of worlds, discover hidden gems, and let your next
          obsession find you.
        </p>
        <form className="hero-search" onSubmit={search}>
          <Search size={19} />
          <input
            aria-label="Search anime"
            placeholder="Try “dark fantasy with a strong heroine”"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <Button type="submit">
            Discover <ArrowRight size={16} />
          </Button>
        </form>
        <div className="hero__suggestions">
          <span>Try:</span>
          {["mind-bending", "cozy fantasy", "short & brilliant"].map((item) => (
            <button
              type="button"
              key={item}
              onClick={() => navigate(`/explore?q=${encodeURIComponent(item)}`)}
            >
              {item}
            </button>
          ))}
        </div>
      </div>
      <a className="hero__scroll" href="#popular">
        <ArrowDown size={15} /> SCROLL TO EXPLORE
      </a>
      <div className="hero__index"><span>01</span> / 04</div>
    </section>
  );
}
