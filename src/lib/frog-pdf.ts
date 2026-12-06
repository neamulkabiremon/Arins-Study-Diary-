import { jsPDF } from "jspdf";

function cleanMarkdown(raw: string): string {
  const start = raw.indexOf("<!--FROG_ACTIONS");
  const withoutPartial = start >= 0 ? raw.slice(0, start) : raw;
  return withoutPartial
    .replace(/<!--FROG_ACTIONS[\s\S]*?FROG_ACTIONS-->/gi, "")
    .trim();
}

/** First markdown heading, or a short fallback. */
export function frogPdfTitle(content: string): string {
  const cleaned = cleanMarkdown(content);
  const m = cleaned.match(/^#{1,3}\s+(.+)$/m);
  if (m?.[1]) {
    return stripFancy(
      m[1]
        .replace(/[*_`#]/g, "")
        .trim()
        .slice(0, 80),
    );
  }
  return "Frog AI lesson";
}

function safeFilename(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "frog-lesson"
  );
}

/** jsPDF core fonts are Latin-1 — drop emoji / exotic symbols. */
function stripFancy(s: string): string {
  return s
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function stripMdInline(s: string): string {
  return stripFancy(
    s
      .replace(/\*\*(.+?)\*\*/g, "$1")
      .replace(/\*(.+?)\*/g, "$1")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1"),
  );
}

type Block =
  | { type: "h1" | "h2" | "h3" | "p" | "quote" | "hr"; text: string }
  | { type: "ul" | "ol"; items: string[] }
  | { type: "table"; rows: string[][] }
  | { type: "code"; text: string };

function parseBlocks(md: string): Block[] {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;
  let inCode = false;
  let codeBuf: string[] = [];

  while (i < lines.length) {
    const line = lines[i] ?? "";

    if (line.startsWith("```")) {
      if (inCode) {
        blocks.push({ type: "code", text: codeBuf.join("\n") });
        codeBuf = [];
        inCode = false;
      } else {
        inCode = true;
      }
      i += 1;
      continue;
    }
    if (inCode) {
      codeBuf.push(line);
      i += 1;
      continue;
    }

    if (
      line.includes("|") &&
      i + 1 < lines.length &&
      /^\s*\|?[\s-:|]+\|?\s*$/.test(lines[i + 1] ?? "")
    ) {
      const rows: string[][] = [];
      while (i < lines.length && (lines[i] ?? "").includes("|")) {
        const raw = (lines[i] ?? "").trim();
        if (/^\|?[\s-:|]+\|?$/.test(raw)) {
          i += 1;
          continue;
        }
        rows.push(
          raw
            .replace(/^\|/, "")
            .replace(/\|$/, "")
            .split("|")
            .map((c) => stripMdInline(c.trim())),
        );
        i += 1;
      }
      if (rows.length) blocks.push({ type: "table", rows });
      continue;
    }

    if (/^---+$/.test(line.trim()) || /^\*\*\*+$/.test(line.trim())) {
      blocks.push({ type: "hr", text: "" });
      i += 1;
      continue;
    }

    const h = /^(#{1,3})\s+(.+)$/.exec(line);
    if (h) {
      const level = h[1]!.length;
      blocks.push({
        type: level === 1 ? "h1" : level === 2 ? "h2" : "h3",
        text: stripMdInline(h[2]!),
      });
      i += 1;
      continue;
    }

    if (/^>\s?/.test(line)) {
      const parts: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i] ?? "")) {
        parts.push(stripMdInline((lines[i] ?? "").replace(/^>\s?/, "")));
        i += 1;
      }
      blocks.push({ type: "quote", text: parts.join(" ") });
      continue;
    }

    if (/^[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i] ?? "")) {
        items.push(stripMdInline((lines[i] ?? "").replace(/^[-*]\s+/, "")));
        i += 1;
      }
      blocks.push({ type: "ul", items });
      continue;
    }

    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i] ?? "")) {
        items.push(stripMdInline((lines[i] ?? "").replace(/^\d+\.\s+/, "")));
        i += 1;
      }
      blocks.push({ type: "ol", items });
      continue;
    }

    if (!line.trim()) {
      i += 1;
      continue;
    }

    const parts: string[] = [stripMdInline(line)];
    i += 1;
    while (
      i < lines.length &&
      (lines[i] ?? "").trim() &&
      !/^(#{1,3}\s|[-*]\s|\d+\.\s|>|```|\|)/.test(lines[i] ?? "")
    ) {
      parts.push(stripMdInline(lines[i]!));
      i += 1;
    }
    blocks.push({ type: "p", text: parts.join(" ") });
  }

  if (inCode && codeBuf.length) {
    blocks.push({ type: "code", text: codeBuf.join("\n") });
  }
  return blocks;
}

