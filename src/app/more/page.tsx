"use client";
import { AccountData } from "@/components/AccountData";
import { GoogleButton } from "@/components/GoogleButton";
import Link from "next/link";
import { useEffect, useState } from "react";
import { SESSION_UPDATED_EVENT, getSessionUser } from "@/lib/session";
import { PartnerInviteCard } from "@/components/together/PartnerInviteCard";
import { accountMail, apiGetNudgePrefs, apiSetNudgePrefs } from "@/lib/api";
import { useDiary } from "@/lib/diary-store";
import { NAV_ITEMS, filterNavItems } from "@/components/layout/nav";
import { NavIconSvg } from "@/components/layout/NavIcons";
export default function More() {
  const session = getSessionUser();
  const { demoMode } = useDiary();
  const [theme, setTheme] = useState("day"),
    [msg, setMsg] = useState(""),
    [verified, setVerified] = useState(false);
  useEffect(() => {
    setTheme(document.documentElement.dataset.theme || "day");
    if (!demoMode)
      void accountMail({ action: "status" })
        .then((r) => setVerified(!!r.verified))
        .catch(() => setMsg("Unable to check email status."));
  }, [demoMode]);
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="font-display text-3xl">More</h1>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {filterNavItems(NAV_ITEMS, {
          flags: session?.features,
          role: session?.role,
        })
          .filter((i) => "moreOnly" in i || i.href === "/together")
          .map((i) => (
            <Link
              className="panel flex items-center gap-3 font-semibold text-lavender-deep"
              href={i.href}
              key={i.href}
            >
              <NavIconSvg name={i.icon} />
              {i.label}
            </Link>
          ))}
      </div>
      <section className="panel space-y-3">
        <h2 className="font-display text-xl">Preferences</h2>
        <label className="block">
          Fourth mobile tab
          <select
            className="field"
            defaultValue={
              (typeof window !== "undefined" &&
                localStorage.getItem("frogo-pin-" + session?.id)) ||
              "/together"
            }
            onChange={(e) => {
              localStorage.setItem("frogo-pin-" + session?.id, e.target.value);
              window.dispatchEvent(new Event(SESSION_UPDATED_EVENT));
            }}
          >
            {filterNavItems(NAV_ITEMS, {
              role: session?.role,
              flags: session?.features,
            })
              .filter((i) =>
                ["/together", "/review", "/rewards", "/exam", "/life"].includes(
                  i.href,
                ),
              )
              .map((i) => (
                <option value={i.href} key={i.href}>
                  {i.label}
                </option>
              ))}
          </select>
        </label>
        <div>
          Appearance{" "}
          {["day", "night"].map((t) => (
            <button
              key={t}
              className="tool capitalize"
              aria-pressed={theme === t}
              onClick={() => {
                document.documentElement.dataset.theme = t;
                localStorage.setItem("frogo-theme", t);
                setTheme(t);
              }}
            >
              {t}
            </button>
          ))}
        </div>
        {!demoMode && (
          <div>
            {verified ? (
              "Email verified"
            ) : (
              <button
                className="tool"
                onClick={async () => {
                  try {
                    await accountMail({ action: "verify" });
                    setMsg(
                      "Check your email. Allow 90 seconds before resending.",
                    );
                  } catch (e) {
                    setMsg(e instanceof Error ? e.message : "Try again.");
                  }
                }}
              >
                Send verification link
              </button>
            )}
            <p role="status">{msg}</p>
          </div>
        )}
        <Link className="tool" href="/privacy">
          Privacy and data use
        </Link>
      </section>
      {session?.role === "member" && <GoogleButton mode="link" />}
      {!demoMode && <Sharing />}
      {!demoMode && <AccountData />}
      {session?.partner && <PartnerInviteCard />}
    </div>
  );
}

function Sharing() {
  const [data, setData] =
    useState<Awaited<ReturnType<typeof apiGetNudgePrefs>>["prefs"]>();
  const [status, setStatus] = useState("Loading preferences…"),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    void apiGetNudgePrefs()
      .then((r) => {
        setData(r.prefs);
        setStatus("");
      })
      .catch(() => setStatus("Could not load sharing settings."));
  }, []);
  if (!data) return <p role="status">{status}</p>;
  return (
    <form
      className="panel space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          await apiSetNudgePrefs({
            shareNotebook: data.shareNotebook,
            shareTasks: data.shareTasks,
            taskEmail: data.taskEmail,
            penalties: data.penalties,
            quietStart: data.quietStart,
            quietEnd: data.quietEnd,
          });
          setStatus("Settings saved.");
        } catch {
          setStatus("Could not save settings. Try again.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2 className="font-display text-xl">Sharing and reminders</h2>
      {(
        [
          ["shareTasks", "Share checklist titles and focus with my partner"],
          ["shareNotebook", "Share confirmed notebook photos with my partner"],
          [
            "penalties",
            "Apply the nightly low-completion penalty (turn off for gentle mode)",
          ],
          ["taskEmail", "Email me before scheduled tasks"],
        ] as const
      ).map(([key, label]) => (
        <label key={key} className="flex items-center gap-3">
          <input
            type="checkbox"
            className="h-5 w-5 accent-lavender"
            checked={data[key] !== false}
            onChange={(e) => setData({ ...data, [key]: e.target.checked })}
          />
          {label}
        </label>
      ))}
      <p className="text-sm">
        Quiet hours for timed task emails in Dhaka. Leave both empty to disable.
        Other notifications have separate settings in your account menu.
      </p>
      <div className="grid grid-cols-2 gap-3">
        {(["quietStart", "quietEnd"] as const).map((k) => (
          <label key={k}>
            {k === "quietStart" ? "From" : "Until"}
            <input
              type="time"
              className="field"
              required={!!data.quietStart || !!data.quietEnd}
              value={data[k] || ""}
              onChange={(e) => setData({ ...data, [k]: e.target.value })}
            />
          </label>
        ))}
      </div>
      <button disabled={busy} className="tool" type="submit">
        Save preferences
      </button>
      <p role="status">{status}</p>
    </form>
  );
}
