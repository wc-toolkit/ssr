const now = () => performance.now();
const percentile = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p))];

export async function measure(label, iterations, renderOnce) {
  const coldStart = now();
  const first = await renderOnce();
  const cold = now() - coldStart;
  for (let i = 0; i < 5; i++) await renderOnce();
  const times = [];
  const runStart = now();
  for (let i = 0; i < iterations; i++) {
    const t = now();
    await renderOnce();
    times.push(now() - t);
  }
  const total = now() - runStart;
  times.sort((a, b) => a - b);
  return {
    label,
    bytes: first.length,
    cold,
    median: percentile(times, 0.5),
    p95: percentile(times, 0.95),
    perSecond: iterations / (total / 1000),
  };
}
