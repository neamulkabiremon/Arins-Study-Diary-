"use client";

import { forwardRef, useState } from "react";
import type { Components } from "react-markdown";
import ReactMarkdown, { defaultUrlTransform } from "react-markdown";
import remarkGfm from "remark-gfm";

/** react-markdown blocks data: URLs by default — allow Frog-generated images. */
function frogUrlTransform(url: string) {
  if (/^data:image\/(png|jpeg|jpg|gif|webp);base64,/i.test(url)) return url;
  return defaultUrlTransform(url);
}

function CodeBlock({ children }: { children: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="relative my-2.5">
      <button
        type="button"
        className="absolute right-2 top-2 rounded-lg bg-white/90 px-2 py-1 text-[10px] font-semibold text-lavender-deep shadow-card"
        onClick={() => {
          void navigator.clipboard.writeText(children).then(() => {
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1200);
          });
        }}
      >
        {copied ? "Copied" : "Copy"}
      </button>
      <pre className="overflow-x-auto rounded-xl bg-ivory-deep/80 p-3 pt-9">
        <code className="block whitespace-pre font-mono text-[0.8125rem] leading-relaxed text-ink">
          {children}
        </code>
      </pre>
    </div>
  );
}

const components: Components = {
  h1: ({ children }) => (
    <h1 className="mb-2 mt-3 font-display text-xl text-lavender-deep first:mt-0">
      {children}
    </h1>
  ),
  h2: ({ children }) => (
    <h2 className="mb-2 mt-3 font-display text-lg text-lavender-deep first:mt-0">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="mb-1.5 mt-2.5 text-base font-semibold text-ink first:mt-0">
      {children}
    </h3>
  ),
  p: ({ children }) => (
    <p className="mb-2.5 text-[0.9375rem] leading-relaxed text-ink last:mb-0">
      {children}
    </p>
  ),
  ul: ({ children }) => (
    <ul className="mb-2.5 list-disc space-y-1 pl-5 text-[0.9375rem] text-ink last:mb-0">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="mb-2.5 list-decimal space-y-1 pl-5 text-[0.9375rem] text-ink last:mb-0">
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  strong: ({ children }) => (
    <strong className="font-semibold text-ink">{children}</strong>
  ),
  em: ({ children }) => <em className="italic text-ink">{children}</em>,
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="font-medium text-lavender underline underline-offset-2"
    >
      {children}
    </a>
  ),
  blockquote: ({ children }) => (
    <blockquote className="my-2.5 border-l-[3px] border-lavender-mid bg-lavender-soft/40 px-3 py-2 text-ink-muted">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="my-3 border-lavender-soft/80" />,
  table: ({ children }) => (
    <div className="my-3 w-full overflow-x-auto rounded-xl border border-lavender-soft/80">
      <table className="w-full min-w-[16rem] border-collapse text-left text-sm">
        {children}
      </table>
    </div>
  ),
  thead: ({ children }) => (
    <thead className="bg-lavender-soft/70 text-lavender-deep">{children}</thead>
  ),
  th: ({ children }) => (
    <th className="border-b border-lavender-soft/80 px-3 py-2 font-semibold">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="border-b border-lavender-soft/50 px-3 py-2 align-top text-ink">
      {children}
    </td>
  ),
  tr: ({ children }) => <tr className="even:bg-ivory/60">{children}</tr>,
  code: ({ className, children }) => {
    const isBlock = Boolean(className?.includes("language-"));
    const text = String(children).replace(/\n$/, "");
    if (isBlock) return <CodeBlock>{text}</CodeBlock>;
    return (
      <code className="rounded-md bg-lavender-soft/70 px-1.5 py-0.5 font-mono text-[0.8125rem] text-lavender-deep">
        {children}
      </code>
    );
  },
  pre: ({ children }) => <>{children}</>,
  img: ({ src, alt }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt || "Generated image"}
      className="my-3 max-h-[28rem] w-auto max-w-full rounded-2xl border border-lavender-soft/70 shadow-card"
      loading="lazy"
    />
  ),
};

/** Hide incomplete action markers while streaming. */
export function stripPartialFrogActions(raw: string): string {
  const start = raw.indexOf("<!--FROG_ACTIONS");
  if (start >= 0) return raw.slice(0, start).trimEnd();
  return raw;
}

export const FrogMarkdown = forwardRef<HTMLDivElement, { content: string }>(
  function FrogMarkdown({ content }, ref) {
    const cleaned = stripPartialFrogActions(content).replace(
      /<!--FROG_ACTIONS[\s\S]*?FROG_ACTIONS-->/gi,
      "",
    );
    if (!cleaned.trim()) return null;
    return (
      <div ref={ref} className="frog-md max-w-none">
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          urlTransform={frogUrlTransform}
          components={components}
        >
          {cleaned}
        </ReactMarkdown>
      </div>
    );
  },
);
