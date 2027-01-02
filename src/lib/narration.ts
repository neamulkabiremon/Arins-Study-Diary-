import { getSessionUser, getToken } from "./session";
import { resolveApiBase } from "./api-base";
let ctx: AudioContext | undefined,
  source: AudioBufferSourceNode | undefined,
  active: AbortController | undefined;
const clips = new Map<string, AudioBuffer>();
export function unlockVoice() {
  try {
    ctx ??= new AudioContext();
    void ctx.resume().catch(() => {});
  } catch {}
}
export function stopVoice() {
  active?.abort();
  active = undefined;
  source?.stop();
  source = undefined;
  window.speechSynthesis?.cancel();
}
export function voiceKey(french = false) {
  return (
    "practice:" +
    getSessionUser()?.id +
    (french ? ":french-speaker" : ":speaker")
  );
}
export async function narrate(
  text: string,
  track: "interview" | "french",
  language: "en" | "fr",
  rate = 1,
  room?: {
    premium: boolean;
    device: boolean;
    alternate: boolean;
    start: (fallback: boolean) => void;
    end: () => void;
    failed: () => void;
    level: (v: number) => void;
  },
) {
  stopVoice();
  unlockVoice();
  const owner = getSessionUser()?.id;
  if (!owner) return false;
  const controller = new AbortController();
  active = controller;
  const payload = {
    track,
    language,
    text,
    alternate:
      room?.alternate ??
      localStorage.getItem(voiceKey(track === "french")) === "1",
    premium: room?.premium || undefined,
  };
  const key = owner + JSON.stringify(payload);
  try {
    if (!ctx || room?.device) throw Error();
    let audio = clips.get(key);
    if (!audio) {
      const timer = setTimeout(() => controller.abort(), 12000);
      const r = await fetch(resolveApiBase() + "/practice-speech", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + getToken(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      }).finally(() => clearTimeout(timer));
      if (!r.ok) throw Error();
      const bytes = Uint8Array.from(atob((await r.json()).audio), (c) =>
        c.charCodeAt(0),
      );
      audio = await ctx.decodeAudioData(bytes.buffer);
      if (clips.size >= 16) clips.delete(clips.keys().next().value!);
      clips.set(key, audio);
    }
    if (active !== controller || owner !== getSessionUser()?.id) return false;
    if (ctx.state !== "running") throw Error();
    const node = ctx.createBufferSource();
    source = node;
    node.buffer = audio;
    node.playbackRate.value = rate;
    if (room) {
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      node.connect(analyser);
      analyser.connect(ctx.destination);
      const data = new Uint8Array(128);
      const draw = () => {
        if (active !== controller || node !== source) return;
        analyser.getByteTimeDomainData(data);
        room.level(
          Math.min(1, Math.max(...data.map((x) => Math.abs(x - 128))) / 42),
        );
        requestAnimationFrame(draw);
      };
      node.onended = () => {
        if (active === controller) {
          source = undefined;
          room.level(0);
          room.end();
        }
      };
      room.start(false);
      draw();
    } else node.connect(ctx.destination);
    node.start();
    return true;
  } catch {
    if (
      active !== controller ||
      owner !== getSessionUser()?.id ||
      !window.speechSynthesis
    )
      return false;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = language === "fr" ? "fr-FR" : "en-US";
    u.rate = rate;
    if (room) {
      u.onstart = () => {
        if (active === controller) room.start(true);
      };
      u.onend = () => {
        if (active === controller) room.end();
      };
      u.onerror = () => {
        if (active === controller) room.failed();
      };
    }
    window.speechSynthesis.speak(u);
    return true;
  }
}
