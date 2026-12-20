import { ExternalLink, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";

export function Footer() {
  return (
    <footer className="footer">
      <Link to="/" className="footer__brand">
        <Sparkles size={15} /> Made for anime people.
      </Link>
      <span>RENIME helps you find the story you want to live in.</span>
      <a
        href="https://github.com"
        target="_blank"
        rel="noreferrer"
        aria-label="GitHub"
      >
        <ExternalLink size={16} />
      </a>
    </footer>
  );
}
