"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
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
  buildQuizSteps,
  DATE_PLAN_KEY,
  DATE_PLAN_LABEL,
  EMPTY_ANSWERS,
  ENERGY_OPTIONS,
  FOOD_OPTIONS,
  HANGOUT_OPTIONS,
  HOME_ACTIVITIES,
  INTIMACY_OPTIONS,
  normalizeAnswers,
  OUTSIDE_ACTIVITIES,
  OUTSIDE_PLACES,
  stepCanContinue,
  summarizeAnswers,
  TIME_OPTIONS,
  toggleId,
  VENUE_OPTIONS,
  type DatePlanAnswers,
  type DateVenue,
  type QuizStepId,
} from "@/lib/date-plan";
import { isDemoMode } from "@/lib/mode";
import { getSessionUser } from "@/lib/session";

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

function PlanCard({
  plan,
  highlight,
}: {
  plan: DatePlanDto;
  highlight?: boolean;
}) {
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

function QuestionShell({
  index,
  total,
  title,
  hint,
  children,
  canNext,
  onBack,
  onNext,
  nextLabel = "Next",
}: {
  index: number;
  total: number;
  title: string;
  hint?: string;
  children: ReactNode;
  canNext: boolean;
  onBack?: () => void;
  onNext: () => void;
  nextLabel?: string;
}) {
  const pct = Math.round(((index + 1) / total) * 100);
  return (
    <section className="space-y-4 rounded-[1.35rem] bg-white/90 p-4 ring-1 ring-lavender-soft animate-[page-enter_0.35s_ease]">
      <div>
        <div className="mb-2 flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.14em] text-lavender-deep">
          <span>
            Question {index + 1} of {total}
          </span>
          <span>{pct}%</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-lavender-soft">
          <div
            className="h-full rounded-full bg-lavender transition-[width] duration-500"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
      <h2 className="font-display text-xl leading-snug text-ink sm:text-2xl">
        {title}
      </h2>
      {hint ? (
        <p className="text-sm leading-relaxed text-ink-muted">{hint}</p>
      ) : null}
      <div className="space-y-3">{children}</div>
      <div className="flex gap-2 pt-1">
        {onBack ? (
          <Button variant="ghost" onClick={onBack}>
            Back
          </Button>
        ) : null}
        <Button fullWidth disabled={!canNext} onClick={onNext}>
          {nextLabel}
        </Button>
      </div>
    </section>
  );
}

export function DatePlannerView() {
  const me = getSessionUser();
  const myRole = me?.role ?? "arin";
  const partnerName = myRole === "arin" ? "Emon" : "Arin";

  const [answers, setAnswers] = useState<DatePlanAnswers>(EMPTY_ANSWERS);
  const [plans, setPlans] = useState<DatePlanDto[]>([]);
  const [history, setHistory] = useState<
    { dateKey: string; updatedAt: string; authors: string[] }[]
  >([]);
  const [stepId, setStepId] = useState<QuizStepId>("welcome");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveHint, setSaveHint] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const plansRef = useRef(plans);
  plansRef.current = plans;

  const steps = useMemo(
    () => buildQuizSteps(answers.venue),
    [answers.venue],
  );
  const stepIndex = Math.max(0, steps.indexOf(stepId));
  const mine = useMemo(
    () => plans.find((p) => p.authorRole === myRole) ?? null,
    [plans, myRole],
  );
  const theirs = useMemo(
    () => plans.find((p) => p.authorRole !== myRole) ?? null,
    [plans, myRole],
  );
  const summary = useMemo(() => summarizeAnswers(answers), [answers]);
  const showForm = !mine || !mine.completed || editing;

  const writeLocal = useCallback(
    (
      nextAnswers: DatePlanAnswers,
      quizStep: QuizStepId,
      completed: boolean,
    ) => {
      const now = new Date().toISOString();
      const current = plansRef.current.find((p) => p.authorRole === myRole);
      const next: DatePlanDto = {
        id: current?.id ?? `local-${myRole}-${DATE_PLAN_KEY}`,
        dateKey: DATE_PLAN_KEY,
        answers: nextAnswers,
        authorId: me?.id ?? myRole,
        authorRole: myRole,
        authorName: me?.displayName ?? (myRole === "emon" ? "Emon" : "Arin"),
        quizStep,
        completed,
        createdAt: current?.createdAt ?? now,
        updatedAt: now,
      };
      const others = plansRef.current.filter((p) => p.authorRole !== myRole);
      const list = [...others, next];
      localStorage.setItem(LOCAL_KEY, JSON.stringify(list));
      setPlans(list);
      return list;
    },
    [me?.displayName, me?.id, myRole],
  );

  /** Persist every answer — local always; server when live. */
  const persist = useCallback(
    async (
      nextAnswers: DatePlanAnswers,
      quizStep: QuizStepId,
      completed: boolean,
    ) => {
      writeLocal(nextAnswers, quizStep, completed);
      if (isDemoMode() || !hasApiBaseUrl()) {
        setSaveHint(completed ? "Saved on this device" : "Draft saved");
        return;
      }
      try {
        const { plans: savedPlans } = await apiSaveDatePlan({
          dateKey: DATE_PLAN_KEY,
          answers: nextAnswers,
          quizStep,
          completed,
        });
        setPlans(savedPlans);
        // Mirror server copy locally too
        localStorage.setItem(LOCAL_KEY, JSON.stringify(savedPlans));
        setSaveHint(completed ? "Saved for both of you" : "Progress saved");
        setError(null);
      } catch (err) {
        setSaveHint("Saved on this device (server retry later)");
        setError(err instanceof Error ? err.message : "Cloud save failed");
      }
    },
    [writeLocal],
  );

  const goNext = useCallback(() => {
    const list = buildQuizSteps(answers.venue);
    const i = list.indexOf(stepId);
    const next = list[i + 1] ?? stepId;
    setStepId(next);
    void persist(answers, next, false);
  }, [answers, persist, stepId]);

  const goBack = useCallback(() => {
    const list = buildQuizSteps(answers.venue);
    const i = list.indexOf(stepId);
    const prev = list[i - 1];
    if (prev) {
      setStepId(prev);
      void persist(answers, prev, false);
    }
  }, [answers, persist, stepId]);

  const load = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      let list: DatePlanDto[] = [];
      if (isDemoMode() || !hasApiBaseUrl()) {
        const raw =
          typeof window !== "undefined" ? localStorage.getItem(LOCAL_KEY) : null;
        list = raw ? (JSON.parse(raw) as DatePlanDto[]) : [];
      } else {
        const [{ plans: loaded }, hist] = await Promise.all([
          apiGetDatePlan(DATE_PLAN_KEY),
          apiListDatePlanHistory().catch(() => ({ history: [] })),
        ]);
        list = loaded;
        setHistory(hist.history);
        // Prefer fresher local draft if cloud incomplete
        const raw = localStorage.getItem(LOCAL_KEY);
        if (raw) {
          try {
            const localList = JSON.parse(raw) as DatePlanDto[];
            const localMine = localList.find((p) => p.authorRole === myRole);
            const cloudMine = loaded.find((p) => p.authorRole === myRole);
            if (
              localMine &&
              (!cloudMine ||
                (!cloudMine.completed &&
                  new Date(localMine.updatedAt) > new Date(cloudMine.updatedAt)))
            ) {
              const merged = [
                ...loaded.filter((p) => p.authorRole !== myRole),
                localMine,
              ];
              list = merged;
            }
          } catch {
            /* ignore bad local */
          }
        }
      }
      setPlans(list);
      const myPlan = list.find((p) => p.authorRole === myRole);
      if (myPlan) {
        setAnswers(normalizeAnswers(myPlan.answers));
        if (!myPlan.completed) {
          setEditing(true);
          const resume = myPlan.quizStep as QuizStepId | null | undefined;
          if (resume && buildQuizSteps(myPlan.answers.venue).includes(resume)) {
            setStepId(resume);
          } else {
            setStepId("venue");
          }
        }
      }
      if (isDemoMode() || !hasApiBaseUrl()) {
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
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load plan");
    } finally {
      setLoading(false);
    }
  }, [myRole]);

  useEffect(() => {
    void load();
  }, [load]);

  const pickVenue = (venue: DateVenue) => {
    setAnswers((prev) => ({ ...prev, venue }));
  };

  const save = async () => {
    if (!answersReady(answers)) {
      setError("Finish the key questions first.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await persist(answers, "review", true);
      setEditing(false);
      setStepId("review");
      if (!isDemoMode() && hasApiBaseUrl()) {
        const hist = await apiListDatePlanHistory().catch(() => null);
        if (hist) setHistory(hist.history);
      }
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

  const can = stepCanContinue(stepId, answers);

  return (
    <div className="mx-auto max-w-lg space-y-4 pb-8">
      <section className="relative overflow-hidden rounded-[1.5rem] bg-gradient-to-br from-lavender-soft via-[#f7f0fb] to-gold-soft/50 px-4 pb-4 pt-5 sm:px-5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-lavender-deep">
          Plan our date · one question at a time
        </p>
        <h1 className="mt-1 font-display text-2xl leading-tight text-ink sm:text-[1.85rem]">
          {DATE_PLAN_LABEL}
        </h1>
        <p className="mt-1.5 max-w-[22rem] text-sm text-ink-muted">
          You and {partnerName} each answer. Saved forever so you can look back
          at what you both wanted.
        </p>
        <div className="mt-3 overflow-hidden rounded-2xl">
          <CoffeeDate className="h-28 w-full sm:h-32" />
        </div>
        {saveHint ? (
          <p className="mt-3 rounded-full bg-white/80 px-3 py-1.5 text-center text-xs font-semibold text-lavender-deep">
            {saveHint}
          </p>
        ) : null}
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
                setStepId(
                  (mine?.quizStep as QuizStepId | null) &&
                    buildQuizSteps(mine?.answers?.venue ?? null).includes(
                      mine!.quizStep as QuizStepId,
                    )
                    ? (mine!.quizStep as QuizStepId)
                    : "venue",
                );
                setSaveHint(null);
              }}
            >
              {mine?.completed ? "Edit mine" : mine ? "Continue" : "Add my answers"}
            </Button>
          </div>
          {mine ? <PlanCard plan={mine} highlight /> : null}
          {theirs ? (
            <PlanCard plan={theirs} />
          ) : (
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
          {stepId === "welcome" ? (
            <QuestionShell
              index={stepIndex}
              total={steps.length}
              title="Ready to plan our date?"
              hint={`Answer as yourself. ${partnerName} answers separately. One question pops up at a time.`}
              canNext
              onNext={goNext}
              nextLabel="Let's go"
            >
              <p className="rounded-2xl bg-lavender-soft/60 px-3 py-3 text-sm text-ink">
                Soft questions first — then how you want to be together,
                including intimacy if you want to share that.
              </p>
            </QuestionShell>
          ) : null}

          {stepId === "venue" ? (
            <QuestionShell
              index={stepIndex}
              total={steps.length}
              title="Where do you want to spend the date?"
              hint="Pick one. Travel & explore means going out together in Dhaka."
              canNext={can}
              onBack={goBack}
              onNext={goNext}
            >
              <div className="space-y-2.5">
                {VENUE_OPTIONS.map((opt) => (
                  <ChoiceCard
                    key={opt.id}
                    selected={answers.venue === opt.id}
                    title={opt.title}
                    blurb={opt.blurb}
                    onClick={() => pickVenue(opt.id)}
                  />
                ))}
              </div>
            </QuestionShell>
          ) : null}

          {stepId === "time" ? (
            <QuestionShell
              index={stepIndex}
              total={steps.length}
              title="When feels best?"
              hint="You can pick more than one."
              canNext={can}
              onBack={goBack}
              onNext={goNext}
            >
              <div className="flex flex-wrap gap-2">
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
            </QuestionShell>
          ) : null}

          {stepId === "energy" ? (
            <QuestionShell
              index={stepIndex}
              total={steps.length}
              title="What energy do you want?"
              canNext={can}
              onBack={goBack}
              onNext={goNext}
            >
              <div className="flex flex-wrap gap-2">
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
            </QuestionShell>
          ) : null}

          {stepId === "food" ? (
            <QuestionShell
              index={stepIndex}
              total={steps.length}
              title="Food mood?"
              canNext={can}
              onBack={goBack}
              onNext={goNext}
            >
              <div className="flex flex-wrap gap-2">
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
            </QuestionShell>
          ) : null}

          {stepId === "home" ? (
            <QuestionShell
              index={stepIndex}
              total={steps.length}
              title="At Emon’s home — what do you want to do?"
              hint="Pick everything that sounds good."
              canNext={can}
              onBack={goBack}
              onNext={goNext}
            >
              <div className="flex flex-wrap gap-2">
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
                  className="w-full rounded-2xl border border-lavender-mid/40 bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-lavender/40"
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
            </QuestionShell>
          ) : null}

          {stepId === "places" ? (
            <QuestionShell
              index={stepIndex}
              total={steps.length}
              title="Where in Dhaka do you want to explore?"
              canNext={can}
              onBack={goBack}
              onNext={goNext}
            >
              <div className="flex flex-wrap gap-2">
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
                  className="w-full rounded-2xl border border-lavender-mid/40 bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-lavender/40"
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
            </QuestionShell>
          ) : null}

          {stepId === "outside_acts" ? (
            <QuestionShell
              index={stepIndex}
              total={steps.length}
              title="What do you want to do while exploring?"
              canNext={can}
              onBack={goBack}
              onNext={goNext}
            >
              <div className="flex flex-wrap gap-2">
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
                  className="w-full rounded-2xl border border-lavender-mid/40 bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-lavender/40"
                  placeholder="What else?"
                  value={answers.outsideActivityOther}
                  onChange={(e) =>
                    setAnswers((prev) => ({
                      ...prev,
                      outsideActivityOther: e.target.value,
                    }))
                  }
                />
              ) : null}
            </QuestionShell>
          ) : null}

          {stepId === "hangout" ? (
            <QuestionShell
              index={stepIndex}
              total={steps.length}
              title="How do you want to be together?"
              hint="Talking, hugs, photos — soft closeness."
              canNext={can}
              onBack={goBack}
              onNext={goNext}
            >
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
            </QuestionShell>
          ) : null}

          {stepId === "intimacy" ? (
            <QuestionShell
              index={stepIndex}
              total={steps.length}
              title="About intimacy & sex — what do you want?"
              hint="Honest preference only. A real yes can change anytime in person. This is not a legal consent form."
              canNext={can}
              onBack={goBack}
              onNext={goNext}
            >
              <div className="space-y-2.5">
                {INTIMACY_OPTIONS.map((opt) => (
                  <ChoiceCard
                    key={opt.id}
                    selected={answers.intimacy.includes(opt.id)}
                    title={opt.title}
                    blurb={opt.blurb}
                    onClick={() =>
                      setAnswers((prev) => ({
                        ...prev,
                        intimacy: toggleId(prev.intimacy, opt.id),
                      }))
                    }
                  />
                ))}
              </div>
            </QuestionShell>
          ) : null}

          {stepId === "surprise" ? (
            <QuestionShell
              index={stepIndex}
              total={steps.length}
              title="Open to a sweet surprise?"
              canNext={can}
              onBack={goBack}
              onNext={goNext}
            >
              <div className="space-y-2.5">
                <ChoiceCard
                  selected={answers.openToSurprise === true}
                  title="Yes — surprise me"
                  blurb="A little planned magic is welcome."
                  onClick={() =>
                    setAnswers((prev) => ({ ...prev, openToSurprise: true }))
                  }
                />
                <ChoiceCard
                  selected={answers.openToSurprise === false}
                  title="Prefer a clear plan"
                  blurb="Tell me the plan so I can relax into it."
                  onClick={() =>
                    setAnswers((prev) => ({ ...prev, openToSurprise: false }))
                  }
                />
              </div>
            </QuestionShell>
          ) : null}

          {stepId === "notes" ? (
            <QuestionShell
              index={stepIndex}
              total={steps.length}
              title="Anything else for the day?"
              hint="Optional — ideas, must-haves, soft boundaries."
              canNext
              onBack={goBack}
              onNext={goNext}
            >
              <textarea
                className="min-h-[6rem] w-full rounded-2xl border border-lavender-mid/40 bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-lavender/40"
                placeholder="Type here…"
                value={answers.notes}
                onChange={(e) =>
                  setAnswers((prev) => ({ ...prev, notes: e.target.value }))
                }
              />
            </QuestionShell>
          ) : null}

          {stepId === "for_partner" ? (
            <QuestionShell
              index={stepIndex}
              total={steps.length}
              title={`A little note for ${partnerName}?`}
              hint="Optional — something sweet they’ll see with your plan."
              canNext
              onBack={goBack}
              onNext={goNext}
              nextLabel="Review"
            >
              <textarea
                className="min-h-[6rem] w-full rounded-2xl border border-lavender-mid/40 bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-lavender/40"
                placeholder={`For ${partnerName}…`}
                value={answers.forPartner}
                onChange={(e) =>
                  setAnswers((prev) => ({
                    ...prev,
                    forPartner: e.target.value,
                  }))
                }
              />
            </QuestionShell>
          ) : null}

          {stepId === "review" ? (
            <QuestionShell
              index={stepIndex}
              total={steps.length}
              title="Your answers"
              hint="Saved so both of you can revisit later."
              canNext={!saving && answersReady(answers)}
              onBack={goBack}
              onNext={() => void save()}
              nextLabel={saving ? "Saving…" : "Save my date plan"}
            >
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
            </QuestionShell>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
