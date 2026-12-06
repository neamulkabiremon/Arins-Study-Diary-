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
      .replace(/🐸|🎯|☕|🛍️|🗺️/g, "")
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

/**
 * Export a rendered Frog reply (DOM) as a multi-page A4 PDF.
 * Clones the on-screen markdown so tables/headings match what you see.
 */
export async function downloadFrogReplyPdf(opts: {
  element: HTMLElement;
  content: string;
}): Promise<void> {
  const title = frogPdfTitle(opts.content);
  const filename = `${safeFilename(title)}.pdf`;

  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText = [
    "position:fixed",
    "left:-10000px",
    "top:0",
    "width:794px",
    "padding:40px 44px 48px",
    "background:#ffffff",
    "color:#2a2433",
    "font-family:Georgia,'Times New Roman',serif",
    "box-sizing:border-box",
    "z-index:-1",
  ].join(";");

  const brand = document.createElement("div");
  brand.style.cssText =
    "display:flex;align-items:center;justify-content:space-between;margin-bottom:22px;padding-bottom:14px;border-bottom:2px solid #e8dcf3;";
  brand.innerHTML = `
    <div>
      <div style="font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#7d5ba6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">Frog AI · Study Diary</div>
      <div style="margin-top:4px;font-size:20px;font-weight:700;color:#5b3d82;">${escapeHtml(title)}</div>
    </div>
    <div style="font-size:11px;color:#8a7f96;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">${escapeHtml(
      new Date().toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }),
    )}</div>
  `;

  const clone = opts.element.cloneNode(true) as HTMLElement;
  clone.style.cssText =
    "max-width:none;width:100%;color:#2a2433;font-size:14px;line-height:1.55;";
  // Force readable table styles in the PDF capture
  clone.querySelectorAll("table").forEach((t) => {
    (t as HTMLElement).style.width = "100%";
    (t as HTMLElement).style.borderCollapse = "collapse";
    (t as HTMLElement).style.fontSize = "12px";
  });
  clone.querySelectorAll("th, td").forEach((cell) => {
    const el = cell as HTMLElement;
    el.style.border = "1px solid #e8dcf3";
    el.style.padding = "8px 10px";
    el.style.textAlign = "left";
    el.style.verticalAlign = "top";
  });
  clone.querySelectorAll("th").forEach((th) => {
    const el = th as HTMLElement;
    el.style.background = "#f3ebf9";
    el.style.color = "#5b3d82";
  });
  clone.querySelectorAll("pre").forEach((pre) => {
    const el = pre as HTMLElement;
    el.style.background = "#f6f0fa";
    el.style.padding = "12px";
    el.style.borderRadius = "10px";
    el.style.overflow = "hidden";
    el.style.whiteSpace = "pre-wrap";
  });
  // Hide in-bubble copy buttons inside code blocks
  clone.querySelectorAll("button").forEach((b) => b.remove());

  host.appendChild(brand);
  host.appendChild(clone);
  document.body.appendChild(host);

  try {
    const canvas = await html2canvas(host, {
      scale: 2,
      useCORS: true,
      backgroundColor: "#ffffff",
      logging: false,
      windowWidth: 794,
    });

    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "pt",
      format: "a4",
    });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 28;
    const usableWidth = pageWidth - margin * 2;
    const usableHeight = pageHeight - margin * 2;

    const imgWidth = usableWidth;
    const imgHeight = (canvas.height * imgWidth) / canvas.width;
    const pageCanvasHeight = (usableHeight * canvas.width) / imgWidth;

    let y = 0;
    let page = 0;
    while (y < canvas.height) {
      if (page > 0) pdf.addPage();
      const sliceHeight = Math.min(pageCanvasHeight, canvas.height - y);
      const slice = document.createElement("canvas");
      slice.width = canvas.width;
      slice.height = sliceHeight;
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
      const sliceData = slice.toDataURL("image/jpeg", 0.92);
      const slicePdfHeight = (sliceHeight * imgWidth) / canvas.width;
      pdf.addImage(
        sliceData,
        "JPEG",
        margin,
        margin,
        imgWidth,
        slicePdfHeight,
      );
      y += sliceHeight;
      page += 1;
      if (page > 40) break; // safety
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

function escapeHtml(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function copyFrogReply(content: string): Promise<void> {
  const text = cleanMarkdown(content);
  await navigator.clipboard.writeText(text);
}

export async function shareFrogReply(content: string): Promise<"shared" | "copied"> {
  const text = cleanMarkdown(content);
  const title = frogPdfTitle(content);
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ title, text });
      return "shared";
    } catch (err) {
      // User cancelled — don't fall through as error for AbortError
      if (err instanceof Error && err.name === "AbortError") {
        throw err;
      }
    }
  }
  await navigator.clipboard.writeText(text);
  return "copied";
}
