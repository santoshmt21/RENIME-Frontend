import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

export function NotFound() {
  return (
    <div className="not-found">
      <span className="not-found__code">404</span>
      <p className="eyebrow">THIS EPISODE DOESN’T EXIST</p>
      <h1>We lost the plot.</h1>
      <p>The page you’re looking for may have moved to another season.</p>
      <Link to="/" className="button button--primary"><ArrowLeft size={16} /> Back home</Link>
    </div>
  );
}
