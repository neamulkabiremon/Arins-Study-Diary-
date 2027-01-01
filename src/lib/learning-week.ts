import { read, store, after } from "./practice";
type Event = {
  day: string;
  kind: "French" | "Interview" | "Recall" | "DELF" | "Voice";
  topic: string;
  percent?: number;
};
const key = (owner: string) => "practice:" + owner + ":weekly";
export const events = (owner: string) =>
  read<Event[]>(key(owner), []).filter((e) => e.day >= after(-13));
export function note(
  owner: string,
  kind: Event["kind"],
  topic: string,
  percent?: number,
) {
  store(
    key(owner),
    [{ day: after(0), kind, topic, percent }, ...events(owner)].slice(0, 2000),
  );
}
