"use client";
import { useState, useEffect } from "react";
import { narrate, voiceKey, stopVoice } from "@/lib/narration";
export default function Speaker({ french = false }: { french?: boolean }) {
  const [value, set] = useState(
    () => localStorage.getItem(voiceKey(french)) || "0",
  );
  useEffect(() => () => stopVoice(), []);
  return (
    <div className="flex items-center flex-wrap gap-2 text-sm">
      <label>
        Voice{" "}
        <select
          className="rounded-xl border bg-white p-2"
          value={value}
          onChange={(e) => {
            stopVoice();
            localStorage.setItem(voiceKey(french), e.target.value);
            set(e.target.value);
          }}
        >
          <option value="0">{french ? "Léa" : "Danielle"}</option>
          <option value="1">{french ? "Rémi" : "Gregory"}</option>
        </select>
      </label>
      <button
        className="underline px-2"
        onClick={() =>
          void narrate(
            french
              ? "Bonjour ! On commence la leçon ?"
              : "Welcome. Let's talk about your plans for France.",
            french ? "french" : "interview",
            french ? "fr" : "en",
          )
        }
      >
        Preview
      </button>
      <button className="underline px-2" onClick={stopVoice}>
        Stop
      </button>
      <small className="w-full">
        Amazon Polly neural voice · Device speech if unavailable
      </small>
    </div>
  );
}
