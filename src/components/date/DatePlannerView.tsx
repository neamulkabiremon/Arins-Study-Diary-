"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { CoffeeDate } from "@/components/illustrations/CoffeeDate";
import { Button } from "@/components/ui/Button";
import {
  apiGetDatePlan,
  apiListDatePlanHistory,
  apiSaveDatePlan,
  hasApiBaseUrl,
  type DatePlanDto,
} from "@/lib/api";
import {
  answersReady,
  DATE_PLAN_KEY,
  DATE_PLAN_LABEL,
  EMPTY_ANSWERS,
  ENERGY_OPTIONS,
  FOOD_OPTIONS,
  HANGOUT_OPTIONS,
  HOME_ACTIVITIES,
  normalizeAnswers,
  OUTSIDE_ACTIVITIES,
  OUTSIDE_PLACES,
  summarizeAnswers,
  TIME_OPTIONS,
  toggleId,
  VENUE_OPTIONS,
  type DatePlanAnswers,
  type DateVenue,
} from "@/lib/date-plan";
import { isDemoMode } from "@/lib/mode";
import { getSessionUser } from "@/lib/session";

type Step =
  | "welcome"
  | "venue"
  | "when_vibe"
  | "details"
  | "hangout"
  | "notes"
  | "review";

const LOCAL_KEY = `date-plans:${DATE_PLAN_KEY}`;

function Chip({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        "rounded-2xl px-3.5 py-2.5 text-left text-sm font-semibold transition",
        selected
          ? "bg-lavender text-white shadow-soft"
          : "bg-white/90 text-ink ring-1 ring-lavender-mid/40 hover:bg-lavender-soft/60",
      ].join(" ")}
    >
      {children}
    </button>
  );
}

function ChoiceCard({
  selected,
  title,
  blurb,
  onClick,
}: {
  selected: boolean;
  title: string;
  blurb: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        "w-full rounded-[1.25rem] px-4 py-4 text-left transition",
        selected
          ? "bg-lavender text-white shadow-soft ring-2 ring-lavender-deep/30"
          : "bg-white/90 text-ink ring-1 ring-lavender-soft hover:bg-lavender-soft/50",
      ].join(" ")}
    >
      <p className="font-display text-lg leading-tight">{title}</p>
      <p
        className={[
          "mt-1 text-sm leading-relaxed",
          selected ? "text-white/80" : "text-ink-muted",
        ].join(" ")}
      >
        {blurb}
      </p>
    </button>
  );
}

function PlanCard({ plan, highlight }: { plan: DatePlanDto; highlight?: boolean }) {
  const lines = summarizeAnswers(normalizeAnswers(plan.answers));
  const name = plan.authorName.split(/\s+/)[0] || plan.authorRole;
  return (
    <article
      className={[
        "rounded-[1.25rem] p-4 ring-1",
        highlight
          ? "bg-lavender-soft/70 ring-lavender-mid/50"
          : "bg-white/90 ring-lavender-soft",
      ].join(" ")}
    >
      <p className="text-[10px] font-semibold uppercase tracking-wide text-lavender-deep">
        {name}&apos;s answers
      </p>
      <p className="mt-0.5 text-xs text-ink-muted">
        Saved{" "}
        {new Date(plan.updatedAt).toLocaleString("en-GB", {
          timeZone: "Asia/Dhaka",
          day: "numeric",
          month: "short",
          hour: "numeric",
          minute: "2-digit",
        })}
      </p>
      <ul className="mt-3 space-y-2">
        {lines.map((line) => (
          <li
            key={`${plan.id}-${line}`}
            className="rounded-xl bg-white/80 px-3 py-2 text-sm text-ink"
          >
            {line}
          </li>
        ))}
      </ul>
    </article>
  );
}

