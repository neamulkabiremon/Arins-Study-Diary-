"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FrogMarkdown } from "@/components/frog/FrogMarkdown";
import { PipMascotGif } from "@/components/illustrations/PipMascot";
import { Button } from "@/components/ui/Button";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import {
  apiCreateFrogConversation,
  apiDeleteFrogConversation,
  apiFrogChat,
  apiGetFrogConversation,
  apiListFrogConversations,
  hasApiBaseUrl,
  type FrogConversationDto,
  type FrogMessageDto,
} from "@/lib/api";
import { isLoggedIn } from "@/lib/session";

type ShellMode = "page" | "overlay";

type LocalMessage = FrogMessageDto & { pending?: boolean };

export function FrogChatShell({
  mode = "page",
  onClose,
  openHistoryOnMount = false,
}: {
  mode?: ShellMode;
  onClose?: () => void;
  openHistoryOnMount?: boolean;
}) {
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
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const drawerRef = useFocusTrap(historyOpen, () => setHistoryOpen(false));

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, sending, scrollToBottom]);

  const refreshList = useCallback(async () => {
    if (!hasApiBaseUrl() || !isLoggedIn()) {
      setLoadingList(false);
      setError("Sign in and run the local API to chat with Frog AI.");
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

  async function openConversation(id: string) {
    setError(null);
    setActiveId(id);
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
    setActiveId(null);
    setMessages([]);
    setTitle("Frog AI");
    setHistoryOpen(false);
    setError(null);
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

  async function sendMessage() {
    const text = draft.trim();
    if (!text || sending) return;
    if (!hasApiBaseUrl() || !isLoggedIn()) {
      setError("Sign in with the local API running to use Frog AI.");
      return;
    }

    setSending(true);
    setError(null);
    setDraft("");
    const tempUser: LocalMessage = {
      id: `local-user-${Date.now()}`,
      role: "user",
      content: text,
      createdAt: new Date().toISOString(),
    };
    const tempAssistant: LocalMessage = {
      id: `local-assistant-${Date.now()}`,
      role: "assistant",
      content: "",
      createdAt: new Date().toISOString(),
      pending: true,
    };
    setMessages((prev) => [...prev, tempUser, tempAssistant]);

    try {
      await apiFrogChat(
        { conversationId: activeId, message: text },
        {
          onMeta: (meta) => {
            setActiveId(meta.conversationId);
            setTitle(meta.title);
            setMessages((prev) => {
              const next = [...prev];
              const uIdx = next.findIndex((m) => m.id === tempUser.id);
              if (uIdx >= 0) next[uIdx] = meta.userMessage;
              return next;
            });
          },
          onToken: (chunk) => {
            setMessages((prev) => {
              const next = [...prev];
              const aIdx = next.findIndex((m) => m.id === tempAssistant.id);
              if (aIdx >= 0) {
                const cur = next[aIdx]!;
                next[aIdx] = {
                  ...cur,
                  content: cur.content + chunk,
                  pending: true,
                };
              }
              return next;
            });
          },
          onDone: (done) => {
            setActiveId(done.conversationId);
            setTitle(done.title);
            setMessages((prev) => {
              const next = [...prev];
              const aIdx = next.findIndex((m) => m.id === tempAssistant.id);
              if (aIdx >= 0) next[aIdx] = done.message;
              return next;
            });
            void refreshList();
          },
        },
      );
    } catch (err) {
      setMessages((prev) =>
        prev.filter(
          (m) => m.id !== tempUser.id && m.id !== tempAssistant.id,
        ),
      );
      setDraft(text);
      setError(err instanceof Error ? err.message : "Frog AI failed");
    } finally {
      setSending(false);
      textareaRef.current?.focus();
    }
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage();
    }
  }

  const empty = messages.length === 0;

  const shell = (
    <div
      className={[
        "relative flex min-h-0 flex-col bg-ivory",
        mode === "overlay"
          ? "h-full w-full"
          : "min-h-[calc(100dvh-8rem)] rounded-[1.35rem] border border-lavender-soft/70 bg-white/70 shadow-soft lg:min-h-[calc(100dvh-6rem)]",
      ].join(" ")}
    >
      <header className="flex shrink-0 items-center gap-2 border-b border-lavender-soft/60 px-3 py-3 sm:px-4">
        <button
          type="button"
          className="flex h-10 w-10 items-center justify-center rounded-xl text-lavender-deep transition hover:bg-lavender-soft/80"
          aria-label="Chat history"
          onClick={() => setHistoryOpen(true)}
        >
          <HistoryIcon />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-base text-lavender-deep sm:text-lg">
            {title}
          </p>
          <p className="text-[11px] text-ink-muted">Frog AI · ask anything</p>
        </div>
        <Button
          variant="ghost"
          className="!px-3 !py-2"
          onClick={startNewChat}
          disabled={sending}
        >
          New
        </Button>
        {mode === "overlay" && onClose ? (
          <Button
            variant="ghost"
            className="!px-3 !py-2"
            onClick={onClose}
          >
            Close
          </Button>
        ) : null}
      </header>

      <div className="relative min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-5">
        {empty ? (
          <div className="mx-auto flex max-w-lg flex-col items-center px-2 pb-8 pt-10 text-center sm:pt-16">
            <PipMascotGif size="lg" className="drop-shadow-sm" />
            <h1 className="mt-4 font-display text-2xl text-lavender-deep sm:text-3xl">
              Frog AI
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">
              ChatGPT-style help for anything — study, code, Bangla, plans.
              History lives in the drawer.
            </p>
            <div className="mt-6 grid w-full gap-2 sm:grid-cols-2">
              {[
                "Explain this math step simply",
                "Help me practise French greetings",
                "Outline a 50-min focus block",
                "Rewrite this note more clearly",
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
                        <button
                          type="button"
                          className="mt-2 text-[11px] font-semibold text-lavender-deep opacity-70 transition hover:opacity-100"
                          onClick={() =>
                            void navigator.clipboard.writeText(m.content)
                          }
                        >
                          Copy
                        </button>
                      )}
                    </>
                  ) : (
                    <span className="text-sm text-ink-muted">…</span>
                  )
                ) : (
                  m.content || (m.pending ? "…" : "")
                )}
              </li>
            ))}
            <div ref={bottomRef} />
          </ul>
        )}
      </div>

      {error ? (
        <p
          role="alert"
          className="shrink-0 border-t border-danger-soft bg-danger-soft/60 px-4 py-2 text-center text-xs text-danger"
        >
          {error}
        </p>
      ) : null}

      <div className="shrink-0 border-t border-lavender-soft/60 bg-white/90 px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4">
        <div className="mx-auto flex max-w-2xl items-end gap-2 rounded-[1.35rem] border border-lavender-mid/40 bg-ivory px-3 py-2 shadow-card">
          <textarea
            ref={textareaRef}
            rows={1}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Ask anything"
            disabled={sending}
            className="max-h-36 min-h-[2.5rem] flex-1 resize-none bg-transparent py-2 text-sm text-ink outline-none placeholder:text-ink-muted"
          />
          <Button
            variant="primary"
            className="!rounded-xl !px-4 !py-2"
            disabled={sending || !draft.trim()}
            onClick={() => void sendMessage()}
          >
            {sending ? "…" : "Send"}
          </Button>
        </div>
        <p className="mt-2 text-center text-[10px] text-ink-muted">
          Enter to send · Shift+Enter for a new line
        </p>
      </div>

      {historyOpen ? (
        <div className="absolute inset-0 z-20 flex">
          <button
            type="button"
            className="absolute inset-0 bg-[#1a1424]/45"
            aria-label="Close history"
            onClick={() => setHistoryOpen(false)}
          />
          <aside
            ref={drawerRef}
            className="relative z-10 flex h-full w-[min(20rem,88vw)] flex-col border-r border-lavender-soft/70 bg-sidebar shadow-soft"
            role="dialog"
            aria-label="Chat history"
          >
            <div className="flex items-center justify-between gap-2 border-b border-lavender-soft/60 px-3 py-3">
              <p className="font-display text-lavender-deep">Chats</p>
              <Button
                variant="primary"
                className="!px-3 !py-1.5 text-xs"
                onClick={() => {
                  void (async () => {
                    try {
                      const { conversation } =
                        await apiCreateFrogConversation();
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
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-2">
              {loadingList ? (
                <p className="px-2 py-4 text-sm text-ink-muted">Loading…</p>
              ) : conversations.length === 0 ? (
                <p className="px-2 py-4 text-sm text-ink-muted">
                  No chats yet — ask Frog something.
                </p>
              ) : (
                <ul className="flex flex-col gap-1">
                  {conversations.map((c) => (
                    <li key={c.id} className="group relative">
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
                        <p className="truncate text-sm font-semibold">
                          {c.title}
                        </p>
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
                      <button
                        type="button"
                        className="absolute right-2 top-2 hidden rounded-lg bg-white/90 px-2 py-1 text-[10px] font-semibold text-danger group-hover:block"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleDelete(c.id);
                        }}
                      >
                        Delete
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>
        </div>
      ) : null}
    </div>
  );

  if (mode === "overlay") {
    return (
      <div className="fixed inset-0 z-[90] flex flex-col bg-ivory">
        {shell}
      </div>
    );
  }

  return <div className="relative">{shell}</div>;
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
