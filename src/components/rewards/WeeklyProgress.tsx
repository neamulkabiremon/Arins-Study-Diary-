export function WeeklyProgress({
  starCount,
  starDays,
  weekDays,
}: {
  starCount: number;
  starDays: string[];
  weekDays: string[];
}) {
  return (
    <section className="rounded-2xl bg-card border border-lavender-soft p-4">
      <div className="flex justify-between items-center">
        <h2 className="font-display text-lg">Study Stars</h2>
        <span className="text-sm font-semibold">{starCount} this week</span>
      </div>
      <ul className="grid grid-cols-7 gap-1 mt-3 text-center">
        {weekDays.map((d, i) => (
          <li
            key={d}
            aria-label={
              d + (starDays.includes(d) ? " star earned" : " no star")
            }
          >
            <span className="text-xs text-ink-muted">
              {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"][i]}
            </span>
            <span
              className={
                "block text-xl rounded-xl py-1 " +
                (starDays.includes(d)
                  ? "bg-gold-soft text-ink"
                  : "bg-ivory text-ink-muted")
              }
            >
              {starDays.includes(d) ? "★" : "☆"}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-ink-muted">
        Finish every task in your daily plan to earn a star.
      </p>
    </section>
  );
}
