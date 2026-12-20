import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff, LogIn } from "lucide-react";
import { Button } from "../components/common/Button";
import { authService } from "../services/auth.service";
import { getErrorMessage } from "../services/api";
import { useAuthStore } from "../stores/auth.store";

export function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const setSession = useAuthStore((state) => state.setSession);
  const navigate = useNavigate();
  const location = useLocation();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const session = await authService.login(email, password);
      setSession(session.access_token, session.user);
      const destination = (location.state as { from?: string } | null)?.from ?? "/";
      navigate(destination, { replace: true });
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
        <p className="eyebrow">A BETTER WAY TO FIND YOUR NEXT WATCH</p>
        <h1>Come back to the stories you love.</h1>
        <p>Keep your favorites close and let RENIME learn what moves you.</p>
      </div>
      <form className="auth-form panel" onSubmit={submit}>
        <p className="eyebrow">WELCOME BACK</p>
        <h2>Sign in</h2>
        <p className="muted-copy">Pick up where your next great story begins.</p>
        <label className="form-field">
          <span>Email address</span>
          <input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </label>
        <label className="form-field">
          <span>Password</span>
          <div className="password-input">
            <input
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
            <button type="button" aria-label="Toggle password visibility" onClick={() => setShowPassword((value) => !value)}>
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
        </label>
        {error && <div className="notice notice--error" role="alert">{error}</div>}
        <Button type="submit" fullWidth disabled={busy}>
          <LogIn size={16} /> {busy ? "Signing in..." : "Sign in"}
        </Button>
        <p className="auth-form__switch">New to RENIME? <Link to="/register">Create an account</Link></p>
      </form>
    </div>
  );
}
