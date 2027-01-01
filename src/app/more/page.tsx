"use client";
import {useStudyLanguage} from "@/lib/study-language";
import { AccountData } from "@/components/AccountData";
import { GoogleButton } from "@/components/GoogleButton";
import Link from "next/link";
import { useEffect, useState } from "react";
import { SESSION_UPDATED_EVENT, getSessionUser } from "@/lib/session";
import { clearSession } from "@/lib/session";
import { PartnerInviteCard } from "@/components/together/PartnerInviteCard";
import { accountMail, apiGetNudgePrefs, apiSetNudgePrefs } from "@/lib/api";
import { useDiary } from "@/lib/diary-store";
import { NAV_ITEMS, filterNavItems } from "@/components/layout/nav";
import { NavIconSvg } from "@/components/layout/NavIcons";
export default function More() {
  const {t:tr,bn,changeLanguage}=useStudyLanguage();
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
      <h1 className="font-display text-3xl">{tr("More")}</h1>
      {Object.entries({
        Study: ["/practice", "/read", "/exam", "/review", "/life"],
        Together: ["/together", "/date", "/rewards"],
        Tools: ["/money", "/plugins", "/humanize", "/emon"],
      }).map(([title, links]) => {
        const visible = filterNavItems(NAV_ITEMS, {
          role: session?.role,
          flags: session?.features,
        }).filter((i) => links.includes(i.href));
        if (!visible.length) return null;
        return (
          <section key={title}>
            <h2 className="mb-2 font-display text-lg">{tr(title)}</h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {visible.map((i) => (
                <Link
                  className="panel flex items-center gap-3 font-semibold text-lavender-deep"
                  href={i.href}
                  key={i.href}
                >
                  <NavIconSvg name={i.icon} />
                  {tr(i.label)}
                </Link>
              ))}
            </div>
          </section>
        );
      })}
      <section className="panel space-y-3">
        <h2 className="font-display text-xl">{tr("Preferences")}</h2><label className="block">Navigation &amp; study labels · ভাষা<select className="field" value={bn?"bn":"en"} onChange={e=>changeLanguage(e.target.value==="bn")}><option value="en">English</option><option value="bn">বাংলা</option></select></label>
        {session && (
          <details>
            <summary className="tool">
              Shared device &amp; local storage
            </summary>
            <p className="text-sm">
              Clearing removes drafts, exams, focus history and practice cards
              from this browser, including unsynced edits. Cloud copies stay in
              your account. Export your data first.
            </p>
            <label className="block py-3">
              <input
                type="checkbox"
                defaultChecked={
                  localStorage.getItem("shared:" + session.id) === "yes"
                }
                onChange={(e) =>
                  localStorage.setItem(
                    "shared:" + session.id,
                    e.target.checked ? "yes" : "no",
                  )
                }
              />{" "}
              Clear this study data whenever I sign out
            </label>
            <button
              className="tool"
              onClick={() => {
                if (
                  confirm(
                    "Remove local study data, including unsynced edits, and sign out?",
                  )
                ) {
                  localStorage.setItem("shared:" + session.id, "yes");
                  clearSession();
                  location.replace("/login");
                }
              }}
            >
              Clear local study data &amp; sign out
            </button>
          </details>
        )}
        {!demoMode && session && (
          <label className="flex gap-2">
            <input
              type="checkbox"
              defaultChecked={
                localStorage.getItem("study-cloud:" + session.id) === "yes"
              }
              onChange={(e) =>
                localStorage.setItem(
                  "study-cloud:" + session.id,
                  e.target.checked ? "yes" : "no",
                )
              }
            />
            Sync drafts and exams on this device. Turning off sync keeps
            existing copies.
          </label>
        )}
        <label className="block">
          Fourth mobile tab
          <select
            className="field"
            defaultValue={
              (typeof window !== "undefined" &&
                localStorage.getItem("frogo-pin-" + session?.id)) ||
              (session?.role === "member" &&
              !session.partnerId &&
              !session.partner
                ? "/exam"
                : "/together")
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
                [
                  "/practice",
                  "/together",
                  "/review",
                  "/rewards",
                  "/exam",
                  "/life",
                ].includes(i.href),
              )
              .map((i) => (
                <option value={i.href} key={i.href}>
                  {tr(i.label)}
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
            pauseTaskUntil: data.pauseTaskUntil,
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
            checked={data[key] === true}
            onChange={(e) => setData({ ...data, [key]: e.target.checked })}
          />
          {label}
        </label>
      ))}
      <div className="rounded-xl bg-ivory p-3 text-sm">
        Partner preview ·{" "}
        {data.shareTasks
          ? "Checklist and focus visible"
          : "Focus off · Check separate Frog list approvals in Together"}{" "}
        · {data.shareNotebook ? "Notebook shared" : "Notebook private"}. Save to
        apply.
      </div>
      <label className="block">
        Pause timed task emails through (Dhaka)
        <input
          className="field"
          type="date"
          value={data.pauseTaskUntil || ""}
          onChange={(e) => setData({ ...data, pauseTaskUntil: e.target.value })}
        />
      </label>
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
