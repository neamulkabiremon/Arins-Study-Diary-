"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FrogMarkdown,
  stripPartialFrogActions,
} from "@/components/frog/FrogMarkdown";
import { PipMascotGif } from "@/components/illustrations/PipMascot";
import { Button } from "@/components/ui/Button";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import {
  apiCreateFrogConversation,
  apiDeleteFrogConversation,
  apiFrogChat,
  apiGetFrogConversation,
  apiListFrogConversations,
  apiRenameFrogConversation,
  hasApiBaseUrl,
  type FrogAppliedAction,
  type FrogChatAttachment,
  type FrogChatMode,
  type FrogConversationDto,
  type FrogMessageDto,
} from "@/lib/api";
import { useDiary } from "@/lib/diary-store";
import { isLoggedIn } from "@/lib/session";

type ShellMode = "page" | "overlay";
type LocalMessage = FrogMessageDto & { pending?: boolean };
type PendingFile = {
  id: string;
  name: string;
  kind: "image" | "text";
  mimeType?: string;
  previewUrl?: string;
  data: string;
};

const MODES: { id: FrogChatMode; label: string }[] = [
  { id: "general", label: "General" },
  { id: "study", label: "Study" },
  { id: "french", label: "French" },
  { id: "code", label: "Code" },
];

function fileToAttachment(file: File): Promise<PendingFile> {
  return new Promise((resolve, reject) => {
    const isImage = file.type.startsWith("image/");
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.onload = () => {
      const result = String(reader.result || "");
      if (isImage) {
        const base64 = result.includes(",") ? result.split(",")[1]! : result;
        resolve({
          id: `f-${Date.now()}-${file.name}`,
          name: file.name,
          kind: "image",
          mimeType: file.type || "image/jpeg",
          previewUrl: result.startsWith("data:") ? result : undefined,
          data: base64,
        });
      } else {
        resolve({
          id: `f-${Date.now()}-${file.name}`,
          name: file.name,
          kind: "text",
          mimeType: file.type || "text/plain",
          data: result,
        });
      }
    };
    if (isImage) reader.readAsDataURL(file);
    else reader.readAsText(file);
  });
}

