"use client";
import { useState } from "react";
import { readExams } from "@/lib/exam";
import { downloadTextFile } from "@/lib/download";
import { resolveApiBase } from "@/lib/api-base";
import { clearSession, getSessionUser, getToken } from "@/lib/session";
import { Button } from "./ui/Button";
export function AccountData() {
  const owner = getSessionUser();
  const [busy, setBusy] = useState(false),
    [status, setStatus] = useState("");
  if (!owner) return null;
  const id = owner.id;
  async function submit(credentials?: FormData) {
    if (busy || getSessionUser()?.id !== id) return;
    if (
      credentials &&
      !confirm("Delete this account permanently? This cannot be undone.")
    )
      return;
    setBusy(true);
    setStatus("");
    try {
      const response = await fetch(resolveApiBase() + "/auth/account-data", {
        method: credentials ? "DELETE" : "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + getToken(),
        },
        cache: "no-store",
        body: credentials
          ? JSON.stringify(Object.fromEntries(credentials))
          : undefined,
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || "Could not complete your request.");
      if (credentials) {
        if (!data.deleted) throw new Error("Could not confirm deletion.");
        localStorage.setItem("shared:"+id,"yes");localStorage.removeItem("frogo-exams-" + id);
        for(const key of Object.keys(localStorage))if(key.startsWith("study-sync:"+id+":")||key.startsWith("frogo:plan:"+id+":")||key==="study-cloud:"+id||key==="frogo-goals-"+id)localStorage.removeItem(key);
        clearSession();
        location.replace("/");
      } else {
        downloadTextFile(
          "frogoday.json",
          JSON.stringify({ ...data, deviceExams: readExams(id),devicePractice:Object.fromEntries(Object.keys(localStorage).filter(k=>k.startsWith("practice:"+id+":")).map(k=>[k,JSON.parse(localStorage.getItem(k)||"null")])) }, null, 2),
          "application/json",
        );
        setStatus("Download prepared.");
      }
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="panel">
      <summary>My data</summary>
      <p className="text-sm">
        Download your profile, plans, notes, AI history, rewards and this
        device’s exam records. The file may contain private information. It
        excludes photo files, bank records and payment numbers.
      </p>
      <button className="tool" disabled={busy} onClick={() => void submit()}>
        Download JSON
      </button>
      {owner.role === "member" && (
        <details>
          <summary className="cursor-pointer py-3 font-semibold text-danger">
            Delete account
          </summary>
          <p>
            Deleting your account removes your plans, notes, AI history and
            partner link. Stored media is queued for removal. Copies in email,
            backups and on other devices may remain. Google members can set a
            password through{" "}
            <a className="underline" href="/recover">
              password recovery
            </a>
            .
          </p>
          <form
            className="mt-4 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void submit(new FormData(e.currentTarget));
            }}
          >
            <label>
              Current password
              <input
                name="password"
                type="password"
                className="field"
                required
                autoComplete="current-password"
              />
            </label>
            <label>
              Type DELETE to confirm
              <input
                className="field"
                name="confirmation"
                required
                pattern="DELETE"
              />
            </label>
            <Button variant="danger" type="submit" disabled={busy}>
              Permanently delete my account
            </Button>
          </form>
        </details>
      )}
      <p role="status">{busy ? "Working…" : status}</p>
    </details>
  );
}
