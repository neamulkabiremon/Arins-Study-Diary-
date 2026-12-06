import html2canvas from "html2canvas";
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
    return m[1]
      .replace(/[*_`#]/g, "")
      .replace(
        /[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu,
        "",
      )
      .trim()
      .slice(0, 80);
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

function escapeHtml(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function inlineFormat(text: string): string {
  return escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, "<strong style=\"font-weight:700;color:#2a2433\">$1</strong>")
    .replace(/\*(.+?)\*/g, "<em style=\"font-style:italic;color:#4a4254\">$1</em>")
    .replace(
      /`([^`]+)`/g,
      "<code style=\"font-family:ui-monospace,Menlo,monospace;font-size:12px;background:#f3ebf9;color:#5b3d82;padding:1px 6px;border-radius:6px\">$1</code>",
    );
}

const S = {
  h1: "margin:18px 0 10px;font-size:22px;line-height:1.3;color:#5b3d82;font-family:Georgia,'Times New Roman',serif;font-weight:700",
  h2: "margin:18px 0 8px;font-size:17px;line-height:1.35;color:#5b3d82;font-family:Georgia,'Times New Roman',serif;font-weight:700",
  h3: "margin:14px 0 6px;font-size:15px;line-height:1.35;color:#2a2433;font-weight:700",
  p: "margin:0 0 10px;color:#2a2433;font-size:14px;line-height:1.55",
  ul: "margin:0 0 12px;padding-left:22px;color:#2a2433",
  ol: "margin:0 0 12px;padding-left:22px;color:#2a2433",
  li: "margin:0 0 4px;line-height:1.5",
  pre: "margin:0 0 14px;padding:12px 14px;background:#f6f0fa;border-radius:12px;overflow:hidden;white-space:pre-wrap;color:#2a2433;font-size:12.5px",
  bq: "margin:0 0 14px;padding:10px 14px;border-left:3px solid #c4a0e8;background:#f3ebf9;border-radius:0 12px 12px 0;color:#6b5f7a",
  hr: "border:0;border-top:1px solid #e8dcf3;margin:16px 0",
  wrap: "margin:0 0 16px;border:1px solid #e8dcf3;border-radius:14px;overflow:hidden",
  table: "width:100%;border-collapse:collapse;font-size:12.5px",
  th: "text-align:left;padding:10px 12px;color:#5b3d82;font-weight:700;border-bottom:1px solid #e8dcf3;background:#f3ebf9",
  td: "text-align:left;padding:9px 12px;vertical-align:top;border-bottom:1px solid #efe6f7;color:#2a2433",
  tdAlt: "text-align:left;padding:9px 12px;vertical-align:top;border-bottom:1px solid #efe6f7;color:#2a2433;background:#fbf8fd",
};

/** Markdown → hex-only inline-styled HTML (html2canvas-safe, matches Frog look). */
function markdownToPdfHtml(md: string): string {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let i = 0;
  let inCode = false;
  let codeBuf: string[] = [];
  let listType: "ul" | "ol" | null = null;

  const closeList = () => {
    if (listType) {
      out.push(`</${listType}>`);
      listType = null;
    }
  };

  while (i < lines.length) {
    const line = lines[i] ?? "";

    if (line.startsWith("```")) {
      if (inCode) {
        out.push(
          `<pre style="${S.pre}"><code>${escapeHtml(codeBuf.join("\n"))}</code></pre>`,
        );
        codeBuf = [];
        inCode = false;
      } else {
        closeList();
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
      closeList();
      const rows: string[][] = [];
      while (i < lines.length && (lines[i] ?? "").includes("|")) {
        const raw = (lines[i] ?? "").trim();
        if (/^\|?[\s-:|]+\|?$/.test(raw)) {
          i += 1;
          continue;
        }
        const cells = raw
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim());
        rows.push(cells);
        i += 1;
      }
      if (rows.length) {
        const [header, ...body] = rows;
        out.push(`<div style="${S.wrap}"><table style="${S.table}">`);
        if (header) {
          out.push(
            `<thead><tr>${header
              .map((c) => `<th style="${S.th}">${inlineFormat(c)}</th>`)
              .join("")}</tr></thead>`,
          );
        }
        out.push("<tbody>");
        body.forEach((row, idx) => {
          const td = idx % 2 === 1 ? S.tdAlt : S.td;
          out.push(
            `<tr>${row.map((c) => `<td style="${td}">${inlineFormat(c)}</td>`).join("")}</tr>`,
          );
        });
        out.push("</tbody></table></div>");
      }
      continue;
    }

    if (/^---+$/.test(line.trim()) || /^\*\*\*+$/.test(line.trim())) {
      closeList();
      out.push(`<hr style="${S.hr}"/>`);
      i += 1;
      continue;
    }

    const h = /^(#{1,3})\s+(.+)$/.exec(line);
    if (h) {
      closeList();
      const level = h[1]!.length as 1 | 2 | 3;
      const style = level === 1 ? S.h1 : level === 2 ? S.h2 : S.h3;
      out.push(`<h${level} style="${style}">${inlineFormat(h[2]!)}</h${level}>`);
      i += 1;
      continue;
    }

    if (/^>\s?/.test(line)) {
      closeList();
      const quote: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i] ?? "")) {
        quote.push((lines[i] ?? "").replace(/^>\s?/, ""));
        i += 1;
      }
      out.push(
        `<blockquote style="${S.bq}">${quote
          .map((q) => `<p style="margin:0 0 6px">${inlineFormat(q)}</p>`)
          .join("")}</blockquote>`,
      );
      continue;
    }

    const ul = /^[-*]\s+(.+)$/.exec(line);
    if (ul) {
      if (listType !== "ul") {
        closeList();
        listType = "ul";
        out.push(`<ul style="${S.ul}">`);
      }
      out.push(`<li style="${S.li}">${inlineFormat(ul[1]!)}</li>`);
      i += 1;
      continue;
    }

    const ol = /^\d+\.\s+(.+)$/.exec(line);
    if (ol) {
      if (listType !== "ol") {
        closeList();
        listType = "ol";
        out.push(`<ol style="${S.ol}">`);
      }
      out.push(`<li style="${S.li}">${inlineFormat(ol[1]!)}</li>`);
      i += 1;
      continue;
    }

    if (!line.trim()) {
      closeList();
      i += 1;
      continue;
    }

    closeList();
    out.push(`<p style="${S.p}">${inlineFormat(line)}</p>`);
    i += 1;
  }
  closeList();
  if (inCode && codeBuf.length) {
    out.push(
      `<pre style="${S.pre}"><code>${escapeHtml(codeBuf.join("\n"))}</code></pre>`,
    );
  }
  return out.join("\n");
}

