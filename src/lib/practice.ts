import { dhakaDateString } from "./dates";
export type Round = {
  date: string;
  title: string;
  seconds: number;
  note: string;
  finished: boolean;
};
export type Card = {
  id: string;
  subject: string;
  q: string;
  a: string;
  source: string;
  due: string;
  wins: number;
  attempts: number;
  mistake: boolean;
  last?: string;
};
export function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") ?? fallback;
  } catch {
    return fallback;
  }
}
export function store(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new Event("practice-update"));
    return true;
  } catch {
    return false;
  }
}
export function after(days: number) {
  return new Date(Date.parse(dhakaDateString()) + days * 86400000)
    .toISOString()
    .slice(0, 10);
}
export function rate(c: Card, pass: boolean): Card {
  const wins = pass ? c.wins + 1 : 0;
  return {
    ...c,
    wins,
    attempts: c.attempts + 1,
    last: after(0),
    mistake: pass ? wins < 2 && c.mistake : true,
    due: after(pass ? [1, 3, 7, 14, 30][Math.min(wins, 4)] : 1),
  };
}
export function getPractice(owner: string) {
  const key = "practice:" + owner + ":";
  return {
    key,
    cards: read<Card[]>(key + "cards", []),
    history: read<Round[]>(key + "history", []),
  };
}