export function FrogChatShell({
  mode = "page",
  onClose,
  openHistoryOnMount = false,
}: {
  mode?: ShellMode;
  onClose?: () => void;
  openHistoryOnMount?: boolean;
}) {
  const diary = useDiary();
  const [conversations, setConversations] = useState<FrogConversationDto[]>(
    [],
  );
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<LocalMessage[]>([]);
  const [title, setTitle] = useState("Frog AI");
  const [draft, setDraft] = useState("");
  const [historyOpen, setHistoryOpen] = useState(openHistoryOnMount);
  const [loadingList, setLoadingList] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [chatMode, setChatMode] = useState<FrogChatMode>("general");
  const [temporary, setTemporary] = useState(false);
  const [useDiaryContext, setUseDiaryContext] = useState(false);
  const [files, setFiles] = useState<PendingFile[]>([]);
  const [plusOpen, setPlusOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [actionsNote, setActionsNote] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [railCollapsed, setRailCollapsed] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const dictateBaseRef = useRef("");
  const dictateFinalRef = useRef("");
  const [isWide, setIsWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const sync = () => setIsWide(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    try {
      setRailCollapsed(localStorage.getItem("frog-rail-collapsed") === "1");
    } catch {
      /* ignore */
    }
  }, []);
  /** Permanent history rail only on desktop page shell — not overlay, not phone. */
  const canShowRail = mode === "page" && isWide;
  const showRail = canShowRail && !railCollapsed;
  const drawerRef = useFocusTrap(
    historyOpen && !showRail,
    () => setHistoryOpen(false),
  );

  function setCollapsed(next: boolean) {
    setRailCollapsed(next);
    try {
      localStorage.setItem("frog-rail-collapsed", next ? "1" : "0");
    } catch {
      /* ignore */
    }
  }

  const diaryContext = useMemo(() => {
    const plan = diary.todayPlan;
    if (!plan) return null;
    const lines = plan.tasks.map(
      (t) =>
        `- [${t.completed ? "x" : " "}] ${t.isFrog ? "FROG: " : ""}${t.title}${
          t.tags.length ? ` (${t.tags.join(", ")})` : ""
        }`,
    );
    return `Today (${plan.planDate}) checklist:\n${lines.join("\n") || "(empty)"}`;
  }, [diary.todayPlan]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.preview.toLowerCase().includes(q),
    );
  }, [conversations, search]);

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, sending, scrollToBottom]);

  const refreshList = useCallback(async () => {
    if (!hasApiBaseUrl() || !isLoggedIn()) {
      setLoadingList(false);
      setError("Sign in so Frog AI can sync.");
      return;
    }
    try {
      const { conversations: rows } = await apiListFrogConversations();
      setConversations(rows);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load chats");
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    void refreshList();
  }, [refreshList]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      recognitionRef.current?.stop();
      files.forEach((f) => {
        if (f.previewUrl?.startsWith("blob:")) URL.revokeObjectURL(f.previewUrl);
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function openConversation(id: string) {
    setError(null);
    setActiveId(id);
    setTemporary(false);
    setEditingId(null);
    setHistoryOpen(false);
    try {
      const { conversation } = await apiGetFrogConversation(id);
      setTitle(conversation.title);
      setMessages(conversation.messages ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open chat");
    }
  }

  function startNewChat() {
    abortRef.current?.abort();
    setSending(false);
    setActiveId(null);
    setMessages([]);
    setTitle(temporary ? "Temporary chat" : "Frog AI");
    setHistoryOpen(false);
    setError(null);
    setEditingId(null);
    setActionsNote(null);
    setFiles([]);
    window.setTimeout(() => textareaRef.current?.focus(), 50);
  }

  async function handleDelete(id: string) {
    try {
      await apiDeleteFrogConversation(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeId === id) startNewChat();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete");
    }
  }

  async function saveRename(id: string) {
    const next = renameDraft.trim();
    if (!next) {
      setRenamingId(null);
      return;
    }
    try {
      const { conversation } = await apiRenameFrogConversation(id, next);
      setConversations((prev) =>
        prev.map((c) => (c.id === id ? { ...c, title: conversation.title } : c)),
      );
      if (activeId === id) setTitle(conversation.title);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not rename");
    } finally {
      setRenamingId(null);
    }
  }

  function stopGenerating() {
    abortRef.current?.abort();
    abortRef.current = null;
    setSending(false);
    setMessages((prev) =>
      prev.map((m) => (m.pending ? { ...m, pending: false } : m)),
    );
  }

  function toggleDictate() {
    const SR =
      typeof window !== "undefined"
        ? (
            window as unknown as {
              SpeechRecognition?: new () => SpeechRecognition;
              webkitSpeechRecognition?: new () => SpeechRecognition;
            }
          ).SpeechRecognition ||
          (
            window as unknown as {
              webkitSpeechRecognition?: new () => SpeechRecognition;
            }
          ).webkitSpeechRecognition
        : undefined;
    if (!SR) {
      setError("Dictation is not supported in this browser.");
      return;
    }
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    dictateBaseRef.current = draft.trim();
    dictateFinalRef.current = "";
    const rec = new SR();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = "en-US";
    rec.onresult = (ev: SpeechRecognitionEvent) => {
      let interim = "";
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const row = ev.results[i]!;
        const piece = row[0]?.transcript ?? "";
        if (row.isFinal) {
          dictateFinalRef.current = `${dictateFinalRef.current} ${piece}`.trim();
        } else {
          interim += piece;
        }
      }
      const parts = [
        dictateBaseRef.current,
        dictateFinalRef.current,
        interim.trim(),
      ].filter(Boolean);
      setDraft(parts.join(" "));
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => {
      // Commit finals only — drop dangling interim duplicates.
      const parts = [dictateBaseRef.current, dictateFinalRef.current].filter(
        Boolean,
      );
      setDraft(parts.join(" "));
      setListening(false);
    };
    recognitionRef.current = rec;
    setListening(true);
    setError(null);
    rec.start();
  }

  async function onPickFiles(list: FileList | null) {
    if (!list?.length) return;
    setPlusOpen(false);
    try {
      const next: PendingFile[] = [];
      for (const file of Array.from(list).slice(0, 4)) {
        if (file.size > 4_500_000) {
          setError(`${file.name} is too large (max ~4.5MB).`);
          continue;
        }
        const okType =
          file.type.startsWith("image/") ||
          file.type.startsWith("text/") ||
          /\.(txt|md|csv|json|py|js|ts|tsx|css|html)$/i.test(file.name);
        if (!okType) {
          setError(`Unsupported file: ${file.name}`);
          continue;
        }
        next.push(await fileToAttachment(file));
      }
      setFiles((prev) => [...prev, ...next].slice(0, 4));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not attach file");
    }
  }

  async function runChat(opts: {
    message: string;
    regenerate?: boolean;
    editMessageId?: string | null;
    attachments?: FrogChatAttachment[];
  }) {
    if (!hasApiBaseUrl() || !isLoggedIn()) {
      setError("Sign in with the API configured to use Frog AI.");
      return;
    }
    const attachments = opts.attachments ?? [];
    if (!opts.message.trim() && !attachments.length && !opts.regenerate) return;

    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setSending(true);
    setError(null);
    setActionsNote(null);

    const tempUser: LocalMessage | null = opts.regenerate
      ? null
      : {
          id: `local-user-${Date.now()}`,
          role: "user",
          content:
            opts.message ||
            `[Attached ${attachments.map((a) => a.name).join(", ")}]`,
          createdAt: new Date().toISOString(),
        };
    const tempAssistant: LocalMessage = {
      id: `local-assistant-${Date.now()}`,
      role: "assistant",
      content: "",
      createdAt: new Date().toISOString(),
      pending: true,
    };

    if (opts.editMessageId) {
      setMessages((prev) => {
        const idx = prev.findIndex((m) => m.id === opts.editMessageId);
        const kept = idx >= 0 ? prev.slice(0, idx) : prev;
        return [
          ...kept,
          tempUser!,
          tempAssistant,
        ];
      });
    } else if (opts.regenerate) {
      setMessages((prev) => {
        const next = [...prev];
        while (next.length && next[next.length - 1]!.role === "assistant") {
          next.pop();
        }
        return [...next, tempAssistant];
      });
    } else {
      setMessages((prev) => [...prev, tempUser!, tempAssistant]);
    }

    try {
      await apiFrogChat(
        {
          conversationId: temporary ? null : activeId,
          message: opts.message,
          attachments,
          temporary,
          regenerate: opts.regenerate,
          editMessageId: opts.editMessageId,
          mode: chatMode,
          useDiaryContext,
          diaryContext: useDiaryContext ? diaryContext : null,
        },
        {
          signal: ac.signal,
          onMeta: (meta) => {
            if (!temporary) setActiveId(meta.conversationId);
            setTitle(meta.title);
            if (tempUser) {
              setMessages((prev) => {
                const next = [...prev];
                const uIdx = next.findIndex((m) => m.id === tempUser.id);
                if (uIdx >= 0) next[uIdx] = meta.userMessage;
                return next;
              });
            }
          },
          onToken: (chunk) => {
            setMessages((prev) => {
              const next = [...prev];
              const aIdx = next.findIndex((m) => m.id === tempAssistant.id);
              if (aIdx >= 0) {
                const cur = next[aIdx]!;
                next[aIdx] = {
                  ...cur,
                  content: stripPartialFrogActions(cur.content + chunk),
                  pending: true,
                };
              }
              return next;
            });
          },
          onDone: (done) => {
            if (!temporary && !done.temporary) {
              setActiveId(done.conversationId);
            }
            setTitle(done.title);
            setMessages((prev) => {
              const next = [...prev];
              const aIdx = next.findIndex((m) => m.id === tempAssistant.id);
              if (aIdx >= 0) next[aIdx] = done.message;
              return next;
            });
            if (done.actions?.length) {
              const ok = done.actions.filter((a) => a.ok);
              const fail = done.actions.filter((a) => !a.ok);
              setActionsNote(
                [
                  ...ok.map((a) => a.detail),
                  ...fail.map((a) => `Failed: ${a.detail}`),
                ].join(" · "),
              );
              if (ok.some((a) => a.type === "add_tomorrow_task")) {
                void diary.refreshLive();
              }
            }
            if (!temporary) void refreshList();
          },
        },
      );
    } catch (err) {
      if ((err as Error)?.name === "AbortError") return;
      setMessages((prev) =>
        prev.filter(
          (m) =>
            m.id !== tempAssistant.id &&
            (!tempUser || m.id !== tempUser.id),
        ),
      );
      if (!opts.regenerate) setDraft(opts.message);
      setError(err instanceof Error ? err.message : "Frog AI failed");
    } finally {
      if (abortRef.current === ac) abortRef.current = null;
      setSending(false);
      setEditingId(null);
      textareaRef.current?.focus();
    }
  }

  async function sendMessage() {
    const text = draft.trim();
    const attachments: FrogChatAttachment[] = files.map((f) => ({
      kind: f.kind,
      name: f.name,
      mimeType: f.mimeType,
      data: f.data,
    }));
    if (!text && !attachments.length) return;
    setDraft("");
    setFiles([]);
    await runChat({
      message: text,
      editMessageId: editingId,
      attachments,
    });
  }

  function regenerate() {
    if (sending || temporary) return;
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    if (!lastUser || !activeId) return;
    void runChat({ message: lastUser.content, regenerate: true });
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage();
    }
  }

  const empty = messages.length === 0;
  const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");

  const historyPanel = (
    <aside
      ref={!showRail ? drawerRef : undefined}
      className={[
        "flex h-full min-h-0 flex-col border-lavender-soft/70 bg-sidebar",
        showRail
          ? "w-[16.5rem] max-w-[16.5rem] shrink-0 border-r"
          : "relative z-10 w-[min(20rem,88vw)] shrink-0 border-r shadow-soft",
      ].join(" ")}
      role={showRail ? "navigation" : "dialog"}
      aria-label="Chat history"
    >
      <div className="flex items-center justify-between gap-2 border-b border-lavender-soft/60 px-3 py-3">
        <p className="font-display text-lavender-deep">Chats</p>
        <div className="flex items-center gap-1.5">
          <Button
            variant="primary"
            className="!px-3 !py-1.5 text-xs"
            onClick={() => {
              void (async () => {
                if (temporary) {
                  startNewChat();
                  return;
                }
                try {
                  const { conversation } = await apiCreateFrogConversation();
                  setConversations((prev) => [conversation, ...prev]);
                  startNewChat();
                  setActiveId(conversation.id);
                  setTitle(conversation.title);
                } catch (err) {
                  setError(
                    err instanceof Error
                      ? err.message
                      : "Could not create chat",
                  );
                }
              })();
            }}
          >
            New chat
          </Button>
          {canShowRail ? (
            <button
              type="button"
              className="flex h-8 w-8 items-center justify-center rounded-xl text-lavender-deep hover:bg-white/80"
              aria-label="Minimize chat history"
              title="Minimize history"
              onClick={() => setCollapsed(true)}
            >
              <CollapseIcon />
            </button>
          ) : (
            <button
              type="button"
              className="flex h-8 w-8 items-center justify-center rounded-xl text-lavender-deep hover:bg-white/80"
              aria-label="Close chat history"
              onClick={() => setHistoryOpen(false)}
            >
              <CollapseIcon />
            </button>
          )}
        </div>
      </div>
      <div className="border-b border-lavender-soft/50 px-2 py-2">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search chats"
          className="w-full rounded-xl border border-lavender-soft/70 bg-white/80 px-3 py-2 text-sm outline-none focus:border-lavender"
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {loadingList ? (
          <p className="px-2 py-4 text-sm text-ink-muted">Loading…</p>
        ) : filtered.length === 0 ? (
          <p className="px-2 py-4 text-sm text-ink-muted">
            No chats yet — ask Frog something.
          </p>
        ) : (
          <ul className="flex flex-col gap-1">
            {filtered.map((c) => (
              <li key={c.id} className="group relative">
                {renamingId === c.id ? (
                  <form
                    className="flex gap-1 p-1"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void saveRename(c.id);
                    }}
                  >
                    <input
                      autoFocus
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      className="min-w-0 flex-1 rounded-lg border border-lavender-mid px-2 py-1 text-sm"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-lavender px-2 text-xs text-white"
                    >
                      Save
                    </button>
                  </form>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => void openConversation(c.id)}
                      className={[
                        "w-full rounded-xl px-3 py-2.5 text-left transition",
                        activeId === c.id
                          ? "bg-lavender text-white"
                          : "hover:bg-white/80",
                      ].join(" ")}
                    >
                      <p className="truncate text-sm font-semibold">{c.title}</p>
                      <p
                        className={[
                          "mt-0.5 truncate text-[11px]",
                          activeId === c.id
                            ? "text-white/75"
                            : "text-ink-muted",
                        ].join(" ")}
                      >
                        {c.preview || "Empty chat"}
                      </p>
                    </button>
                    <div className="absolute right-1 top-1 hidden gap-1 group-hover:flex">
                      <button
                        type="button"
                        className="rounded-md bg-white/95 px-1.5 py-0.5 text-[10px] font-semibold text-lavender-deep"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRenamingId(c.id);
                          setRenameDraft(c.title);
                        }}
                      >
                        Rename
                      </button>
                      <button
                        type="button"
                        className="rounded-md bg-white/95 px-1.5 py-0.5 text-[10px] font-semibold text-danger"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleDelete(c.id);
                        }}
                      >
                        Del
                      </button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );

  const shell = (
    <div
      className={[
        "relative flex min-h-0 w-full min-w-0 flex-1 flex-row bg-ivory",
        mode === "overlay"
          ? "h-full"
          : "min-h-[calc(100dvh-8rem)] overflow-hidden rounded-[1.35rem] border border-lavender-soft/70 bg-white/70 shadow-soft lg:min-h-[calc(100dvh-6rem)]",
      ].join(" ")}
    >
      {showRail ? historyPanel : null}

      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex shrink-0 flex-wrap items-center gap-2 border-b border-lavender-soft/60 px-3 py-3 sm:px-4">
          {!showRail ? (
            <button
              type="button"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-lavender-deep transition hover:bg-lavender-soft/80"
              aria-label={
                canShowRail ? "Expand chat history" : "Chat history"
              }
              title={canShowRail ? "Show history" : "Chat history"}
              onClick={() => {
                if (canShowRail) setCollapsed(false);
                else setHistoryOpen(true);
              }}
            >
              <HistoryIcon />
            </button>
          ) : (
            <button
              type="button"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-lavender-deep transition hover:bg-lavender-soft/80 lg:hidden"
              aria-label="Minimize chat history"
              onClick={() => setCollapsed(true)}
            >
              <CollapseIcon />
            </button>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-base text-lavender-deep sm:text-lg">
              {title}
              {temporary ? " · temporary" : ""}
            </p>
            <p className="text-[11px] text-ink-muted">
              Frog AI · {MODES.find((m) => m.id === chatMode)?.label}
              {useDiaryContext ? " · diary on" : ""}
            </p>
          </div>
          <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-ink-muted">
            <input
              type="checkbox"
              checked={temporary}
              onChange={(e) => {
                const on = e.target.checked;
                abortRef.current?.abort();
                setSending(false);
                setTemporary(on);
                setActiveId(null);
                setMessages([]);
                setTitle(on ? "Temporary chat" : "Frog AI");
                setEditingId(null);
                setActionsNote(null);
                setFiles([]);
              }}
            />
            Temp
          </label>
          <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-ink-muted">
            <input
              type="checkbox"
              checked={useDiaryContext}
              onChange={(e) => setUseDiaryContext(e.target.checked)}
            />
            Today
          </label>
          <Button
            variant="ghost"
            className="!px-3 !py-2"
            onClick={startNewChat}
            disabled={sending}
          >
            New
          </Button>
          {mode === "overlay" && onClose ? (
            <Button variant="ghost" className="!px-3 !py-2" onClick={onClose}>
              Close
            </Button>
          ) : null}
        </header>

        <div className="flex shrink-0 gap-1.5 overflow-x-auto border-b border-lavender-soft/40 px-3 py-2 sm:px-4">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setChatMode(m.id)}
              className={[
                "rounded-full px-3 py-1 text-xs font-semibold transition",
                chatMode === m.id
                  ? "bg-lavender text-white"
                  : "bg-lavender-soft/60 text-lavender-deep hover:bg-lavender-soft",
              ].join(" ")}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="relative min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-5">
          {empty ? (
            <div className="mx-auto flex max-w-lg flex-col items-center px-2 pb-8 pt-8 text-center sm:pt-12">
              <PipMascotGif size="lg" className="drop-shadow-sm" />
              <h1 className="mt-4 font-display text-2xl text-lavender-deep sm:text-3xl">
                Frog AI
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                ChatGPT-style help — attach notes, dictate, and ask Frog to add
                tasks to tomorrow&apos;s plan.
              </p>
              <div className="mt-6 grid w-full gap-2 sm:grid-cols-2">
                {[
                  "Help me practise French greetings",
                  "Explain this math step simply",
                  "Add tomorrow: 7–9 Math as Frog",
                  "Outline a 50-min focus block",
                ].map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    className="rounded-2xl border border-lavender-mid/35 bg-white/80 px-3 py-3 text-left text-sm text-ink transition hover:border-lavender hover:bg-lavender-soft/50"
                    onClick={() => {
                      setDraft(chip);
                      textareaRef.current?.focus();
                    }}
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <ul className="mx-auto flex max-w-2xl flex-col gap-4">
              {messages.map((m) => (
                <li
                  key={m.id}
                  className={[
                    "group relative max-w-[94%] rounded-2xl px-3.5 py-3 sm:max-w-[88%]",
                    m.role === "user"
                      ? "ml-auto whitespace-pre-wrap bg-lavender text-sm leading-relaxed text-white"
                      : "mr-auto w-full border border-lavender-soft/80 bg-white text-ink shadow-card sm:w-auto sm:min-w-[min(100%,28rem)]",
                  ].join(" ")}
                >
                  {m.role === "assistant" ? (
                    m.content ? (
                      <>
                        <FrogMarkdown content={m.content} />
                        {m.pending ? (
                          <span className="mt-1 inline-block h-3 w-1 animate-pulse bg-lavender-mid align-middle" />
                        ) : (
                          <div className="mt-2 flex flex-wrap gap-2">
                            <button
                              type="button"
                              className="text-[11px] font-semibold text-lavender-deep opacity-80 hover:opacity-100"
                              onClick={() =>
                                void navigator.clipboard.writeText(m.content)
                              }
                            >
                              Copy
                            </button>
                            {lastAssistant?.id === m.id && !temporary ? (
                              <button
                                type="button"
                                className="text-[11px] font-semibold text-lavender-deep opacity-80 hover:opacity-100"
                                disabled={sending}
                                onClick={() => regenerate()}
                              >
                                Try again
                              </button>
                            ) : null}
                          </div>
                        )}
                      </>
                    ) : (
                      <span className="text-sm text-ink-muted">…</span>
                    )
                  ) : (
                    <>
                      {m.content}
                      {!sending ? (
                        <button
                          type="button"
                          className="mt-2 block text-[11px] font-semibold text-white/85 underline-offset-2 hover:underline"
                          onClick={() => {
                            setEditingId(m.id);
                            setDraft(m.content);
                            textareaRef.current?.focus();
                          }}
                        >
                          Edit
                        </button>
                      ) : null}
                    </>
                  )}
                </li>
              ))}
              <div ref={bottomRef} />
            </ul>
          )}
        </div>

        {actionsNote ? (
          <p
            role="status"
            className="shrink-0 border-t border-leaf/30 bg-leaf-soft/70 px-4 py-2 text-center text-xs font-semibold text-leaf"
          >
            {actionsNote}
          </p>
        ) : null}

        {error ? (
          <p
            role="alert"
            className="shrink-0 border-t border-danger-soft bg-danger-soft/60 px-4 py-2 text-center text-xs text-danger"
          >
            {error}
          </p>
        ) : null}

        {editingId ? (
          <p className="shrink-0 bg-gold-soft/80 px-4 py-1.5 text-center text-[11px] font-semibold text-ink">
            Editing message — send to replace from here.{" "}
            <button
              type="button"
              className="underline"
              onClick={() => {
                setEditingId(null);
                setDraft("");
              }}
            >
              Cancel
            </button>
          </p>
        ) : null}

        <div className="shrink-0 border-t border-lavender-soft/60 bg-white/90 px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4">
          {files.length ? (
            <ul className="mx-auto mb-2 flex max-w-2xl flex-wrap gap-2">
              {files.map((f) => (
                <li
                  key={f.id}
                  className="flex items-center gap-2 rounded-xl border border-lavender-soft bg-ivory px-2 py-1 text-xs"
                >
                  {f.previewUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={f.previewUrl}
                      alt=""
                      className="h-8 w-8 rounded object-cover"
                    />
                  ) : null}
                  <span className="max-w-[8rem] truncate">{f.name}</span>
                  <button
                    type="button"
                    className="font-semibold text-danger"
                    onClick={() =>
                      setFiles((prev) => prev.filter((x) => x.id !== f.id))
                    }
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          <div className="relative mx-auto flex max-w-2xl items-end gap-2 rounded-[1.35rem] border border-lavender-mid/40 bg-ivory px-2 py-2 shadow-card sm:px-3">
            <div className="relative">
              <button
                type="button"
                className="flex h-10 w-10 items-center justify-center rounded-xl text-lavender-deep hover:bg-lavender-soft/70"
                aria-label="Attach"
                onClick={() => setPlusOpen((v) => !v)}
              >
                +
              </button>
              {plusOpen ? (
                <div className="absolute bottom-12 left-0 z-10 min-w-[11rem] rounded-2xl border border-lavender-soft bg-white p-2 shadow-soft">
                  <button
                    type="button"
                    className="block w-full rounded-xl px-3 py-2 text-left text-sm hover:bg-lavender-soft/50"
                    onClick={() => fileRef.current?.click()}
                  >
                    Photos & files
                  </button>
                  <p className="px-3 pb-1 text-[10px] text-ink-muted">
                    Images, txt, md, csv, code
                  </p>
                </div>
              ) : null}
            </div>
            <input
              ref={fileRef}
              type="file"
              className="hidden"
              accept="image/*,.txt,.md,.csv,.json,.py,.js,.ts,.tsx,.css,.html"
              multiple
              onChange={(e) => {
                void onPickFiles(e.target.files);
                e.target.value = "";
              }}
            />
            <textarea
              ref={textareaRef}
              rows={1}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Ask anything — or “add tomorrow: …”"
              disabled={sending}
              className="max-h-36 min-h-[2.5rem] flex-1 resize-none bg-transparent py-2 text-sm text-ink outline-none placeholder:text-ink-muted"
            />
            <button
              type="button"
              className={[
                "flex h-10 w-10 items-center justify-center rounded-xl text-lavender-deep hover:bg-lavender-soft/70",
                listening ? "bg-action-soft text-action ring-2 ring-action/40" : "",
              ].join(" ")}
              aria-label={listening ? "Stop dictation" : "Dictate"}
              title={listening ? "Stop listening" : "Dictate"}
              onClick={toggleDictate}
            >
              <MicIcon listening={listening} />
            </button>
            {sending ? (
              <Button
                variant="secondary"
                className="!rounded-xl !px-4 !py-2"
                onClick={stopGenerating}
              >
                Stop
              </Button>
            ) : (
              <Button
                variant="primary"
                className="!rounded-xl !px-4 !py-2"
                disabled={!draft.trim() && files.length === 0}
                onClick={() => void sendMessage()}
              >
                Send
              </Button>
            )}
          </div>
          <p className="mt-2 text-center text-[10px] text-ink-muted">
            Enter send · Shift+Enter newline · Temp skips history · Today feeds
            diary context
          </p>
        </div>
      </div>

      {!showRail && historyOpen ? (
        <div className="absolute inset-0 z-20 flex">
          <button
            type="button"
            className="absolute inset-0 bg-[#1a1424]/45"
            aria-label="Close history"
            onClick={() => setHistoryOpen(false)}
          />
          {historyPanel}
        </div>
      ) : null}
    </div>
  );

  if (mode === "overlay") {
    return (
      <div className="fixed inset-0 z-[90] flex flex-col bg-ivory">{shell}</div>
    );
  }

  return (
    <div className="relative flex w-full min-w-0 min-h-[calc(100dvh-8rem)]">
      {shell}
    </div>
  );
}

function HistoryIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden>
      <path
        d="M4 6h16M4 12h10M4 18h14"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CollapseIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden>
      <path
        d="M15 6 9 12l6 6"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function MicIcon({ listening }: { listening?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden>
      <rect
        x="9"
        y="3.5"
        width="6"
        height="11"
        rx="3"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="M6.5 11.5a5.5 5.5 0 0 0 11 0M12 17v3.5M9 20.5h6"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      {listening ? (
        <circle cx="18.5" cy="6.5" r="2" fill="currentColor" />
      ) : null}
    </svg>
  );
}

/* Minimal SpeechRecognition typings for browsers that expose it */
type SpeechRecognition = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  onresult: ((ev: SpeechRecognitionEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
};
type SpeechRecognitionEvent = {
  resultIndex: number;
  results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }>;
};
