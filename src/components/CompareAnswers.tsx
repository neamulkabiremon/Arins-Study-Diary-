"use client";
import { useState, useEffect } from "react";
import { voiceClip } from "@/lib/voice-clips";
import { getToken } from "@/lib/session";
import { resolveApiBase } from "@/lib/api-base";
type Row = {
  index: number;
  score: number;
  answer?: string;
  delivery?: { wpm: number; pauses: number };
};
type Attempt = { date: string; id: string; mode: string; results: Row[] };
function Clip({ owner, id }: { owner: string; id: string }) {
  const [url, set] = useState("");
  useEffect(() => {
    let active = true,
      link = "";
    void voiceClip(owner, id)
      .then((blob) => {
        if (active && blob) {
          link = URL.createObjectURL(blob);
          set(link);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
      if (link) URL.revokeObjectURL(link);
    };
  }, [id, owner]);
  return url ? (
    <div>
      <audio controls src={url} className="w-full" />
      <button
        className="tool"
        onClick={async () => {
          await voiceClip(owner, id, null);
          URL.revokeObjectURL(url);
          set("");
        }}
      >
        Delete local audio
      </button>
    </div>
  ) : null;
}
export default function CompareAnswers({
  owner,
  index,
  history,
  current,
}: {
  owner: string;
  index: number;
  history: Attempt[];
  current: Attempt;
}) {
  const [comparison, set] = useState<Attempt>(),
    [error, fail] = useState("");
  const options = history.filter(
    (a) =>
      a.id !== current.id &&
      a.mode.startsWith("Answer ·") &&
      a.results.some((r) => r.index === index),
  );
  async function load(id: string) {
    fail("");
    try {
      const res = await fetch(
        resolveApiBase() +
          "/practice-tracks?track=interview&entry=" +
          encodeURIComponent(id),
        {
          headers: { Authorization: "Bearer " + getToken() },
          cache: "no-store",
        },
      );
      if (!res.ok) throw Error();
      set(await res.json());
    } catch {
      fail("Couldn’t retrieve answer. Retry.");
    }
  }
  return (
    <div className="space-y-3">
      <Clip id={current.id} owner={owner} />
      {!!options.length && (
        <details>
          <summary
            className="cursor-pointer font-bold py-3"
            onClick={(e) => {
              if (
                !comparison &&
                !e.currentTarget.parentElement?.hasAttribute("open")
              )
                void load(options[0].id);
            }}
          >
            Compare responses · {options.length}
          </summary>
          <select
            className="w-full border rounded-lg p-2"
            aria-label="Compare with"
            value={comparison?.id || options[0].id}
            onChange={(e) => load(e.target.value)}
          >
            {options.map((a) => (
              <option key={a.id} value={a.id}>
                {new Date(a.date).toLocaleString()}
              </option>
            ))}
          </select>
          {error}
          {comparison && (
            <div className="grid sm:grid-cols-2 gap-2 mt-2">
              {[comparison, current].map((a) => {
                const r = a.results.find((r) => r.index === index);
                return (
                  r && (
                    <article
                      className="min-w-0 rounded-xl p-3 bg-blue-50 break-words"
                      key={a.id}
                    >
                      <strong>
                        {new Date(a.date).toLocaleDateString()} · {r.score}/10
                      </strong>
                      {r.delivery && (
                        <p>
                          {r.delivery.wpm} wpm · {r.delivery.pauses} pauses
                        </p>
                      )}
                      <p>{r.answer}</p>
                      {a.id !== current.id && (
                        <Clip key={a.id} id={a.id} owner={owner} />
                      )}
                    </article>
                  )
                );
              })}
            </div>
          )}
        </details>
      )}
    </div>
  );
}