export function DatePlannerView() {
  const me = getSessionUser();
  const myRole = me?.role ?? "arin";
  const partnerName = myRole === "arin" ? "Emon" : "Arin";

  const [step, setStep] = useState<Step>("welcome");
  const [answers, setAnswers] = useState<DatePlanAnswers>(EMPTY_ANSWERS);
  const [plans, setPlans] = useState<DatePlanDto[]>([]);
  const [history, setHistory] = useState<
    { dateKey: string; updatedAt: string; authors: string[] }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);

  const mine = useMemo(
    () => plans.find((p) => p.authorRole === myRole) ?? null,
    [plans, myRole],
  );
  const theirs = useMemo(
    () => plans.find((p) => p.authorRole !== myRole) ?? null,
    [plans, myRole],
  );
  const summary = useMemo(
    () => summarizeAnswers(answers),
    [answers],
  );
  const canContinueDetails = answersReady(answers);
  const showForm = !mine || editing;

  const load = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      if (isDemoMode() || !hasApiBaseUrl()) {
        const raw =
          typeof window !== "undefined" ? localStorage.getItem(LOCAL_KEY) : null;
        const list: DatePlanDto[] = raw ? (JSON.parse(raw) as DatePlanDto[]) : [];
        setPlans(list);
        const myLocal = list.find((p) => p.authorRole === myRole);
        if (myLocal) setAnswers(normalizeAnswers(myLocal.answers));
        setHistory(
          list.length
            ? [
                {
                  dateKey: DATE_PLAN_KEY,
                  updatedAt: list
                    .map((p) => p.updatedAt)
                    .sort()
                    .at(-1)!,
                  authors: list.map(
                    (p) => p.authorName.split(/\s+/)[0] || p.authorRole,
                  ),
                },
              ]
            : [],
        );
        return;
      }
      const [{ plans: loaded }, hist] = await Promise.all([
        apiGetDatePlan(DATE_PLAN_KEY),
        apiListDatePlanHistory().catch(() => ({ history: [] })),
      ]);
      setPlans(loaded);
      setHistory(hist.history);
      const myPlan = loaded.find((p) => p.authorRole === myRole);
      if (myPlan) setAnswers(normalizeAnswers(myPlan.answers));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load plan");
    } finally {
      setLoading(false);
    }
  }, [myRole]);

  useEffect(() => {
    void load();
  }, [load]);

  const setVenue = (venue: DateVenue) => {
    setAnswers((prev) => ({ ...prev, venue }));
  };

  const save = async () => {
    if (!answers.venue || !canContinueDetails) {
      setError("Pick a venue and at least a few preferences.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (isDemoMode() || !hasApiBaseUrl()) {
        const now = new Date().toISOString();
        const next: DatePlanDto = {
          id: mine?.id ?? `local-${myRole}-${DATE_PLAN_KEY}`,
          dateKey: DATE_PLAN_KEY,
          answers,
          authorId: me?.id ?? myRole,
          authorRole: myRole,
          authorName: me?.displayName ?? (myRole === "emon" ? "Emon" : "Arin"),
          createdAt: mine?.createdAt ?? now,
          updatedAt: now,
        };
        const others = plans.filter((p) => p.authorRole !== myRole);
        const list = [...others, next];
        localStorage.setItem(LOCAL_KEY, JSON.stringify(list));
        setPlans(list);
        setEditing(false);
        setStep("review");
        return;
      }
      const { plans: savedPlans } = await apiSaveDatePlan({
        dateKey: DATE_PLAN_KEY,
        answers,
      });
      setPlans(savedPlans);
      setEditing(false);
      setStep("review");
      const hist = await apiListDatePlanHistory().catch(() => null);
      if (hist) setHistory(hist.history);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-lg px-1 py-10 text-center text-sm text-ink-muted">
        Loading date plan…
      </div>
    );
  }

  const showHomeDetails =
    answers.venue === "home" || answers.venue === "either";
  const showOutsideDetails =
    answers.venue === "outside" || answers.venue === "either";

  return (
    <div className="mx-auto max-w-lg space-y-4 pb-8">
      <section className="relative overflow-hidden rounded-[1.5rem] bg-gradient-to-br from-lavender-soft via-[#f7f0fb] to-gold-soft/50 px-4 pb-4 pt-5 sm:px-5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-lavender-deep">
          Plan our date · both of you
        </p>
        <h1 className="mt-1 font-display text-2xl leading-tight text-ink sm:text-[1.85rem]">
          {DATE_PLAN_LABEL}
        </h1>
        <p className="mt-1.5 max-w-[22rem] text-sm text-ink-muted">
          Arin and Emon each answer. We keep both versions so you can revisit
          what you both wanted later.
        </p>
        <div className="mt-3 overflow-hidden rounded-2xl">
          <CoffeeDate className="h-28 w-full sm:h-32" />
        </div>
      </section>

      {(mine || theirs) && !editing ? (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg text-ink">Saved for later</h2>
            <Button
              variant="secondary"
              className="!py-2 !text-xs"
              onClick={() => {
                setAnswers(normalizeAnswers(mine?.answers));
                setEditing(true);
                setStep("venue");
              }}
            >
              {mine ? "Edit mine" : "Add my answers"}
            </Button>
          </div>
          {mine ? <PlanCard plan={mine} highlight /> : null}
          {theirs ? <PlanCard plan={theirs} /> : (
            <p className="rounded-2xl bg-white/80 px-3 py-3 text-sm text-ink-muted ring-1 ring-lavender-soft">
              Waiting for {partnerName} to fill their side…
            </p>
          )}
          <Link
            href="/together"
            className="inline-flex text-sm font-semibold text-lavender-deep underline-offset-2 hover:underline"
          >
            Back to Together
          </Link>
        </section>
      ) : null}

      {history.length > 0 && !editing ? (
        <section className="rounded-[1.25rem] bg-white/80 p-4 ring-1 ring-lavender-soft">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-lavender-deep">
            Date plan history
          </p>
          <ul className="mt-2 space-y-2">
            {history.map((h) => (
              <li
                key={h.dateKey}
                className="flex items-center justify-between gap-2 text-sm text-ink"
              >
                <span>
                  {h.dateKey === DATE_PLAN_KEY ? DATE_PLAN_LABEL : h.dateKey}
                  <span className="text-ink-muted">
                    {" "}
                    · {h.authors.join(" & ")}
                  </span>
                </span>
                <span className="text-xs text-ink-muted">saved</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {showForm ? (
        <>
          {step === "welcome" ? (
            <section className="space-y-4 rounded-[1.35rem] bg-white/90 p-4 ring-1 ring-lavender-soft">
              <h2 className="font-display text-xl text-ink">
                What do <em>you</em> want to do?
              </h2>
              <p className="text-sm leading-relaxed text-ink-muted">
                Answer as yourself. {partnerName} answers separately. Then you
                can both look back anytime.
              </p>
              <Button fullWidth onClick={() => setStep("venue")}>
                Start my answers
              </Button>
            </section>
          ) : null}

          {step === "venue" ? (
            <section className="space-y-3 rounded-[1.35rem] bg-white/90 p-4 ring-1 ring-lavender-soft">
              <h2 className="font-display text-xl text-ink">1. Where?</h2>
              <div className="space-y-2.5">
                {VENUE_OPTIONS.map((opt) => (
                  <ChoiceCard
                    key={opt.id}
                    selected={answers.venue === opt.id}
                    title={opt.title}
                    blurb={opt.blurb}
                    onClick={() => setVenue(opt.id)}
                  />
                ))}
              </div>
              <div className="flex gap-2 pt-1">
                <Button variant="ghost" onClick={() => setStep("welcome")}>
                  Back
                </Button>
                <Button
                  fullWidth
                  disabled={!answers.venue}
                  onClick={() => setStep("when_vibe")}
                >
                  Next
                </Button>
              </div>
            </section>
          ) : null}

          {step === "when_vibe" ? (
            <section className="space-y-4 rounded-[1.35rem] bg-white/90 p-4 ring-1 ring-lavender-soft">
              <h2 className="font-display text-xl text-ink">2. When & vibe</h2>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-lavender-deep">
                  Time of day
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {TIME_OPTIONS.map((t) => (
                    <Chip
                      key={t.id}
                      selected={answers.timeOfDay.includes(t.id)}
                      onClick={() =>
                        setAnswers((prev) => ({
                          ...prev,
                          timeOfDay: toggleId(prev.timeOfDay, t.id),
                        }))
                      }
                    >
                      {t.label}
                    </Chip>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-lavender-deep">
                  Energy
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {ENERGY_OPTIONS.map((e) => (
                    <Chip
                      key={e.id}
                      selected={answers.energy.includes(e.id)}
                      onClick={() =>
                        setAnswers((prev) => ({
                          ...prev,
                          energy: toggleId(prev.energy, e.id),
                        }))
                      }
                    >
                      {e.label}
                    </Chip>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-lavender-deep">
                  Food mood
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {FOOD_OPTIONS.map((f) => (
                    <Chip
                      key={f.id}
                      selected={answers.food.includes(f.id)}
                      onClick={() =>
                        setAnswers((prev) => ({
                          ...prev,
                          food: toggleId(prev.food, f.id),
                        }))
                      }
                    >
                      {f.label}
                    </Chip>
                  ))}
                </div>
              </div>
              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => setStep("venue")}>
                  Back
                </Button>
                <Button fullWidth onClick={() => setStep("details")}>
                  Next
                </Button>
              </div>
            </section>
          ) : null}

          {step === "details" ? (
            <section className="space-y-4 rounded-[1.35rem] bg-white/90 p-4 ring-1 ring-lavender-soft">
              <h2 className="font-display text-xl text-ink">3. Activities</h2>

              {showHomeDetails ? (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-lavender-deep">
                    At Emon’s home
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {HOME_ACTIVITIES.map((a) => (
                      <Chip
                        key={a.id}
                        selected={answers.homeActivities.includes(a.id)}
                        onClick={() =>
                          setAnswers((prev) => ({
                            ...prev,
                            homeActivities: toggleId(prev.homeActivities, a.id),
                          }))
                        }
                      >
                        {a.label}
                      </Chip>
                    ))}
                  </div>
                  {answers.homeActivities.includes("other") ? (
                    <input
                      className="mt-2 w-full rounded-2xl border border-lavender-mid/40 bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-lavender/40"
                      placeholder="Anything else at home?"
                      value={answers.homeActivityOther}
                      onChange={(e) =>
                        setAnswers((prev) => ({
                          ...prev,
                          homeActivityOther: e.target.value,
                        }))
                      }
                    />
                  ) : null}
                </div>
              ) : null}

              {showOutsideDetails ? (
                <div className="space-y-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-lavender-deep">
                      Where in Dhaka?
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {OUTSIDE_PLACES.map((p) => (
                        <Chip
                          key={p.id}
                          selected={answers.outsidePlaces.includes(p.id)}
                          onClick={() =>
                            setAnswers((prev) => ({
                              ...prev,
                              outsidePlaces: toggleId(prev.outsidePlaces, p.id),
                            }))
                          }
                        >
                          {p.label}
                        </Chip>
                      ))}
                    </div>
                    {answers.outsidePlaces.includes("other") ? (
                      <input
                        className="mt-2 w-full rounded-2xl border border-lavender-mid/40 bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-lavender/40"
                        placeholder="Which place?"
                        value={answers.outsidePlaceOther}
                        onChange={(e) =>
                          setAnswers((prev) => ({
                            ...prev,
                            outsidePlaceOther: e.target.value,
                          }))
                        }
                      />
                    ) : null}
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-lavender-deep">
                      Outside activities
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {OUTSIDE_ACTIVITIES.map((a) => (
                        <Chip
                          key={a.id}
                          selected={answers.outsideActivities.includes(a.id)}
                          onClick={() =>
                            setAnswers((prev) => ({
                              ...prev,
                              outsideActivities: toggleId(
                                prev.outsideActivities,
                                a.id,
                              ),
                            }))
                          }
                        >
                          {a.label}
                        </Chip>
                      ))}
                    </div>
                    {answers.outsideActivities.includes("other") ? (
                      <input
                        className="mt-2 w-full rounded-2xl border border-lavender-mid/40 bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-lavender/40"
                        placeholder="What else outside?"
                        value={answers.outsideActivityOther}
                        onChange={(e) =>
                          setAnswers((prev) => ({
                            ...prev,
                            outsideActivityOther: e.target.value,
                          }))
                        }
                      />
                    ) : null}
                  </div>
                </div>
              ) : null}

              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => setStep("when_vibe")}>
                  Back
                </Button>
                <Button
                  fullWidth
                  disabled={!canContinueDetails}
                  onClick={() => setStep("hangout")}
                >
                  Next
                </Button>
              </div>
            </section>
          ) : null}

          {step === "hangout" ? (
            <section className="space-y-4 rounded-[1.35rem] bg-white/90 p-4 ring-1 ring-lavender-soft">
              <h2 className="font-display text-xl text-ink">
                4. How do you want to be together?
              </h2>
              <div className="flex flex-wrap gap-2">
                {HANGOUT_OPTIONS.map((h) => (
                  <Chip
                    key={h.id}
                    selected={answers.hangouts.includes(h.id)}
                    onClick={() =>
                      setAnswers((prev) => ({
                        ...prev,
                        hangouts: toggleId(prev.hangouts, h.id),
                      }))
                    }
                  >
                    {h.label}
                  </Chip>
                ))}
              </div>
              <Chip
                selected={answers.openToSurprise}
                onClick={() =>
                  setAnswers((prev) => ({
                    ...prev,
                    openToSurprise: !prev.openToSurprise,
                  }))
                }
              >
                Open to a sweet surprise
              </Chip>
              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => setStep("details")}>
                  Back
                </Button>
                <Button fullWidth onClick={() => setStep("notes")}>
                  Next
                </Button>
              </div>
            </section>
          ) : null}

          {step === "notes" ? (
            <section className="space-y-4 rounded-[1.35rem] bg-white/90 p-4 ring-1 ring-lavender-soft">
              <h2 className="font-display text-xl text-ink">5. Extra wishes</h2>
              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wide text-lavender-deep">
                  Anything else for the day?
                </span>
                <textarea
                  className="mt-2 min-h-[5rem] w-full rounded-2xl border border-lavender-mid/40 bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-lavender/40"
                  placeholder="Ideas, must-haves, soft boundaries…"
                  value={answers.notes}
                  onChange={(e) =>
                    setAnswers((prev) => ({ ...prev, notes: e.target.value }))
                  }
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wide text-lavender-deep">
                  A little note for {partnerName}
                </span>
                <textarea
                  className="mt-2 min-h-[5rem] w-full rounded-2xl border border-lavender-mid/40 bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-lavender/40"
                  placeholder={`Something sweet only ${partnerName} should see…`}
                  value={answers.forPartner}
                  onChange={(e) =>
                    setAnswers((prev) => ({
                      ...prev,
                      forPartner: e.target.value,
                    }))
                  }
                />
              </label>
              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => setStep("hangout")}>
                  Back
                </Button>
                <Button fullWidth onClick={() => setStep("review")}>
                  Review
                </Button>
              </div>
            </section>
          ) : null}

          {step === "review" ? (
            <section className="space-y-3 rounded-[1.35rem] bg-white/90 p-4 ring-1 ring-lavender-soft">
              <h2 className="font-display text-xl text-ink">Your answers</h2>
              <ul className="space-y-2">
                {summary.length ? (
                  summary.map((line) => (
                    <li
                      key={line}
                      className="rounded-xl bg-lavender-soft/50 px-3 py-2 text-sm text-ink"
                    >
                      {line}
                    </li>
                  ))
                ) : (
                  <li className="text-sm text-ink-muted">Nothing picked yet.</li>
                )}
              </ul>
              {error ? (
                <p className="text-sm text-red-600" role="alert">
                  {error}
                </p>
              ) : null}
              <div className="flex gap-2 pt-1">
                <Button variant="ghost" onClick={() => setStep("notes")}>
                  Back
                </Button>
                <Button fullWidth disabled={saving} onClick={() => void save()}>
                  {saving ? "Saving…" : "Save my date plan"}
                </Button>
              </div>
            </section>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
