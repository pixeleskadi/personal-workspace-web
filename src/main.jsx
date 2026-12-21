import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { ArrowRight, CheckCircle2, Mail, NotebookPen, Table2 } from "lucide-react";
import { Mark } from "./brand";
import { initialSession, siteUrl, supabase } from "./supabase";
import Workspace from "./workspace";
import "./styles.css";

function SignIn({ startupError }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(startupError || "");
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(), options: { emailRedirectTo: siteUrl, shouldCreateUser: true },
      });
      if (error) throw error;
      setSent(true);
    } catch (error) {
      setError(error.status === 429 ? "Wait a moment before requesting another email." :
        error.code === "email_address_not_authorized" ? "This project’s mailer currently accepts project team email addresses." :
        "Couldn't send a sign-in link. Check your email address and try again.");
    } finally { setBusy(false); }
  }

  return <main className="login">
    <div className="login-story">
      <Mark />
      <div className="story-content">
        <h1>A place for your work.</h1>
        <p>Write pages and organize information in databases.</p>
        <div className="story-art" aria-hidden="true">
          <div className="art-paper art-back"><Table2 size={42} strokeWidth={1.15} /><i /><i /><i /></div>
          <div className="art-paper art-front"><NotebookPen size={48} strokeWidth={1.05} /><i /><i /><i /></div>
        </div>
      </div>
    </div>
    <div className="login-pane">
      <section className="login-card" aria-label="Sign in">
        <span className="login-symbol">{sent ? <CheckCircle2 size={24} /> : <Mail size={24} />}</span>
        <h2>{sent ? "Check your inbox" : "Sign in"}</h2>
        <p>{sent ? <>We sent a sign-in link to <strong>{email}</strong>. Open it in this browser to continue.</> :
          "Use your email to get a secure sign-in link."}</p>
        {error && <div className="alert" role="alert">{error}</div>}
        {!supabase && <div className="alert" role="alert">Sign-in is awaiting Supabase configuration.</div>}
        {sent ? <button type="button" className="quiet" onClick={() => { setSent(false); setError(""); }}>Send another link</button> :
          <form onSubmit={submit}>
            <label htmlFor="email">Email address</label>
            <input id="email" autoComplete="email" type="email" placeholder="you@example.com" required
              value={email} onChange={event => setEmail(event.target.value)} maxLength={254} />
            <button className="primary" disabled={!supabase || busy}>
              {busy ? "Sending…" : "Send sign-in link"} <ArrowRight size={18} />
            </button>
          </form>}
      </section>
    </div>
  </main>;
}

function App() {
  const [user, setUser] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(Boolean(supabase));
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (active && event !== "INITIAL_SESSION") setUser(session?.user?.email_confirmed_at ? session.user : null);
    });
    initialSession().then(({ data, error }) => {
      if (!active) return;
      const user = data.session?.user;
      setUser(user?.email_confirmed_at ? user : null);
      if (error) setError("This sign-in link could not be used. Request a new one in this browser.");
    }).catch(() => { if (active) setError("Couldn't check your session. Refresh and try again."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  if (loading) return <main className="center" role="status">Opening Personal Workspace…</main>;
  return <HashRouter><Routes>
    <Route path="/login" element={user ? <Navigate to="/" replace /> : <SignIn startupError={error} />} />
    <Route path="/*" element={user ? <Workspace key={user.id} user={user} /> : <Navigate to="/login" replace />} />
  </Routes></HashRouter>;
}

createRoot(document.getElementById("root")).render(<React.StrictMode><App /></React.StrictMode>);
