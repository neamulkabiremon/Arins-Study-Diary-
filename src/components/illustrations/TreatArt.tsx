"use client";

import type { RewardChoice } from "@/lib/types";

type TreatId = Extract<
  RewardChoice,
  "chocolate" | "makeup" | "outfit" | "personal_gift"
>;

/** Soft scene illustrations for Arin's treat catalog — CSS motion via globals. */
export function TreatArt({
  id,
  className = "h-28 w-full",
  animate = true,
}: {
  id: TreatId;
  className?: string;
  animate?: boolean;
}) {
  const motion = animate ? "treat-art" : undefined;
  if (id === "chocolate") return <ChocolateArt className={className} motion={motion} />;
  if (id === "makeup") return <MakeupArt className={className} motion={motion} />;
  if (id === "outfit") return <OutfitArt className={className} motion={motion} />;
  return <GiftArt className={className} motion={motion} />;
}

function ChocolateArt({
  className,
  motion,
}: {
  className?: string;
  motion?: string;
}) {
  return (
    <svg
      className={[className, motion].filter(Boolean).join(" ")}
      viewBox="0 0 160 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <rect width="160" height="100" rx="14" fill="#f3e8df" />
      <ellipse cx="80" cy="88" rx="48" ry="6" fill="#d4c4b0" opacity="0.45" />
      {/* bar */}
      <g className="treat-float">
        <rect x="38" y="28" width="84" height="48" rx="8" fill="#6b3a2a" />
        <rect x="42" y="32" width="76" height="40" rx="6" fill="#8b4a32" />
        <path d="M42 45h76M42 58h76M67 32v40M93 32v40" stroke="#5a2e22" strokeWidth="1.4" opacity="0.55" />
        <rect x="48" y="36" width="22" height="14" rx="2" fill="#c9a227" opacity="0.85" />
        <path
          d="M59 40c-1.2-1.4-3.2-.4-3.2 1.2 0 2.2 3.2 4 3.2 4s3.2-1.8 3.2-4c0-1.6-2-2.6-3.2-1.2z"
          fill="#5c3d82"
        />
      </g>
      <g className="treat-sparkle" opacity="0.9">
        <circle cx="28" cy="24" r="2" fill="#c9a227" />
        <circle cx="132" cy="30" r="1.6" fill="#8b6bb5" />
        <circle cx="124" cy="72" r="1.8" fill="#c9a227" />
      </g>
    </svg>
  );
}

function MakeupArt({
  className,
  motion,
}: {
  className?: string;
  motion?: string;
}) {
  return (
    <svg
      className={[className, motion].filter(Boolean).join(" ")}
      viewBox="0 0 160 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <rect width="160" height="100" rx="14" fill="#f6eaf2" />
      <ellipse cx="80" cy="90" rx="50" ry="5" fill="#e8c4d8" opacity="0.5" />
      {/* lipstick */}
      <g className="treat-float">
        <rect x="48" y="48" width="22" height="32" rx="4" fill="#5c3d82" />
        <rect x="50" y="50" width="18" height="10" rx="2" fill="#8b6bb5" />
        <path d="M52 48c4-14 16-14 20 0" fill="#e89ab5" />
        <path d="M56 40c2-4 8-4 10 0" fill="#f2b6c8" />
      </g>
      {/* blush compact */}
      <g className="treat-sway">
        <ellipse cx="110" cy="58" rx="22" ry="22" fill="#fff8f0" stroke="#c9b6de" strokeWidth="2" />
        <circle cx="102" cy="54" r="8" fill="#f0a8bc" opacity="0.9" />
        <circle cx="116" cy="58" r="7" fill="#e89ab5" opacity="0.75" />
        <circle cx="108" cy="66" r="6" fill="#f5c4d0" />
        <path d="M92 48c6-10 24-10 30 0" stroke="#c9b6de" strokeWidth="1.5" fill="none" />
      </g>
      <g className="treat-sparkle">
        <circle cx="36" cy="28" r="1.5" fill="#8b6bb5" />
        <circle cx="140" cy="36" r="2" fill="#c9a227" />
      </g>
    </svg>
  );
}

function OutfitArt({
  className,
  motion,
}: {
  className?: string;
  motion?: string;
}) {
  return (
    <svg
      className={[className, motion].filter(Boolean).join(" ")}
      viewBox="0 0 160 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <rect width="160" height="100" rx="14" fill="#ebe6f5" />
      {/* hanger rail */}
      <line x1="30" y1="22" x2="130" y2="22" stroke="#c9b6de" strokeWidth="2" strokeLinecap="round" />
      <g className="treat-sway">
        <path d="M80 22v8" stroke="#5c3d82" strokeWidth="2" strokeLinecap="round" />
        <path d="M55 34c8-10 42-10 50 0" stroke="#5c3d82" strokeWidth="2" fill="none" strokeLinecap="round" />
        {/* dress */}
        <path
          d="M62 36h36l8 8 10 4-6 6v34H50V54l-6-6 10-4 8-8z"
          fill="#8b6bb5"
        />
        <path d="M62 36h36l-4 48H66l-4-48z" fill="#9b7bb8" opacity="0.9" />
        <circle cx="80" cy="42" r="3" fill="#f8e9bc" />
        <path d="M68 70c6 6 18 6 24 0" stroke="#efe6f7" strokeWidth="1.5" strokeLinecap="round" opacity="0.7" />
      </g>
      <g className="treat-sparkle">
        <circle cx="40" cy="48" r="1.6" fill="#c9a227" />
        <circle cx="124" cy="56" r="1.8" fill="#fff" />
      </g>
    </svg>
  );
}

function GiftArt({
  className,
  motion,
}: {
  className?: string;
  motion?: string;
}) {
  return (
    <svg
      className={[className, motion].filter(Boolean).join(" ")}
      viewBox="0 0 160 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <rect width="160" height="100" rx="14" fill="#eef5ea" />
      <ellipse cx="80" cy="88" rx="42" ry="5" fill="#6a8f5a" opacity="0.2" />
      <g className="treat-float">
        <rect x="48" y="42" width="64" height="42" rx="6" fill="#8b6bb5" />
        <rect x="48" y="42" width="64" height="12" rx="4" fill="#5c3d82" />
        <rect x="74" y="42" width="12" height="42" fill="#c9a227" opacity="0.9" />
        <rect x="48" y="54" width="64" height="8" fill="#c9a227" opacity="0.85" />
        {/* bow */}
        <ellipse cx="68" cy="38" rx="12" ry="8" fill="#e89ab5" className="treat-bow" />
        <ellipse cx="92" cy="38" rx="12" ry="8" fill="#e89ab5" className="treat-bow" />
        <circle cx="80" cy="40" r="5" fill="#c9a227" />
      </g>
      <g className="treat-sparkle">
        <circle cx="34" cy="30" r="2" fill="#c9a227" />
        <circle cx="128" cy="34" r="1.5" fill="#8b6bb5" />
        <circle cx="118" cy="70" r="1.6" fill="#6a8f5a" />
      </g>
    </svg>
  );
}
