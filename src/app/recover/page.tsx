"use client";
import { useEffect, useState } from "react";
import { accountMail } from "@/lib/api";
import { clearSession } from "@/lib/session";
import { Button } from "@/components/ui/Button";
export default function Recover() {
  const [mode, setMode] = useState("request"),
    [code, setCode] = useState(""),
    [msg, setMsg] = useState(""),
    [busy, setBusy] = useState(false),
    [done, setDone] = useState(false);
  useEffect(() => {
    const data = /^#(reset|verify)=([a-f0-9]{64})$/.exec(location.hash);
    if (data) {
      setMode(data[1]);
      setCode(data[2]);
      history.replaceState(null, "", "/recover");
    }
  }, []);
  return (
    <form
      className="panel mx-auto mt-12 max-w-md space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        const value = String(new FormData(e.currentTarget).get("value") ?? "");
        try {
          await accountMail(
            mode === "request"
              ? { action: "request", email: value }
              : {
                  action: "finish",
                  code,
                  password: mode === "reset" ? value : undefined,
                },
          );
          if (mode === "reset") clearSession();
          setMsg(
            mode === "request"
              ? "If this member account exists, check your email for a 15-minute link."
              : mode === "reset"
                ? "Password updated. Sign in again."
                : "Email verified.",
          );
          setDone(true);
        } catch (e) {
          setMsg(e instanceof Error ? e.message : "Try again.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <h1 className="font-display text-2xl">
        {mode === "verify" ? "Verify email" : "Reset password"}
      </h1>
      {!done && (
        <>
          {mode === "request" && (
            <p>
              For member accounts. Preconfigured accounts are managed by the app
              administrator.
            </p>
          )}
          {mode !== "verify" && (
            <label className="block">
              {mode === "reset" ? "New password" : "Email"}
              <input
                name="value"
                type={mode === "reset" ? "password" : "email"}
                className="field"
                minLength={mode === "reset" ? 8 : undefined}
                autoComplete={mode === "reset" ? "new-password" : "email"}
                required
              />
            </label>
          )}
          <Button type="submit" disabled={busy}>
            {busy
              ? "Working…"
              : mode === "request"
                ? "Send reset link"
                : "Confirm"}
          </Button>
        </>
      )}
      <p role="status">{msg}</p>
      <a className="tool" href="/login">
        Back to sign in
      </a>
    </form>
  );
}