/**
 * Export a Frog reply as a multi-page A4 PDF that mirrors the lesson design.
 */
export async function downloadFrogReplyPdf(opts: {
  element?: HTMLElement | null;
  content: string;
}): Promise<void> {
  const md = cleanMarkdown(opts.content);
  if (!md) throw new Error("Nothing to export");

  const title = frogPdfTitle(opts.content);
  const filename = `${safeFilename(title)}.pdf`;
  const bodyHtml = markdownToPdfHtml(md);

  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText = [
    "position:fixed",
    "left:0",
    "top:0",
    "width:794px",
    "padding:36px 40px 44px",
    "background:#ffffff",
    "color:#2a2433",
    "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif",
    "font-size:14px",
    "line-height:1.55",
    "opacity:0.01",
    "pointer-events:none",
    "z-index:2147483646",
    "box-sizing:border-box",
  ].join(";");

  host.innerHTML = `
    <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:16px;margin-bottom:22px;padding-bottom:14px;border-bottom:2px solid #e8dcf3">
      <div>
        <div style="font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#7d5ba6">Frog AI · Study Diary</div>
        <div style="margin-top:6px;font-size:22px;font-weight:700;color:#5b3d82;font-family:Georgia,'Times New Roman',serif;line-height:1.25">${escapeHtml(title)}</div>
      </div>
      <div style="font-size:11px;color:#8a7f96;white-space:nowrap">${escapeHtml(
        new Date().toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
          year: "numeric",
        }),
      )}</div>
    </div>
    ${bodyHtml}
  `;

  document.body.appendChild(host);
  await new Promise<void>((r) => requestAnimationFrame(() => r()));
  await new Promise<void>((r) => setTimeout(r, 50));

  try {
    const canvas = await html2canvas(host, {
      scale: 2,
      useCORS: true,
      allowTaint: true,
      backgroundColor: "#ffffff",
      logging: false,
      width: 794,
      windowWidth: 794,
      scrollX: -window.scrollX,
      scrollY: -window.scrollY,
      foreignObjectRendering: false,
    });

    if (!canvas.width || !canvas.height) {
      throw new Error("PDF capture was empty");
    }

    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "pt",
      format: "a4",
      compress: true,
    });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 24;
    const usableWidth = pageWidth - margin * 2;
    const usableHeight = pageHeight - margin * 2;
    const imgWidth = usableWidth;
    const pageCanvasHeight = Math.floor(
      (usableHeight * canvas.width) / imgWidth,
    );

    let y = 0;
    let page = 0;
    while (y < canvas.height) {
      if (page > 0) pdf.addPage();
      const sliceHeight = Math.min(pageCanvasHeight, canvas.height - y);
      const slice = document.createElement("canvas");
      slice.width = canvas.width;
      slice.height = Math.max(1, Math.ceil(sliceHeight));
      const ctx = slice.getContext("2d");
      if (!ctx) throw new Error("Could not create PDF canvas");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, slice.width, slice.height);
      ctx.drawImage(
        canvas,
        0,
        y,
        canvas.width,
        sliceHeight,
        0,
        0,
        canvas.width,
        sliceHeight,
      );
      const sliceData = slice.toDataURL("image/jpeg", 0.93);
      const slicePdfHeight = (sliceHeight * imgWidth) / canvas.width;
      pdf.addImage(sliceData, "JPEG", margin, margin, imgWidth, slicePdfHeight);
      y += sliceHeight;
      page += 1;
      if (page > 50) break;
    }

    pdf.setProperties({
      title,
      subject: "Exported from Frog AI · Arin's Study Diary",
      creator: "Arin's Study Diary",
    });
    pdf.save(filename);
  } finally {
    host.remove();
  }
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
