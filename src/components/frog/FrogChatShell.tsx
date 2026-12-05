"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FrogMarkdown,
  stripPartialFrogActions,
} from "@/components/frog/FrogMarkdown";
import { FrogMemoryPanel } from "@/components/frog/FrogMemoryPanel";
import {
  contentHasEmbeddedImage,
  FrogImageGenerating,
  looksLikeImageRequest,
} from "@/components/frog/FrogImageGenerating";
import {
  FrogItemMenuPortal,
  MoreDotsIcon,
  useFrogItemMenu,
  type FrogMenuAction,
} from "@/components/frog/FrogItemMenu";
import { PipMascotGif } from "@/components/illustrations/PipMascot";
import { Button } from "@/components/ui/Button";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import {
  apiCreateFrogConversation,
  apiCreateFrogProject,
  apiDeleteFrogConversation,
  apiDeleteFrogProject,
  apiFrogChat,
  apiFrogImprovePrompt,
  apiGetFrogConversation,
  apiListFrogConversations,
  apiListFrogProjects,
  apiRenameFrogConversation,
  apiUpdateFrogConversation,
  apiUpdateFrogProject,
  FROG_MODEL_TIERS,
  hasApiBaseUrl,
  type FrogChatAttachment,
  type FrogChatMode,
  type FrogConversationDto,
  type FrogMessageDto,
  type FrogModelTier,
  type FrogModelUsed,
  type FrogProjectDto,
} from "@/lib/api";
import { useDiary } from "@/lib/diary-store";
import {
  clipboardImageToAttachment,
  fileToFrogAttachment,
  largeTextToAttachment,
  type FrogPendingAttachment,
} from "@/lib/frog-attachments";
import { isLoggedIn } from "@/lib/session";

type ShellMode = "page" | "overlay";
type LocalMessage = FrogMessageDto & {
  pending?: boolean;
  /** Show ChatGPT-style image canvas while Bedrock generates. */
  generatingImage?: boolean;
};
type PendingFile = FrogPendingAttachment;

