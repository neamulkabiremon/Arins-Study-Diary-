// Estimate a sustained vowel's second resonance via autocorrelation LPC.
// 16 kHz mono, 30 ms Hamming frames, 20-pole all-pole envelope.
export function resonance(samples: Float32Array) {
  const frames: number[] = [];
  let clipped = 0;
  for (const x of samples) if (Math.abs(x) > 0.995) clipped++;
  if (clipped > samples.length * 0.01) return null;
  for (let start = 1; start + 480 < samples.length; start += 320) {
    const x = new Float64Array(480);
    let power = 0;
    for (let j = 0; j < 480; j++) {
      const i = start + j;
      power += samples[i] ** 2;
      x[j] =
        (samples[i] - 0.97 * samples[i - 1]) *
        (0.54 - 0.46 * Math.cos((2 * Math.PI * j) / 479));
    }
    if (power / 480 < 0.00008) continue;
    const r = Array.from({ length: 21 }, (_, k) => {
      let n = 0;
      for (let j = k; j < 480; j++) n += x[j] * x[j - k];
      return n;
    });
    let err = r[0] * 1.0001;
    const a = [1];
    for (let k = 1; k <= 20; k++) {
      let s = r[k];
      for (let j = 1; j < k; j++) s += a[j] * r[k - j];
      const v = -s / err,
        prev = a.slice();
      a.push(v);
      for (let j = 1; j < k; j++) a[j] += v * prev[k - j];
      err *= 1 - v * v;
    }
    const env: number[] = [];
    for (let f = 100; f <= 3500; f += 25) {
      let re = 0,
        im = 0;
      for (let i = 0; i < a.length; i++) {
        const angle = (2 * Math.PI * f * i) / 16000;
        re += a[i] * Math.cos(angle);
        im += a[i] * Math.sin(angle);
      }
      env.push(1 / (re * re + im * im));
    }
    const peaks = env.flatMap((x, i) =>
      x > env[i - 1] && x >= env[i + 1] ? [100 + i * 25] : [],
    );
    if (
      peaks[0] >= 175 &&
      peaks[0] <= 650 &&
      peaks[1] >= 600 &&
      peaks[1] < 3100
    )
      frames.push(peaks[1]);
  }
  if (frames.length < 10) return null;
  frames.sort((a, b) => a - b);
  const mid = frames[Math.floor(frames.length / 2)];
  return frames.filter((f) => Math.abs(f - mid) < 250).length <
    0.6 * frames.length
    ? null
    : mid;
}
