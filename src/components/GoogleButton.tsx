"use client";
import { useEffect, useState, useRef } from "react";
import Script from "next/script";
import { getToken, setSession } from "@/lib/session";
import { toSessionUser } from "@/lib/session-user";
import { resolveApiBase } from "@/lib/api-base";
import { isDemoMode } from "@/lib/mode";

type Identity = {
  initialize: (opts: {
    client_id: string;
    callback: (result: { credential: string }) => void;
  }) => void;
  renderButton: (
    node: HTMLElement,
    options: { type: string; theme: string; size: string; text: string },
  ) => void;
};
export function GoogleButton({ mode }: { mode: "login" | "signup" | "link" }) {
  const [client, setClient] = useState(""),
    [message, setMessage] = useState("");
  const host = useRef<HTMLDivElement>(null);
  const endpoint = resolveApiBase() + "/auth/google";
  useEffect(() => {
    if (isDemoMode()) return;
    void fetch(endpoint)
      .then((r) => r.json())
      .then((data) => setClient(data.clientId || ""))
      .catch(() => {});
  }, [endpoint]);
  if (!client) return <div className="min-h-10" aria-hidden />;
  async function finish({ credential }: { credential: string }) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(mode === "link" ? { Authorization: "Bearer " + getToken() } : {}),
        },
        body: JSON.stringify({ mode, credential }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Try signing in with email.");
      if (mode === "link") {
        setMessage("Google account linked.");
        return;
      }
      setSession(data.token, toSessionUser(data.user));
      const q = new URLSearchParams(location.search),
        invite = q.get("invite"),
        next = q.get("next");
      location.assign(
        invite
          ? "/join/" + encodeURIComponent(invite)
          : next && /^\/[a-z0-9/-]+$/i.test(next) && !next.startsWith("//")
            ? next
            : "/today",
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Try signing in with email.");
    }
  }
  return (
    <div className="my-3 text-center text-sm">
      {mode === "link" && (
        <p>
          Link your matching Google account for sign-in. This does not connect
          Gmail.
        </p>
      )}
      <div ref={host} className="mt-2 flex justify-center" />
      <Script
        src="https://accounts.google.com/gsi/client"
        onReady={() => {
          const id = (
            window as Window & { google?: { accounts: { id: Identity } } }
          ).google?.accounts.id;
          if (!id || !host.current) return;
          id.initialize({ client_id: client, callback: finish });
          id.renderButton(host.current, {
            type: "standard",
            theme: "outline",
            size: "large",
            text: mode === "signup" ? "signup_with" : "continue_with",
          });
        }}
        onError={() => setMessage("Google sign-in unavailable.")}
      />
      {message && <p role="status">{message}</p>}
    </div>
  );
}
