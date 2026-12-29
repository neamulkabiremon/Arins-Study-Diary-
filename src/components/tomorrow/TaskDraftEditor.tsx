"use client";
import {useStudyLanguage} from "@/lib/study-language";
import { useId, useState } from "react";
import { Button } from "@/components/ui/Button";
import { getSessionUser } from "@/lib/session";
import {
  ARIN_TAGS,
  EMON_TAGS,
  type ExtractedTaskDraft as Row,
} from "@/lib/types";
import { blockTitle, splitBlock, mergeRows } from "@/lib/schedule";

function TimeEditor({
  task,
  update,
}: {
  task: Row;
  update: (title: string) => void;
}) {
  const block = splitBlock(task.title);
  const [start, setStart] = useState(block.start);
  const [end, setEnd] = useState(block.end);
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <label>
          Starts
          <input
            className="field"
            type="time"
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
        <label>
          Ends
          <input
            className="field"
            type="time"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </label>
      </div>
      {end && start && end < start && <p>Ends the following day.</p>}
      <button
        type="button"
        className="tool"
        disabled={!start || !end || start === end}
        onClick={() => update(blockTitle(block.name, start, end))}
      >
        Apply times
      </button>
      {block.start && (
        <button
          type="button"
          className="tool"
          onClick={() => {
            setStart("");
            setEnd("");
            update(block.name);
          }}
        >
          Clear times
        </button>
      )}
    </div>
  );
}

