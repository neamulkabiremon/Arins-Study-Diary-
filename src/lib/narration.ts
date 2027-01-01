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
export function voiceKey() {
  return "practice:" + getSessionUser()?.id + ":speaker";
}
export async function narrate(
  text: string,
  track: "interview" | "french",
  language: "en" | "fr",
  rate = 1,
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
    alternate: localStorage.getItem(voiceKey()) === "1",
  };
  const key = owner + JSON.stringify(payload);
  try {
    if (!ctx) throw Error();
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
    node.connect(ctx.destination);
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
    window.speechSynthesis.speak(u);
    return true;
  }
}
