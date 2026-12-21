import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const supabase = /^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(url || "") && /^sb_publishable_[\w-]+$/.test(key || "")
  ? createClient(url, key, { auth: {
      flowType: "pkce", detectSessionInUrl: false, storageKey: "personal-workspace-web-auth",
    } })
  : null;

export const siteUrl = new URL(import.meta.env.BASE_URL, window.location.origin).href;

let initial;
export function initialSession() {
  if (initial) return initial;
  const location = new URL(window.location.href);
  const code = location.searchParams.get("code");
  const failed = location.searchParams.has("error") || new URLSearchParams(location.hash.slice(1)).has("error");
  if (code || failed) {
    window.history.replaceState(null, "", import.meta.env.BASE_URL + "#/login");
  }
  initial = failed
    ? Promise.resolve({ data: {}, error: new Error("This sign-in link could not be used. Request a new link.") })
    : code ? supabase.auth.exchangeCodeForSession(code) : supabase.auth.getSession();
  return initial;
}

export const items = () => supabase.from("web_workspace_items");
