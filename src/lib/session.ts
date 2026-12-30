const TOKEN_KEY = "arin-study-diary-token";
const USER_KEY = "arin-study-diary-user";
const AUTH_COOKIE = "arin_diary_auth";

export type SessionFeatureFlags = {
  money: boolean;
  rewards: boolean;
  diary: boolean;
    interview?: boolean;
    french?: boolean; hsc?: boolean; awsExam?: boolean;
};

export interface SessionPartner {
  id: string;
  role: "arin" | "emon" | "member";
  displayName: string;
  avatarDataUrl?: string | null;
}

export interface SessionUser {
  id: string;
  role: "arin" | "emon" | "member";
  email: string;
  displayName?: string;
  avatarDataUrl?: string | null;
  features?: SessionFeatureFlags;
  partnerId?: string | null;
  partner?: SessionPartner | null;
}

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function getSessionUser(): SessionUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as SessionUser) : null;
  } catch {
    return null;
  }
}

export const SESSION_UPDATED_EVENT = "arin-session-updated";

function notifySessionUpdated() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(SESSION_UPDATED_EVENT));
}

export function setSession(token: string, user: SessionUser) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  // Middleware gate (not the JWT — API still uses Bearer token)
  document.cookie = `${AUTH_COOKIE}=1; Path=/; Max-Age=${60 * 60 * 24 * 30}; SameSite=Lax`;
  notifySessionUpdated();
}

export function clearSession() {
 const id=getSessionUser()?.id;
 if(id&&localStorage.getItem("shared:"+id)==="yes"){
 try{indexedDB.deleteDatabase("frogo-clips:"+id)}catch{}
 for(const key of Object.keys(localStorage))if(["study-sync:","practice:","frogo:plan:"].some(prefix=>key.startsWith(prefix+id+":"))||["frogo-exams-","study-cloud:","frogo-goals-"].some(prefix=>key===prefix+id))localStorage.removeItem(key)
 }
  for(const key of Object.keys(sessionStorage))if(key.startsWith("frogo:")||key==="arin-frog-focus-v1"||key==="arin-study-diary-wallet-v1")sessionStorage.removeItem(key);
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  document.cookie = `${AUTH_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
  notifySessionUpdated();
}

export function isLoggedIn(): boolean {
  return Boolean(getToken());
}
