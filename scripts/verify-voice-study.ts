import assert from "node:assert/strict";
import { item, papers, minutes, result } from "../src/lib/french-mocks";
import { resonance } from "../src/lib/vowel";
assert.equal(
  minutes.reduce((a, b) => a + b, 0),
  97,
);
for (const p of [0, 1]) {
  assert.equal(papers[p].length, 8);
  for (let i = 0; i < 24; i++) {
    const { q, answer, options } = item(i, p);
    assert(
      q && answer && new Set(options).size === 3 && options.includes(answer),
    );
  }
}
assert(!result([25, 25, 4, 25]));
assert(result([20, 20, 5, 5]));
assert(!result([10, 10, 10, 10]));
assert.equal(resonance(new Float32Array(32000)), null);
for (const target of [900, 1900]) {
  let seed = 42;
  const wave = new Float32Array(32000);
  for (let i = 0; i < wave.length; i++) {
    seed = (seed * 16807) % 2147483647;
    wave[i] = seed / 2147483647 - 0.5;
  }
  for (const f of [300, target, 2900, 3800, 4900, 6000, 7100]) {
    for (let i = 2; i < wave.length; i++)
      wave[i] +=
        1.96 * Math.cos((2 * Math.PI * f) / 16000) * wave[i - 1] -
        0.9604 * wave[i - 2];
  }
  const scale = Math.max(...wave.map(Math.abs));
  const measurement = resonance(wave.map((x) => (x * 0.7) / scale));
  console.log("Synthesized resonance", target, "estimated", measurement);
  assert(measurement && Math.abs(measurement - target) < 150);
}
