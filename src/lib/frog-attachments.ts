/** Client-side extractors for Frog chat attachments (images, PDF, DOCX, text). */

export type FrogPendingAttachment = {
  id: string;
  name: string;
  kind: "image" | "text";
  mimeType?: string;
  previewUrl?: string;
  data: string;
};

const MAX_FILE_BYTES = 10_000_000;
const MAX_TEXT_CHARS = 80_000;

function truncateText(s: string) {
  if (s.length <= MAX_TEXT_CHARS) return s;
  return `${s.slice(0, MAX_TEXT_CHARS)}\n\n…[truncated]`;
}

async function extractPdfText(file: File): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  // Use CDN worker matching package major version
  pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;
  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data }).promise;
  const parts: string[] = [];
  const maxPages = Math.min(doc.numPages, 40);
  for (let i = 1; i <= maxPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const line = content.items
      .map((it) => ("str" in it ? String(it.str) : ""))
      .join(" ");
    if (line.trim()) parts.push(line);
  }
  if (doc.numPages > maxPages) {
    parts.push(`\n…[${doc.numPages - maxPages} more pages omitted]`);
  }
  return truncateText(parts.join("\n\n").trim() || "(PDF had no extractable text)");
}

async function extractDocxText(file: File): Promise<string> {
  const mammoth = await import("mammoth/mammoth.browser");
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer });
  return truncateText((result.value || "").trim() || "(DOCX was empty)");
}

export function isSupportedFrogFile(file: File): boolean {
  if (file.type.startsWith("image/")) return true;
  if (file.type.startsWith("text/")) return true;
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) return true;
  if (
    file.type ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    /\.docx$/i.test(file.name)
  ) {
    return true;
  }
  if (/\.doc$/i.test(file.name)) return true;
  return /\.(txt|md|csv|json|py|js|ts|tsx|css|html|rs|go|java|c|cpp|rb|php|sql|yml|yaml|xml)$/i.test(
    file.name,
  );
}

export async function fileToFrogAttachment(
  file: File,
): Promise<FrogPendingAttachment> {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error(`${file.name} is too large (max ~10MB).`);
  }
  if (!isSupportedFrogFile(file)) {
    throw new Error(`Unsupported file: ${file.name}`);
  }

  const id = `f-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  if (file.type.startsWith("image/")) {
    const result = await readAsDataUrl(file);
    const base64 = result.includes(",") ? result.split(",")[1]! : result;
    return {
      id,
      name: file.name,
      kind: "image",
      mimeType: file.type || "image/jpeg",
      previewUrl: result.startsWith("data:") ? result : undefined,
      data: base64,
    };
  }

  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
    const text = await extractPdfText(file);
    return {
      id,
      name: file.name,
      kind: "text",
      mimeType: "application/pdf",
      data: `PDF "${file.name}":\n${text}`,
    };
  }

  if (
    file.type ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    /\.docx$/i.test(file.name)
  ) {
    const text = await extractDocxText(file);
    return {
      id,
      name: file.name,
      kind: "text",
      mimeType: file.type || "application/docx",
      data: `DOCX "${file.name}":\n${text}`,
    };
  }

  if (/\.doc$/i.test(file.name)) {
    throw new Error(
      "Old .doc files aren’t supported — save as .docx or PDF and try again.",
    );
  }

  const text = truncateText(await file.text());
  return {
    id,
    name: file.name,
    kind: "text",
    mimeType: file.type || "text/plain",
    data: text,
  };
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.onload = () => resolve(String(reader.result || ""));
    reader.readAsDataURL(file);
  });
}

export async function clipboardImageToAttachment(
  file: File,
): Promise<FrogPendingAttachment> {
  const name =
    file.name && file.name !== "image.png"
      ? file.name
      : `pasted-${Date.now()}.png`;
  return fileToFrogAttachment(
    new File([file], name, { type: file.type || "image/png" }),
  );
}

export async function largeTextToAttachment(
  text: string,
  name = `pasted-note-${Date.now()}.txt`,
): Promise<FrogPendingAttachment> {
  return {
    id: `f-${Date.now()}-note`,
    name,
    kind: "text",
    mimeType: "text/plain",
    data: truncateText(text),
  };
}
