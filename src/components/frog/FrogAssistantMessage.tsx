"use client";

import { useRef } from "react";
import { FrogMarkdown } from "@/components/frog/FrogMarkdown";
import { FrogReplyActions } from "@/components/frog/FrogReplyActions";
import {
  contentHasEmbeddedImage,
  FrogImageGenerating,
} from "@/components/frog/FrogImageGenerating";

/** One assistant bubble with interactive Copy / Share / PDF. */
export function FrogAssistantMessage({
  content,
  pending,
  generatingImage,
  showRetry,
  retryDisabled,
  onRetry,
  modelLabel,
}: {
  content: string;
  pending?: boolean;
  generatingImage?: boolean;
  showRetry?: boolean;
  retryDisabled?: boolean;
  onRetry?: () => void;
  modelLabel?: string | null;
}) {
  const mdRef = useRef<HTMLDivElement>(null);

  if (!content && !generatingImage) {
    return <span className="text-sm text-ink-muted">…</span>;
  }

  return (
    <>
      {content ? <FrogMarkdown ref={mdRef} content={content} /> : null}
      {!content && generatingImage ? (
        <p className="text-sm leading-relaxed text-ink-muted">
          Drawing that for you…
        </p>
      ) : null}
      {pending && generatingImage && !contentHasEmbeddedImage(content) ? (
        <FrogImageGenerating active />
      ) : null}
      {pending && !generatingImage ? (
        <span className="mt-1 inline-block h-3 w-1 animate-pulse bg-lavender-mid align-middle" />
      ) : null}
      {!pending && content ? (
        <FrogReplyActions
          content={content}
          contentRef={mdRef}
          showRetry={showRetry}
          retryDisabled={retryDisabled}
          onRetry={onRetry}
          modelLabel={modelLabel}
        />
      ) : null}
    </>
  );
}