const MODES: { id: FrogChatMode; label: string }[] = [
  { id: "general", label: "General" },
  { id: "study", label: "Study" },
  { id: "french", label: "French" },
  { id: "code", label: "Code" },
];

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
  const [projects, setProjects] = useState<FrogProjectDto[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [messages, setMessages] = useState<LocalMessage[]>([]);
  const [title, setTitle] = useState("Frog AI");
  const [draft, setDraft] = useState("");
  const [historyOpen, setHistoryOpen] = useState(openHistoryOnMount);
  const [loadingList, setLoadingList] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [chatMode, setChatMode] = useState<FrogChatMode>("general");
  const [modelTier, setModelTier] = useState<FrogModelTier>("auto");
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [lastModelUsed, setLastModelUsed] = useState<FrogModelUsed | null>(
    null,
  );
  const [temporary, setTemporary] = useState(false);
  const [useDiaryContext, setUseDiaryContext] = useState(false);
  const [files, setFiles] = useState<PendingFile[]>([]);
  const [plusOpen, setPlusOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [actionsNote, setActionsNote] = useState<string | null>(null);
  const [promptTip, setPromptTip] = useState<string | null>(null);
  const [composerSel, setComposerSel] = useState<{
    start: number;
    end: number;
  } | null>(null);
  const [improvingPrompt, setImprovingPrompt] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [projectsExpanded, setProjectsExpanded] = useState(false);
  const [projectModal, setProjectModal] = useState<
    null | "create" | { edit: FrogProjectDto }
  >(null);
  const [projectForm, setProjectForm] = useState({
    name: "",
    instructions: "",
    icon: "📁",
    pinned: false,
  });
  const [projectSaving, setProjectSaving] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const itemMenu = useFrogItemMenu();

  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const modelPickerRef = useRef<HTMLDivElement>(null);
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
      const saved = localStorage.getItem("frog-model-tier");
      if (
        saved === "auto" ||
        saved === "light" ||
        saved === "balanced" ||
        saved === "strong" ||
        saved === "max"
      ) {
        setModelTier(saved);
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key.toLowerCase() === "m" && e.shiftKey && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        setModelPickerOpen((v) => !v);
      }
      if (e.key === "Escape") setModelPickerOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!modelPickerOpen) return;
    function onPointerDown(e: PointerEvent) {
      const root = modelPickerRef.current;
      if (!root) return;
      if (e.target instanceof Node && !root.contains(e.target)) {
        setModelPickerOpen(false);
      }
    }
    // pointerdown so selection from slider/labels commits before close
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [modelPickerOpen]);

  function chooseModelTier(next: FrogModelTier) {
    setModelTier(next);
    try {
      localStorage.setItem("frog-model-tier", next);
    } catch {
      /* ignore */
    }
  }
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

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? null,
    [projects, activeProjectId],
  );

  const selectedModelInfo = useMemo(
    () => FROG_MODEL_TIERS.find((t) => t.id === modelTier) ?? FROG_MODEL_TIERS[0]!,
    [modelTier],
  );

  const modelSliderIndex = FROG_MODEL_TIERS.findIndex((t) => t.id === modelTier);

  const pinnedProjects = useMemo(
    () => projects.filter((p) => p.pinned),
    [projects],
  );

  const projectListVisible = useMemo(() => {
    const list = projectsExpanded ? projects : projects.slice(0, 5);
    return list;
  }, [projects, projectsExpanded]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let rows = conversations.filter((c) =>
      showArchived ? Boolean(c.archived) : !c.archived,
    );
    if (activeProjectId) {
      rows = rows.filter((c) => c.projectId === activeProjectId);
    }
    if (q) {
      rows = rows.filter(
        (c) =>
          c.title.toLowerCase().includes(q) ||
          c.preview.toLowerCase().includes(q),
      );
    }
    return [...rows].sort((a, b) => {
      const pin = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
      if (pin !== 0) return pin;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
  }, [conversations, search, activeProjectId, showArchived]);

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
      const [{ conversations: rows }, { projects: projectRows }] =
        await Promise.all([
          apiListFrogConversations({ archived: showArchived }),
          apiListFrogProjects(),
        ]);
      setConversations(rows);
      setProjects(projectRows);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load chats");
    } finally {
      setLoadingList(false);
    }
  }, [showArchived]);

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
      if (conversation.projectId) {
        setActiveProjectId(conversation.projectId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open chat");
    }
  }

  function openProject(project: FrogProjectDto) {
    setActiveProjectId(project.id);
    setActiveId(null);
    setMessages([]);
    setTitle(project.name);
    setTemporary(false);
    setEditingId(null);
    setActionsNote(null);
    setFiles([]);
    setHistoryOpen(false);
    setError(null);
    window.setTimeout(() => textareaRef.current?.focus(), 50);
  }

  function leaveProject() {
    abortRef.current?.abort();
    setSending(false);
    setActiveProjectId(null);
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

  function openCreateProject() {
    setProjectForm({
      name: "",
      instructions: "",
      icon: "📁",
      pinned: false,
    });
    setProjectModal("create");
  }

  function openEditProject(project: FrogProjectDto) {
    setProjectForm({
      name: project.name,
      instructions: project.instructions || "",
      icon: project.icon || "📁",
      pinned: project.pinned,
    });
    setProjectModal({ edit: project });
  }

  async function saveProjectModal() {
    const name = projectForm.name.trim();
    if (!name) {
      setError("Project needs a name.");
      return;
    }
    setProjectSaving(true);
    setError(null);
    try {
      if (projectModal === "create") {
        const { project } = await apiCreateFrogProject({
          name,
          instructions: projectForm.instructions.trim(),
          icon: projectForm.icon.trim() || "📁",
          pinned: projectForm.pinned,
        });
        setProjects((prev) => [project, ...prev]);
        setProjectModal(null);
        openProject(project);
      } else if (projectModal && typeof projectModal === "object") {
        const { project } = await apiUpdateFrogProject(projectModal.edit.id, {
          name,
          instructions: projectForm.instructions.trim(),
          icon: projectForm.icon.trim() || "📁",
          pinned: projectForm.pinned,
        });
        setProjects((prev) =>
          prev.map((p) => (p.id === project.id ? project : p)),
        );
        setProjectModal(null);
        if (activeProjectId === project.id) setTitle(project.name);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save project");
    } finally {
      setProjectSaving(false);
    }
  }

  async function togglePinProject(project: FrogProjectDto) {
    try {
      const { project: next } = await apiUpdateFrogProject(project.id, {
        pinned: !project.pinned,
      });
      setProjects((prev) =>
        prev
          .map((p) => (p.id === next.id ? next : p))
          .sort((a, b) => Number(b.pinned) - Number(a.pinned)),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not pin project");
    }
  }

  async function handleDeleteProject(id: string) {
    try {
      await apiDeleteFrogProject(id);
      setProjects((prev) => prev.filter((p) => p.id !== id));
      setConversations((prev) =>
        prev.map((c) =>
          c.projectId === id ? { ...c, projectId: null } : c,
        ),
      );
      if (activeProjectId === id) {
        leaveProject();
      }
      setProjectModal(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete project");
    }
  }

  function startNewChat() {
    abortRef.current?.abort();
    setSending(false);
    setActiveId(null);
    setMessages([]);
    setTitle(
      temporary
        ? "Temporary chat"
        : activeProject?.name || "Frog AI",
    );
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

  async function patchConversation(
    id: string,
    input: {
      title?: string;
      pinned?: boolean;
      archived?: boolean;
      locked?: boolean;
      projectId?: string | null;
    },
  ) {
    const { conversation } = await apiUpdateFrogConversation(id, input);
    setConversations((prev) => {
      const next = prev.map((c) => (c.id === id ? { ...c, ...conversation } : c));
      const shouldHide =
        (Boolean(conversation.archived) && !showArchived) ||
        (!conversation.archived && showArchived);
      return shouldHide ? next.filter((c) => c.id !== id) : next;
    });
    if (conversation.archived && activeId === id && !showArchived) {
      startNewChat();
    }
    return conversation;
  }

  function chatMenuActions(c: FrogConversationDto): FrogMenuAction[] {
    return [
      {
        id: "pin",
        label: c.pinned ? "Unpin" : "Pin",
        shortcut: "P",
        icon: "📌",
      },
      {
        id: "rename",
        label: "Rename",
        shortcut: "R",
        icon: "✏️",
        disabled: Boolean(c.locked),
      },
      {
        id: "share",
        label: "Share",
        icon: "↗",
      },
      {
        id: "lock",
        label: c.locked ? "Unlock" : "Lock",
        icon: c.locked ? "🔓" : "🔒",
      },
      {
        id: "move",
        label: "Move to project",
        icon: "📁",
        disabled: Boolean(c.locked),
        children: [
          {
            id: "move:none",
            label: "No project",
            icon: "💬",
          },
          ...projects.map((p) => ({
            id: `move:${p.id}`,
            label: p.name,
            icon: p.icon || "📁",
          })),
        ],
      },
      {
        id: "archive",
        label: c.archived ? "Unarchive" : "Archive",
        shortcut: "A",
        icon: "📦",
        disabled: Boolean(c.locked),
      },
      {
        id: "delete",
        label: "Delete",
        icon: "🗑",
        danger: true,
        disabled: Boolean(c.locked),
      },
    ];
  }

  function projectMenuActions(p: FrogProjectDto): FrogMenuAction[] {
    return [
      {
        id: "new-chat",
        label: "New project chat",
        icon: "✎",
      },
      {
        id: "pin",
        label: p.pinned ? "Unpin" : "Pin",
        icon: "📌",
      },
      {
        id: "share",
        label: "Share",
        icon: "↗",
      },
      {
        id: "settings",
        label: "Project settings",
        icon: "⚙",
      },
      {
        id: "delete",
        label: "Delete",
        icon: "🗑",
        danger: true,
      },
    ];
  }

  async function runChatMenuAction(chatId: string, actionId: string) {
    const c = conversations.find((x) => x.id === chatId);
    if (!c) return;
    itemMenu.closeMenu();
    try {
      if (actionId === "pin") {
        await patchConversation(chatId, { pinned: !c.pinned });
      } else if (actionId === "rename") {
        setRenamingId(chatId);
        setRenameDraft(c.title);
      } else if (actionId === "share") {
        const url = `${window.location.origin}/frog?c=${encodeURIComponent(chatId)}`;
        await navigator.clipboard.writeText(url);
        setActionsNote("Chat link copied");
      } else if (actionId === "lock") {
        await patchConversation(chatId, { locked: !c.locked });
      } else if (actionId === "archive") {
        await patchConversation(chatId, { archived: !c.archived });
      } else if (actionId === "delete") {
        if (window.confirm(`Delete “${c.title}”?`)) {
          await handleDelete(chatId);
        }
      } else if (actionId === "move:none") {
        await patchConversation(chatId, { projectId: null });
      } else if (actionId.startsWith("move:")) {
        const projectId = actionId.slice("move:".length);
        await patchConversation(chatId, { projectId });
        setActiveProjectId(projectId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update chat");
    }
  }

  async function runProjectMenuAction(projectId: string, actionId: string) {
    const p = projects.find((x) => x.id === projectId);
    if (!p) return;
    itemMenu.closeMenu();
    try {
      if (actionId === "new-chat") {
        openProject(p);
        const { conversation } = await apiCreateFrogConversation({
          projectId: p.id,
        });
        setConversations((prev) => [conversation, ...prev]);
        setActiveId(conversation.id);
        setTitle(conversation.title);
        setMessages([]);
      } else if (actionId === "pin") {
        await togglePinProject(p);
      } else if (actionId === "share") {
        const url = `${window.location.origin}/frog?project=${encodeURIComponent(p.id)}`;
        await navigator.clipboard.writeText(url);
        setActionsNote("Project link copied");
      } else if (actionId === "settings") {
        openEditProject(p);
      } else if (actionId === "delete") {
        if (window.confirm(`Delete project “${p.name}”? Chats are kept.`)) {
          await handleDeleteProject(p.id);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update project");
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
        try {
          next.push(await fileToFrogAttachment(file));
        } catch (err) {
          setError(err instanceof Error ? err.message : "Could not attach file");
        }
      }
      setFiles((prev) => [...prev, ...next].slice(0, 4));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not attach file");
    }
  }

  async function onComposerPaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    const items = e.clipboardData?.items;
    if (!items?.length) return;

    const imageFiles: File[] = [];
    for (const item of Array.from(items)) {
      if (item.type.startsWith("image/")) {
        const f = item.getAsFile();
        if (f) imageFiles.push(f);
      }
    }
    if (imageFiles.length) {
      e.preventDefault();
      try {
        const next = await Promise.all(
          imageFiles.slice(0, 4).map((f) => clipboardImageToAttachment(f)),
        );
        setFiles((prev) => [...prev, ...next].slice(0, 4));
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not paste image");
      }
      return;
    }

    const plain = e.clipboardData.getData("text/plain");
    if (plain && plain.length > 2500) {
      e.preventDefault();
      try {
        const note = await largeTextToAttachment(plain);
        setFiles((prev) => [...prev, note].slice(0, 4));
        setActionsNote("Long pasted text attached as a note");
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not attach paste");
      }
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
    const expectImage =
      looksLikeImageRequest(opts.message) ||
      Boolean(
        opts.attachments?.some((a) =>
          looksLikeImageRequest(`${a.name} ${a.mimeType}`),
        ),
      );
    const tempAssistant: LocalMessage = {
      id: `local-assistant-${Date.now()}`,
      role: "assistant",
      content: "",
      createdAt: new Date().toISOString(),
      pending: true,
      generatingImage: expectImage,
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
          projectId: activeProjectId,
          message: opts.message,
          attachments,
          temporary,
          regenerate: opts.regenerate,
          editMessageId: opts.editMessageId,
          mode: chatMode,
          modelTier,
          useDiaryContext,
          diaryContext: useDiaryContext ? diaryContext : null,
        },
        {
          signal: ac.signal,
          onMeta: (meta) => {
            if (!temporary) setActiveId(meta.conversationId);
            if (meta.projectId) setActiveProjectId(meta.projectId);
            setTitle(meta.title);
            if (meta.model) setLastModelUsed(meta.model);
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
                const content = stripPartialFrogActions(cur.content + chunk);
                next[aIdx] = {
                  ...cur,
                  content,
                  pending: true,
                  generatingImage:
                    cur.generatingImage && !contentHasEmbeddedImage(content),
                };
              }
              return next;
            });
          },
          onImageGenerating: () => {
            setMessages((prev) => {
              const next = [...prev];
              const aIdx = next.findIndex((m) => m.id === tempAssistant.id);
              if (aIdx >= 0) {
                next[aIdx] = { ...next[aIdx]!, generatingImage: true, pending: true };
              }
              return next;
            });
          },
          onDone: (done) => {
            if (!temporary && !done.temporary) {
              setActiveId(done.conversationId);
            }
            if (done.model) setLastModelUsed(done.model);
            setTitle(done.title);
            setMessages((prev) => {
              const next = [...prev];
              const aIdx = next.findIndex((m) => m.id === tempAssistant.id);
              if (aIdx >= 0) {
                next[aIdx] = { ...done.message, generatingImage: false };
              }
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

  function syncComposerSelection() {
    const el = textareaRef.current;
    if (!el) {
      setComposerSel(null);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    if (end > start) setComposerSel({ start, end });
    else setComposerSel(null);
  }

  async function improveSelectedPrompt() {
    const el = textareaRef.current;
    if (!el || improvingPrompt || sending) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = draft.slice(start, end).trim();
    if (!selected) {
      setError("Select the text you want Frog to improve.");
      return;
    }
    if (!hasApiBaseUrl() || !isLoggedIn()) {
      setError("Sign in with the API configured to use the magic wand.");
      return;
    }
    setImprovingPrompt(true);
    setError(null);
    setPromptTip(null);
    try {
      const result = await apiFrogImprovePrompt({
        text: selected,
        fullDraft: draft,
        mode: chatMode,
      });
      const next =
        draft.slice(0, start) + result.improved + draft.slice(end);
      setDraft(next);
      setComposerSel(null);
      setPromptTip(`🪄 ${result.tip}`);
      window.setTimeout(() => {
        const node = textareaRef.current;
        if (!node) return;
        node.focus();
        const caret = start + result.improved.length;
        node.setSelectionRange(start, caret);
        setComposerSel({ start, end: caret });
      }, 30);
      window.setTimeout(() => setPromptTip(null), 12000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not improve prompt");
    } finally {
      setImprovingPrompt(false);
    }
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage();
    }
  }

  const hasComposerSelection = Boolean(
    composerSel && composerSel.end > composerSel.start,
  );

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
                  const { conversation } = await apiCreateFrogConversation({
                    projectId: activeProjectId,
                  });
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
        ) : (
          <div className="flex flex-col gap-3">
            {pinnedProjects.length > 0 ? (
              <section>
                <p className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wide text-ink-muted">
                  Pinned
                </p>
                <ul className="flex flex-col gap-0.5">
                  {pinnedProjects.map((p) => {
                    const lp = itemMenu.longPressHandlers({
                      kind: "project",
                      id: p.id,
                      actions: () => projectMenuActions(p),
                    });
                    return (
                      <li key={`pin-${p.id}`} className="group relative">
                        <button
                          type="button"
                          onClick={() => {
                            if (lp.didLongPress()) return;
                            openProject(p);
                          }}
                          onPointerDown={lp.onPointerDown}
                          onPointerUp={lp.onPointerUp}
                          onPointerCancel={lp.onPointerCancel}
                          onPointerMove={lp.onPointerMove}
                          onContextMenu={lp.onContextMenu}
                          className={[
                            "flex w-full items-center gap-2 rounded-xl px-2.5 py-2 pr-9 text-left text-sm transition select-none",
                            activeProjectId === p.id
                              ? "bg-lavender text-white"
                              : "hover:bg-white/80",
                          ].join(" ")}
                        >
                          <span aria-hidden>{p.icon || "📁"}</span>
                          <span className="truncate font-semibold">{p.name}</span>
                        </button>
                        <button
                          type="button"
                          className={[
                            "absolute right-1 top-1/2 z-[1] flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg",
                            "opacity-100 sm:opacity-0 sm:group-hover:opacity-100",
                            activeProjectId === p.id
                              ? "text-white hover:bg-white/20"
                              : "text-lavender-deep hover:bg-white",
                          ].join(" ")}
                          aria-label={`More options for ${p.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            const rect = (
                              e.currentTarget as HTMLButtonElement
                            ).getBoundingClientRect();
                            itemMenu.openMenu({
                              kind: "project",
                              id: p.id,
                              clientX: rect.right,
                              clientY: rect.bottom,
                              actions: projectMenuActions(p),
                            });
                          }}
                        >
                          <MoreDotsIcon />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ) : null}

            <section>
              <div className="flex items-center justify-between px-2 pb-1">
                <p className="text-[10px] font-bold uppercase tracking-wide text-ink-muted">
                  Projects
                </p>
                <button
                  type="button"
                  className="text-[10px] font-semibold text-lavender-deep hover:underline"
                  onClick={openCreateProject}
                >
                  + New
                </button>
              </div>
              {projects.length === 0 ? (
                <p className="px-2 py-1 text-[11px] text-ink-muted">
                  Create a project with custom instructions.
                </p>
              ) : (
                <ul className="flex flex-col gap-0.5">
                  {projectListVisible.map((p) => {
                    const lp = itemMenu.longPressHandlers({
                      kind: "project",
                      id: p.id,
                      actions: () => projectMenuActions(p),
                    });
                    return (
                      <li key={p.id} className="group relative">
                        <button
                          type="button"
                          onClick={() => {
                            if (lp.didLongPress()) return;
                            openProject(p);
                          }}
                          onPointerDown={lp.onPointerDown}
                          onPointerUp={lp.onPointerUp}
                          onPointerCancel={lp.onPointerCancel}
                          onPointerMove={lp.onPointerMove}
                          onContextMenu={lp.onContextMenu}
                          className={[
                            "flex w-full items-center gap-2 rounded-xl px-2.5 py-2 pr-9 text-left text-sm transition select-none",
                            activeProjectId === p.id
                              ? "bg-lavender text-white"
                              : "hover:bg-white/80",
                          ].join(" ")}
                        >
                          <span aria-hidden>{p.icon || "📁"}</span>
                          <span className="min-w-0 flex-1 truncate font-semibold">
                            {p.name}
                          </span>
                          {p.pinned ? (
                            <span className="text-[10px] opacity-70" aria-hidden>
                              📌
                            </span>
                          ) : null}
                        </button>
                        <button
                          type="button"
                          className={[
                            "absolute right-1 top-1/2 z-[1] flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg",
                            "opacity-100 sm:opacity-0 sm:group-hover:opacity-100",
                            activeProjectId === p.id
                              ? "text-white hover:bg-white/20"
                              : "text-lavender-deep hover:bg-white",
                          ].join(" ")}
                          aria-label={`More options for ${p.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            const rect = (
                              e.currentTarget as HTMLButtonElement
                            ).getBoundingClientRect();
                            itemMenu.openMenu({
                              kind: "project",
                              id: p.id,
                              clientX: rect.right,
                              clientY: rect.bottom,
                              actions: projectMenuActions(p),
                            });
                          }}
                        >
                          <MoreDotsIcon />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
              {projects.length > 5 ? (
                <button
                  type="button"
                  className="mt-1 px-2 text-[11px] font-semibold text-lavender-deep hover:underline"
                  onClick={() => setProjectsExpanded((v) => !v)}
                >
                  {projectsExpanded ? "Show less" : "Show more"}
                </button>
              ) : null}
            </section>

            <section>
              <div className="flex items-center justify-between gap-2 px-2 pb-1">
                <p className="text-[10px] font-bold uppercase tracking-wide text-ink-muted">
                  {showArchived
                    ? "Archived"
                    : activeProject
                      ? `In ${activeProject.name}`
                      : "Recents"}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    className="text-[10px] font-semibold text-lavender-deep hover:underline"
                    onClick={() => setShowArchived((v) => !v)}
                  >
                    {showArchived ? "Recents" : "Archive"}
                  </button>
                  {activeProject && !showArchived ? (
                    <button
                      type="button"
                      className="text-[10px] font-semibold text-lavender-deep hover:underline"
                      onClick={leaveProject}
                    >
                      All
                    </button>
                  ) : null}
                </div>
              </div>
              {filtered.length === 0 ? (
                <p className="px-2 py-2 text-[11px] text-ink-muted">
                  {showArchived
                    ? "No archived chats."
                    : activeProject
                      ? "No chats in this project yet."
                      : "No chats yet — ask Frog something."}
                </p>
              ) : (
                <ul className="flex flex-col gap-1">
                  {filtered.map((c) => {
                    const lp = itemMenu.longPressHandlers({
                      kind: "chat",
                      id: c.id,
                      actions: () => chatMenuActions(c),
                    });
                    return (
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
                              onClick={() => {
                                if (lp.didLongPress()) return;
                                void openConversation(c.id);
                              }}
                              onPointerDown={lp.onPointerDown}
                              onPointerUp={lp.onPointerUp}
                              onPointerCancel={lp.onPointerCancel}
                              onPointerMove={lp.onPointerMove}
                              onContextMenu={lp.onContextMenu}
                              className={[
                                "w-full rounded-xl px-3 py-2.5 pr-9 text-left transition select-none",
                                activeId === c.id
                                  ? "bg-lavender text-white"
                                  : "hover:bg-white/80",
                              ].join(" ")}
                            >
                              <p className="flex items-center gap-1 truncate text-sm font-semibold">
                                {c.pinned ? (
                                  <span className="shrink-0 text-[10px]" aria-hidden>
                                    📌
                                  </span>
                                ) : null}
                                {c.locked ? (
                                  <span className="shrink-0 text-[10px]" aria-hidden>
                                    🔒
                                  </span>
                                ) : null}
                                <span className="truncate">{c.title}</span>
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
                              className={[
                                "absolute right-1 top-1.5 z-[1] flex h-7 w-7 items-center justify-center rounded-lg",
                                "opacity-100 sm:opacity-0 sm:group-hover:opacity-100",
                                activeId === c.id
                                  ? "text-white hover:bg-white/20"
                                  : "text-lavender-deep hover:bg-white",
                              ].join(" ")}
                              aria-label={`More options for ${c.title}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                const rect = (
                                  e.currentTarget as HTMLButtonElement
                                ).getBoundingClientRect();
                                itemMenu.openMenu({
                                  kind: "chat",
                                  id: c.id,
                                  clientX: rect.right,
                                  clientY: rect.bottom,
                                  actions: chatMenuActions(c),
                                });
                              }}
                            >
                              <MoreDotsIcon />
                            </button>
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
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
              {activeProject ? (
                <span className="mr-1.5" aria-hidden>
                  {activeProject.icon || "📁"}
                </span>
              ) : null}
              {activeProject && empty ? activeProject.name : title}
              {temporary ? " · temporary" : ""}
            </p>
            <p className="text-[11px] text-ink-muted">
              {activeProject
                ? `Project · ${MODES.find((m) => m.id === chatMode)?.label}`
                : `Frog AI · ${MODES.find((m) => m.id === chatMode)?.label}`}
              {useDiaryContext ? " · diary on" : ""}
              {activeProject?.instructions ? " · instructions on" : ""}
            </p>
          </div>
          {activeProject ? (
            <button
              type="button"
              className="rounded-xl px-2.5 py-2 text-[11px] font-semibold text-lavender-deep hover:bg-lavender-soft/70"
              title="Project instructions"
              onClick={() => openEditProject(activeProject)}
            >
              Instructions
            </button>
          ) : null}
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
                setTitle(
                  on
                    ? "Temporary chat"
                    : activeProject?.name || "Frog AI",
                );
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

        <div className="shrink-0 border-b border-lavender-soft/40 px-3 py-2 sm:px-4">
          <FrogMemoryPanel />
        </div>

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
                {activeProject
                  ? `${activeProject.icon || "📁"} ${activeProject.name}`
                  : "Frog AI"}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                {activeProject?.instructions
                  ? "Chatting with this project’s custom instructions."
                  : "ChatGPT-style help — projects, custom instructions, attach notes, and tomorrow’s plan."}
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
                    m.content || m.generatingImage ? (
                      <>
                        {m.content ? (
                          <FrogMarkdown content={m.content} />
                        ) : m.generatingImage ? (
                          <p className="text-sm leading-relaxed text-ink-muted">
                            Drawing that for you…
                          </p>
                        ) : null}
                        {m.pending &&
                        m.generatingImage &&
                        !contentHasEmbeddedImage(m.content) ? (
                          <FrogImageGenerating active />
                        ) : null}
                        {m.pending && !m.generatingImage ? (
                          <span className="mt-1 inline-block h-3 w-1 animate-pulse bg-lavender-mid align-middle" />
                        ) : null}
                        {!m.pending ? (
                          <div className="mt-2 flex flex-wrap items-center gap-2">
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
                            {lastAssistant?.id === m.id && lastModelUsed ? (
                              <span className="text-[10px] font-semibold text-ink-muted">
                                {lastModelUsed.requested === "auto" ? "Auto → " : ""}
                                {lastModelUsed.family} {lastModelUsed.label} ·{" "}
                                {lastModelUsed.costLabel}
                              </span>
                            ) : null}
                          </div>
                        ) : null}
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

        {promptTip ? (
          <p
            role="status"
            className="shrink-0 border-t border-lavender-soft/70 bg-lavender-soft/50 px-4 py-2 text-center text-xs font-medium leading-snug text-lavender-deep"
          >
            {promptTip}
          </p>
        ) : null}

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

          <div className="relative mx-auto max-w-2xl rounded-[1.35rem] border border-lavender-mid/40 bg-ivory px-2 py-2 shadow-card sm:px-3">
            {hasComposerSelection || improvingPrompt ? (
              <div className="absolute left-1/2 top-0 z-30 flex -translate-x-1/2 -translate-y-[calc(100%+0.4rem)] items-center gap-1 rounded-full border border-lavender-soft/80 bg-white px-1.5 py-1 shadow-soft">
                <button
                  type="button"
                  disabled={improvingPrompt || sending}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => void improveSelectedPrompt()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-lavender px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
                  aria-label="Improve selected prompt with AI"
                  title="Rewrite selection into a stronger prompt"
                >
                  <span aria-hidden>{improvingPrompt ? "…" : "🪄"}</span>
                  {improvingPrompt ? "Improving…" : "Improve prompt"}
                </button>
              </div>
            ) : null}
            <div className="flex items-end gap-2">
              <div className="relative">
                <button
                  type="button"
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-lavender-deep hover:bg-lavender-soft/70"
                  aria-label="Attach"
                  onClick={() => {
                    setModelPickerOpen(false);
                    setPlusOpen((v) => !v);
                  }}
                >
                  +
                </button>
                {plusOpen ? (
                  <div className="absolute bottom-12 left-0 z-10 min-w-[12rem] rounded-2xl border border-lavender-soft bg-white p-2 shadow-soft">
                    <button
                      type="button"
                      className="block w-full rounded-xl px-3 py-2 text-left text-sm hover:bg-lavender-soft/50"
                      onClick={() => fileRef.current?.click()}
                    >
                      Photos & files
                    </button>
                    <button
                      type="button"
                      className="block w-full rounded-xl px-3 py-2 text-left text-sm hover:bg-lavender-soft/50"
                      onClick={() => {
                        setPlusOpen(false);
                        setDraft(
                          "Generate an image of ",
                        );
                        window.setTimeout(() => textareaRef.current?.focus(), 40);
                      }}
                    >
                      Generate image
                    </button>
                    <button
                      type="button"
                      className="block w-full rounded-xl px-3 py-2 text-left text-sm hover:bg-lavender-soft/50"
                      disabled={improvingPrompt || !draft.trim()}
                      onClick={() => {
                        setPlusOpen(false);
                        const el = textareaRef.current;
                        if (!el || !draft.trim()) {
                          setError("Type a prompt first, then use 🪄.");
                          return;
                        }
                        el.focus();
                        el.setSelectionRange(0, draft.length);
                        setComposerSel({ start: 0, end: draft.length });
                        window.setTimeout(() => void improveSelectedPrompt(), 40);
                      }}
                    >
                      🪄 Improve prompt
                    </button>
                    <p className="px-3 pb-1 text-[10px] text-ink-muted">
                      Select text for 🪄 · images, PDF, DOCX, paste
                    </p>
                  </div>
                ) : null}
              </div>
              <input
                ref={fileRef}
                type="file"
                className="hidden"
                accept="image/*,.pdf,.docx,.doc,.txt,.md,.csv,.json,.py,.js,.ts,.tsx,.css,.html,.yml,.yaml,.xml"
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
                onChange={(e) => {
                  setDraft(e.target.value);
                  window.requestAnimationFrame(syncComposerSelection);
                }}
                onKeyDown={onKeyDown}
                onKeyUp={syncComposerSelection}
                onSelect={syncComposerSelection}
                onMouseUp={syncComposerSelection}
                onBlur={() => {
                  // Keep toolbar if improve is mid-flight; otherwise clear after a tick
                  // so the wand click (mousedown preventDefault) still works.
                  window.setTimeout(() => {
                    if (improvingPrompt) return;
                    const el = textareaRef.current;
                    if (!el) {
                      setComposerSel(null);
                      return;
                    }
                    if (el.selectionStart === el.selectionEnd) {
                      setComposerSel(null);
                    }
                  }, 180);
                }}
                onPaste={(e) => void onComposerPaste(e)}
                placeholder="Ask anything — select text for 🪄, or “generate an image…”"
                disabled={sending}
                className="max-h-36 min-h-[2.5rem] flex-1 resize-none bg-transparent py-2 text-sm text-ink outline-none placeholder:text-ink-muted"
              />
            </div>

            <div className="mt-1 flex items-center gap-2 px-1 pb-0.5">
              <div className="relative min-w-0 flex-1" ref={modelPickerRef}>
                {modelPickerOpen ? (
                  <div
                    role="dialog"
                    aria-label="Select model"
                    className="absolute bottom-[calc(100%+0.4rem)] left-0 z-20 w-[min(18rem,calc(100vw-3rem))] rounded-2xl border border-lavender-soft/80 bg-[#2a2438]/95 p-3 text-white shadow-soft backdrop-blur-md"
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center gap-2">
                      <BoltIcon />
                      <p className="min-w-0 flex-1 truncate text-sm font-semibold">
                        {selectedModelInfo.family}{" "}
                        <span className="font-medium text-white/55">
                          {selectedModelInfo.label}
                        </span>
                      </p>
                      <span className="text-[10px] font-bold text-lavender-soft">
                        {selectedModelInfo.costLabel}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-white/55">
                      {selectedModelInfo.blurb}
                      {selectedModelInfo.approxInPerMTok != null ? (
                        <>
                          {" "}
                          · ~$
                          {selectedModelInfo.approxInPerMTok}/
                          {selectedModelInfo.approxOutPerMTok} per 1M tok
                        </>
                      ) : null}
                    </p>
                    <div className="mt-3 px-1">
                      <input
                        type="range"
                        min={0}
                        max={FROG_MODEL_TIERS.length - 1}
                        step={1}
                        value={Math.max(0, modelSliderIndex)}
                        aria-label="Model tier"
                        className="frog-model-slider w-full"
                        style={
                          {
                            "--frog-slider-fill": `${
                              (Math.max(0, modelSliderIndex) /
                                Math.max(1, FROG_MODEL_TIERS.length - 1)) *
                              100
                            }%`,
                          } as React.CSSProperties
                        }
                        onChange={(e) => {
                          const next =
                            FROG_MODEL_TIERS[Number(e.target.value)]?.id ??
                            "auto";
                          chooseModelTier(next);
                        }}
                        onPointerUp={() => {
                          /* keep picker open until outside click */
                        }}
                      />
                      <div className="mt-1 flex justify-between gap-0.5 px-0.5 text-[9px] font-semibold uppercase tracking-wide text-white/40">
                        {FROG_MODEL_TIERS.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            className={[
                              "rounded px-0.5 py-0.5 transition",
                              t.id === modelTier
                                ? "text-lavender-soft"
                                : "hover:text-white/80",
                            ].join(" ")}
                            onClick={() => chooseModelTier(t.id)}
                          >
                            {t.label === "Balanced"
                              ? "Bal"
                              : t.label.slice(0, 3)}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : null}
                <button
                  type="button"
                  className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-lavender-soft/70 bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-lavender-deep hover:bg-white"
                  aria-expanded={modelPickerOpen}
                  aria-label="Select model"
                  title="Select model (Ctrl+Shift+M)"
                  onClick={() => {
                    setPlusOpen(false);
                    setModelPickerOpen((v) => !v);
                  }}
                >
                  <BoltIcon className="text-lavender" />
                  <span className="truncate">
                    {modelTier === "auto"
                      ? lastModelUsed
                        ? `Auto · ${lastModelUsed.family} ${lastModelUsed.label}`
                        : "Select model"
                      : `${selectedModelInfo.family} ${selectedModelInfo.label}`}
                  </span>
                  <kbd className="hidden rounded bg-lavender-soft/70 px-1 py-0.5 text-[9px] font-bold text-lavender-deep sm:inline">
                    ⌃⇧M
                  </kbd>
                </button>
              </div>
              <button
                type="button"
                className={[
                  "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lavender-deep hover:bg-lavender-soft/70",
                  listening
                    ? "bg-action-soft text-action ring-2 ring-action/40"
                    : "",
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
          </div>
          <p className="mt-2 text-center text-[10px] text-ink-muted">
            Enter send · ⌃⇧M model · Auto routes Light→Max · Temp skips history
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

      {projectModal ? (
        <div className="absolute inset-0 z-30 flex items-end justify-center bg-[#1a1424]/45 p-3 sm:items-center">
          <div
            role="dialog"
            aria-label={
              projectModal === "create" ? "New project" : "Edit project"
            }
            className="w-full max-w-md rounded-2xl border border-lavender-soft bg-white p-4 shadow-soft"
          >
            <p className="font-display text-lg text-lavender-deep">
              {projectModal === "create" ? "New project" : "Edit project"}
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              Custom instructions stay attached to every chat in this project.
            </p>
            <label className="mt-4 block text-xs font-semibold text-ink-muted">
              Icon
              <input
                value={projectForm.icon}
                onChange={(e) =>
                  setProjectForm((f) => ({ ...f, icon: e.target.value }))
                }
                maxLength={8}
                className="mt-1 w-full rounded-xl border border-lavender-soft px-3 py-2 text-sm outline-none focus:border-lavender"
                placeholder="📁"
              />
            </label>
            <label className="mt-3 block text-xs font-semibold text-ink-muted">
              Name
              <input
                value={projectForm.name}
                onChange={(e) =>
                  setProjectForm((f) => ({ ...f, name: e.target.value }))
                }
                maxLength={80}
                className="mt-1 w-full rounded-xl border border-lavender-soft px-3 py-2 text-sm outline-none focus:border-lavender"
                placeholder="e.g. HSC Math Sprint"
                autoFocus
              />
            </label>
            <label className="mt-3 block text-xs font-semibold text-ink-muted">
              Instructions
              <textarea
                value={projectForm.instructions}
                onChange={(e) =>
                  setProjectForm((f) => ({
                    ...f,
                    instructions: e.target.value,
                  }))
                }
                rows={5}
                maxLength={8000}
                className="mt-1 w-full resize-y rounded-xl border border-lavender-soft px-3 py-2 text-sm outline-none focus:border-lavender"
                placeholder="How Frog should behave in this project…"
              />
            </label>
            <label className="mt-3 flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink-muted">
              <input
                type="checkbox"
                checked={projectForm.pinned}
                onChange={(e) =>
                  setProjectForm((f) => ({ ...f, pinned: e.target.checked }))
                }
              />
              Pin above chat history
            </label>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button
                variant="primary"
                className="!px-4 !py-2"
                disabled={projectSaving}
                onClick={() => void saveProjectModal()}
              >
                {projectSaving ? "Saving…" : "Save"}
              </Button>
              <Button
                variant="ghost"
                className="!px-4 !py-2"
                disabled={projectSaving}
                onClick={() => setProjectModal(null)}
              >
                Cancel
              </Button>
              {projectModal !== "create" ? (
                <button
                  type="button"
                  className="ml-auto text-xs font-semibold text-danger"
                  disabled={projectSaving}
                  onClick={() => {
                    if (
                      typeof projectModal === "object" &&
                      window.confirm("Delete this project? Chats are kept.")
                    ) {
                      void handleDeleteProject(projectModal.edit.id);
                    }
                  }}
                >
                  Delete
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      <FrogItemMenuPortal
        menu={itemMenu.menu}
        submenu={itemMenu.submenu}
        onClose={itemMenu.closeMenu}
        onOpenSubmenu={itemMenu.setSubmenu}
        onBack={() => itemMenu.setSubmenu(null)}
        onSelect={(actionId) => {
          if (!itemMenu.menu) return;
          if (itemMenu.menu.kind === "chat") {
            void runChatMenuAction(itemMenu.menu.id, actionId);
          } else {
            void runProjectMenuAction(itemMenu.menu.id, actionId);
          }
        }}
      />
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

function BoltIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`h-3.5 w-3.5 shrink-0 ${className}`}
      fill="currentColor"
      aria-hidden
    >
      <path d="M13 2 4 14h7l-1 8 10-14h-7l0-6z" />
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