export function TaskDraftEditor({
  tasks,
  onChange,
}: {
  tasks: Row[];
  onChange: (rows: Row[]) => void;
}) {
  const {t:tr}=useStudyLanguage();
  const group = useId();
  const work = getSessionUser()?.role === "emon";
  const [selecting, setSelecting] = useState(false);
  const [selection, setSelection] = useState<string[]>([]);
  const [drag, setDrag] = useState(-1);
  const [undo, setUndo] = useState<{ row: Row; index: number } | null>(null);
  function move(from: number, to: number) {
    if (from < 0 || to < 0 || to >= tasks.length || from === to) return;
    const next = [...tasks];
    next.splice(to, 0, ...next.splice(from, 1));
    onChange(next);
  }
  function add() {
    const clientId = crypto.randomUUID();
    onChange([
      ...tasks,
      {
        clientId,
        title: "",
        tags: work ? ["Work"] : ["HSC"],
        isFrog: tasks.length === 0,
        uncertain: false,
      },
    ]);
    requestAnimationFrame(() =>
      document.getElementById(group + clientId)?.focus(),
    );
  }
  return (
    <section className="rounded-3xl border border-lavender-soft bg-card p-3 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <h2 className="font-display text-lg">{tr("Editable checklist")}</h2>
        <Button variant="ghost" disabled={tasks.length >= 30} onClick={add}>
          + {tr("Add task")}
        </Button>
      </div>
      <p className="mb-3 text-sm text-ink-muted">
        Pick one Frog, your most important task.
      </p>
      {!tasks.length && (
        <p className="rounded-xl bg-ivory p-4">
          Add a task or start with a photo, notes or a routine.
        </p>
      )}
      {tasks.length > 1 && (
        <div className="flex flex-wrap items-center gap-1">
          <button
            className="tool"
            aria-pressed={selecting}
            onClick={() => {
              setSelection([]);
              setSelecting(!selecting);
            }}
          >
            {selecting ? "Cancel selection" : "Select multiple"}
          </button>
          {selecting && (
            <>
              <button
                className="tool"
                onClick={() => setSelection(tasks.map((t) => t.clientId))}
              >
                Select all
              </button>
              <button
                className="tool"
                disabled={!selection.length}
                onClick={() => {
                  onChange(
                    tasks.map((t) =>
                      selection.includes(t.clientId)
                        ? { ...t, remind: false }
                        : t,
                    ),
                  );
                  setSelecting(false);
                  setSelection([]);
                }}
              >
                Mute reminders
              </button>
              <button
                className="tool"
                disabled={!selection.length}
                onClick={() => {
                  if (
                    confirm(
                      "Remove " + selection.length + " tasks from this draft?",
                    )
                  ) {
                    onChange(
                      mergeRows(
                        tasks.filter((t) => !selection.includes(t.clientId)),
                        [],
                      ),
                    );
                    setUndo(null);
                    setSelection([]);
                    setSelecting(false);
                  }
                }}
              >
                Remove selected
              </button>
            </>
          )}
        </div>
      )}
      <ol className="divide-y divide-lavender-soft">
        {tasks.map((t, i) => {
          const patch = (p: Partial<Row>) =>
            onChange(tasks.map((r) => (r === t ? { ...r, ...p } : r)));
          return (
            <li
              key={t.clientId}
              className="py-3"
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                move(drag, i);
                setDrag(-1);
              }}
            >
              {selecting && (
                <label className="flex min-h-11 items-center gap-2">
                  <input
                    type="checkbox"
                    checked={selection.includes(t.clientId)}
                    onChange={(e) =>
                      setSelection(
                        e.target.checked
                          ? [...selection, t.clientId]
                          : selection.filter((id) => id !== t.clientId),
                      )
                    }
                  />
                  Select task {i + 1}
                </label>
              )}
              <div className="flex items-start gap-2">
                <label className="flex min-h-11 w-11 flex-col items-center justify-center rounded-lg bg-lavender-soft text-xs font-semibold text-lavender-deep">
                  <input
                    name={group}
                    type="radio"
                    checked={t.isFrog}
                    aria-label={"Set as Frog: " + t.title}
                    onChange={() =>
                      onChange(tasks.map((r) => ({ ...r, isFrog: r === t })))
                    }
                    className="accent-lavender"
                  />
                  Frog
                </label>
                <textarea
                  id={group + t.clientId}
                  className="field min-w-0 flex-1 resize-y [field-sizing:content]"
                  rows={1} ref={el=>{if(el&&el.offsetWidth){el.style.height="auto";el.style.height=(el.scrollHeight+3)+"px"}}}
                  aria-label={"Task " + (i + 1)}
                  maxLength={200}
                  placeholder="What needs doing?"
                  value={t.title}
                  onChange={(e) =>
                    patch({ title: e.target.value, uncertain: false })
                  }
                />
                <button
                  type="button"
                  className="h-11 w-11 text-danger"
                  aria-label={"Remove task " + (i + 1)}
                  onClick={() => {
                    setUndo({ row: t, index: i });
                    onChange(
                      mergeRows(
                        tasks.filter((r) => r !== t),
                        [],
                      ),
                    );
                  }}
                >
                  ✕
                </button>
              </div>
              {t.uncertain && (
                <button
                  type="button"
                  className="tool bg-gold-soft"
                  onClick={() => patch({ uncertain: false })}
                >
                  Check handwriting · Mark reviewed
                </button>
              )}
              <details className="text-sm">
                <summary
                  className="cursor-pointer py-2 font-semibold text-lavender-deep"
                  draggable
                  onDragStart={() => setDrag(i)}
                  onDragEnd={() => setDrag(-1)}
                >
                  Time, tags &amp; steps · {t.tags.join(", ") || "No tags"}
                </summary>
                <TimeEditor task={t} update={(title) => patch({ title })} />
                <label className="my-3 block">
                  <input
                    type="checkbox"
                    checked={t.remind !== false}
                    onChange={(e) => patch({ remind: e.target.checked })}
                  />{" "}
                  Remind me 15 minutes before this task
                </label>
                <label>
                  First five minutes
                  <input
                    className="field"
                    maxLength={200}
                    value={t.firstFiveMinutes ?? ""}
                    onChange={(e) =>
                      patch({ firstFiveMinutes: e.target.value || null })
                    }
                  />
                </label>
                <div className="flex flex-wrap">
                  {(work ? EMON_TAGS : ARIN_TAGS).map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      className="tool"
                      aria-pressed={t.tags.includes(tag)}
                      onClick={() =>
                        patch({
                          tags: t.tags.includes(tag)
                            ? t.tags.filter((x) => x !== tag)
                            : [...t.tags, tag],
                        })
                      }
                    >
                      {tag}
                    </button>
                  ))}
                </div>
                <button
                  className="tool"
                  disabled={!i}
                  onClick={() => move(i, i - 1)}
                >
                  ↑ Move up
                </button>
                <button
                  className="tool"
                  disabled={i === tasks.length - 1}
                  onClick={() => move(i, i + 1)}
                >
                  ↓ Move down
                </button>
              </details>
            </li>
          );
        })}
      </ol>
      {undo && (
        <button
          disabled={tasks.length >= 30}
          className="tool"
          onClick={() => {
            const next = tasks.map((r) =>
              undo.row.isFrog ? { ...r, isFrog: false } : r,
            );
            next.splice(undo.index, 0, undo.row);
            onChange(mergeRows(next, []));
            setUndo(null);
          }}
        >
          Undo removal
        </button>
      )}
      {tasks.length > 3 && (
        <Button
          variant="secondary"
          fullWidth
          disabled={tasks.length >= 30}
          onClick={add}
        >
          + Add another task
        </Button>
      )}
    </section>
  );
}
