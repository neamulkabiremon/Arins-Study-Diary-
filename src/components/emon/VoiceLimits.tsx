"use client";
import { useState } from "react";
import { getToken } from "@/lib/session";
import { resolveApiBase } from "@/lib/api-base";
type Policy = { minutes: number; cents: number; premium: boolean };
type Meter = {
  seconds: number;
  characters: number;
  micro: number;
  policy: Policy;
};
export default function VoiceLimits({ id }: { id: string }) {
  const [row, set] = useState<Meter>(),
    [status, say] = useState(""),
    [busy, wait] = useState(false);
  async function load(policy?: Policy) {
    wait(true);
    say("Working…");
    try {
      const r = await fetch(resolveApiBase() + "/interview-meter", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + getToken(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ id, policy }),
      });
      if (!r.ok) throw Error();
      const v = await r.json();
      if (!v.policy) throw Error();
      set(v);
      say(policy ? "Saved" : "");
    } catch {
      say("Couldn’t update voice settings. Try again.");
    } finally {
      wait(false);
    }
  }
  return (
    <details
      className="mt-3"
      onToggle={(e) => {
        if (e.currentTarget.open && !busy) void load();
      }}
    >
      <summary className="font-semibold cursor-pointer">
        Interview voice usage & limits
      </summary>
      {row && (
        <form
          className="space-y-3 text-sm mt-3"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void load({
              minutes: Number(f.get("minutes")),
              cents: Math.round(Number(f.get("usd")) * 100),
              premium: f.has("premium"),
            });
          }}
        >
          <p>
            {(row.seconds / 60).toFixed(1)} min today · {row.characters}{" "}
            characters this month · ${(row.micro / 1e6).toFixed(3)} reserved
          </p>
          <fieldset
            disabled={busy}
            className="space-y-2"
            key={JSON.stringify(row.policy)}
          >
            <label className="block">
              Daily AWS microphone minutes
              <input
                className="field w-full"
                type="number"
                required
                name="minutes"
                min={0}
                max={1440}
                defaultValue={row.policy.minutes}
              />
            </label>
            <label className="block">
              Monthly estimated speech allowance (USD)
              <input
                className="field w-full"
                type="number"
                required
                name="usd"
                min={0}
                max={500}
                step=".01"
                defaultValue={row.policy.cents / 100}
              />
            </label>
            <label className="block">
              <input
                type="checkbox"
                name="premium"
                defaultChecked={row.policy.premium}
              />{" "}
              Allow optional Singapore generative speech
            </label>
            <p>
              Dhaka resets. Estimates reserve $0.001 per second (15 s minimum),
              $16 or $30 per million characters, including failed requests.
              Excludes AI coaching and other services. Actual AWS bills vary.
            </p>
            <button className="tool">Save voice limits</button>
          </fieldset>
        </form>
      )}
      <p role="status">{status}</p>
    </details>
  );
}
