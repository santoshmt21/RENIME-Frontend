import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { UserPlus } from "lucide-react";
import { Button } from "../components/common/Button";
import { authService } from "../services/auth.service";
import { getErrorMessage } from "../services/api";
import { useAuthStore } from "../stores/auth.store";

export function Register() {
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const setSession = useAuthStore((state) => state.setSession);
  const navigate = useNavigate();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const session = await authService.register(username, email, password);
      setSession(session.access_token, session.user);
      navigate("/", { replace: true });
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-layout">
      <div className="auth-aside">
        <span className="brand-mark">R</span>
        <p className="eyebrow">YOUR WATCHLIST, YOUR WAY</p>
        <h1>Make a little room for more stories.</h1>
        <p>Save what you love. Discover what you didn’t know you were looking for.</p>
      </div>
      <form className="auth-form panel" onSubmit={submit}>
        <p className="eyebrow">START YOUR COLLECTION</p>
        <h2>Create account</h2>
        <p className="muted-copy">A home for your next favorite anime.</p>
        <label className="form-field">
          <span>Username</span>
          <input
            autoComplete="username"
            minLength={3}
            maxLength={50}
            pattern="[A-Za-z0-9_]+"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            required
          />
        </label>
        <label className="form-field">
          <span>Email address</span>
          <input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </label>
        <label className="form-field">
          <span>Password</span>
          <input
            type="password"
            autoComplete="new-password"
            minLength={8}
            maxLength={128}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
          <small>Use at least 8 characters.</small>
        </label>
        {error && <div className="notice notice--error" role="alert">{error}</div>}
        <Button type="submit" fullWidth disabled={busy}>
          <UserPlus size={16} /> {busy ? "Creating account..." : "Create account"}
        </Button>
        <p className="auth-form__switch">Already have an account? <Link to="/login">Sign in</Link></p>
      </form>
    </div>
  );
}