const COLORS = {
  ink: [42, 36, 51] as [number, number, number],
  lavenderDeep: [91, 61, 130] as [number, number, number],
  lavender: [125, 91, 166] as [number, number, number],
  muted: [107, 95, 122] as [number, number, number],
  border: [232, 220, 243] as [number, number, number],
  soft: [243, 235, 249] as [number, number, number],
  zebra: [251, 248, 253] as [number, number, number],
};

/**
 * Reliable PDF export — draws with jsPDF (no html2canvas blank pages).
 */
export async function downloadFrogReplyPdf(opts: {
  element?: HTMLElement | null;
  content: string;
}): Promise<void> {
  const md = cleanMarkdown(opts.content);
  if (!md) throw new Error("Nothing to export");

  const title = frogPdfTitle(opts.content);
  const filename = `${safeFilename(title)}.pdf`;
  const blocks = parseBlocks(md);

  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "pt",
    format: "a4",
    compress: true,
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const marginX = 40;
  const marginTop = 44;
  const marginBottom = 44;
  const contentWidth = pageWidth - marginX * 2;
  let y = marginTop;

  const ensure = (need: number) => {
    if (y + need <= pageHeight - marginBottom) return;
    pdf.addPage();
    y = marginTop;
  };

  const writeWrapped = (
    text: string,
    opts: {
      size: number;
      color: [number, number, number];
      style?: "normal" | "bold" | "italic";
      leading?: number;
      indent?: number;
    },
  ) => {
    const style = opts.style ?? "normal";
    pdf.setFont("helvetica", style);
    pdf.setFontSize(opts.size);
    pdf.setTextColor(...opts.color);
    const indent = opts.indent ?? 0;
    const maxW = contentWidth - indent;
    const lines = pdf.splitTextToSize(text || " ", maxW) as string[];
    const leading = opts.leading ?? opts.size * 1.35;
    for (const line of lines) {
      ensure(leading);
      pdf.text(line, marginX + indent, y);
      y += leading;
    }
  };

  // Brand header
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.setTextColor(...COLORS.lavender);
  pdf.text("FROG AI  ·  STUDY DIARY", marginX, y);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.setTextColor(...COLORS.muted);
  const date = new Date().toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  pdf.text(date, pageWidth - marginX, y, { align: "right" });
  y += 18;

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(18);
  pdf.setTextColor(...COLORS.lavenderDeep);
  const titleLines = pdf.splitTextToSize(title, contentWidth) as string[];
  for (const line of titleLines) {
    ensure(22);
    pdf.text(line, marginX, y);
    y += 22;
  }
  y += 6;
  pdf.setDrawColor(...COLORS.border);
  pdf.setLineWidth(1.2);
  pdf.line(marginX, y, pageWidth - marginX, y);
  y += 18;

  for (const block of blocks) {
    if (block.type === "hr") {
      ensure(16);
      pdf.setDrawColor(...COLORS.border);
      pdf.setLineWidth(0.8);
      pdf.line(marginX, y, pageWidth - marginX, y);
      y += 16;
      continue;
    }

    if (block.type === "h1") {
      y += 6;
      writeWrapped(block.text, {
        size: 16,
        color: COLORS.lavenderDeep,
        style: "bold",
        leading: 20,
      });
      y += 4;
      continue;
    }
    if (block.type === "h2") {
      y += 6;
      writeWrapped(block.text, {
        size: 13.5,
        color: COLORS.lavenderDeep,
        style: "bold",
        leading: 18,
      });
      y += 3;
      continue;
    }
    if (block.type === "h3") {
      y += 4;
      writeWrapped(block.text, {
        size: 12,
        color: COLORS.ink,
        style: "bold",
        leading: 16,
      });
      y += 2;
      continue;
    }

    if (block.type === "p") {
      writeWrapped(block.text, {
        size: 11,
        color: COLORS.ink,
        leading: 15,
      });
      y += 6;
      continue;
    }

    if (block.type === "quote") {
      ensure(24);
      const startY = y - 10;
      writeWrapped(block.text, {
        size: 10.5,
        color: COLORS.muted,
        style: "italic",
        leading: 14.5,
        indent: 12,
      });
      pdf.setDrawColor(...COLORS.lavender);
      pdf.setLineWidth(2.5);
      pdf.line(marginX, startY, marginX, y - 4);
      y += 8;
      continue;
    }

    if (block.type === "ul" || block.type === "ol") {
      block.items.forEach((item, idx) => {
        const bullet = block.type === "ol" ? `${idx + 1}.` : "•";
        ensure(16);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(11);
        pdf.setTextColor(...COLORS.ink);
        pdf.text(bullet, marginX, y);
        const lines = pdf.splitTextToSize(item, contentWidth - 18) as string[];
        lines.forEach((line, li) => {
          if (li > 0) ensure(15);
          pdf.text(line, marginX + 16, y);
          y += 15;
        });
      });
      y += 6;
      continue;
    }

    if (block.type === "code") {
      const lines = block.text.split("\n");
      const boxH = Math.max(28, lines.length * 13 + 16);
      ensure(boxH + 8);
      pdf.setFillColor(...COLORS.soft);
      pdf.roundedRect(marginX, y - 10, contentWidth, boxH, 6, 6, "F");
      pdf.setFont("courier", "normal");
      pdf.setFontSize(9.5);
      pdf.setTextColor(...COLORS.ink);
      let cy = y + 2;
      for (const raw of lines) {
        const wrapped = pdf.splitTextToSize(
          stripFancy(raw) || " ",
          contentWidth - 16,
        ) as string[];
        for (const w of wrapped) {
          pdf.text(w, marginX + 8, cy);
          cy += 12;
        }
      }
      y = cy + 10;
      continue;
    }

    if (block.type === "table") {
      const cols = Math.max(...block.rows.map((r) => r.length), 1);
      const colW = contentWidth / cols;
      const pad = 6;
      const fontSize = cols >= 5 ? 8.5 : 9.5;

      block.rows.forEach((row, rowIdx) => {
        // Measure row height
        pdf.setFont("helvetica", rowIdx === 0 ? "bold" : "normal");
        pdf.setFontSize(fontSize);
        const cellLines = Array.from({ length: cols }, (_, c) => {
          const cell = row[c] ?? "";
          return pdf.splitTextToSize(cell || " ", colW - pad * 2) as string[];
        });
        const maxLines = Math.max(...cellLines.map((l) => l.length), 1);
        const rowH = maxLines * (fontSize + 3) + pad * 2;
        ensure(rowH + 2);

        // Background
        if (rowIdx === 0) {
          pdf.setFillColor(...COLORS.soft);
          pdf.rect(marginX, y - 10, contentWidth, rowH, "F");
        } else if (rowIdx % 2 === 0) {
          pdf.setFillColor(...COLORS.zebra);
          pdf.rect(marginX, y - 10, contentWidth, rowH, "F");
        }

        // Border
        pdf.setDrawColor(...COLORS.border);
        pdf.setLineWidth(0.6);
        pdf.rect(marginX, y - 10, contentWidth, rowH, "S");
        for (let c = 1; c < cols; c++) {
          const x = marginX + colW * c;
          pdf.line(x, y - 10, x, y - 10 + rowH);
        }

        pdf.setTextColor(
          ...(rowIdx === 0 ? COLORS.lavenderDeep : COLORS.ink),
        );
        for (let c = 0; c < cols; c++) {
          const lines = cellLines[c] ?? [" "];
          let ty = y;
          for (const line of lines) {
            pdf.text(line, marginX + colW * c + pad, ty);
            ty += fontSize + 3;
          }
        }
        y += rowH;
      });
      y += 10;
    }
  }

  // Footer page numbers
  const total = pdf.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    pdf.setPage(p);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(...COLORS.muted);
    pdf.text(
      `Page ${p} of ${total}  ·  Arin's Study Diary`,
      pageWidth / 2,
      pageHeight - 22,
      { align: "center" },
    );
  }

  pdf.setProperties({
    title,
    subject: "Exported from Frog AI · Arin's Study Diary",
    creator: "Arin's Study Diary",
  });
  pdf.save(filename);
}

export async function copyFrogReply(content: string): Promise<void> {
  await navigator.clipboard.writeText(cleanMarkdown(content));
}

export async function shareFrogReply(
  content: string,
): Promise<"shared" | "copied"> {
  const text = cleanMarkdown(content);
  const title = frogPdfTitle(content);
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ title, text });
      return "shared";
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") throw err;
    }
  }
  await navigator.clipboard.writeText(text);
  return "copied";
}
