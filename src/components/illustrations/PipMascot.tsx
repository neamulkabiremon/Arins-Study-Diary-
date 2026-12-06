"use client";

/**
 * Pip mascot — SVG hop for tiny UI, GIF for hero moments.
 */
export type PipMood =
  | "happy"
  | "sad"
  | "work"
  | "sleep"
  | "cheer"
  | "wave"
  | "think"
  | "love"
  | "tired";

const PIP_GIF: Record<PipMood, string> = {
  happy: "/mascot/pip-hop.gif",
  sad: "/mascot/pip-cry.gif",
  work: "/mascot/pip-work.gif",
  sleep: "/mascot/pip-sleep.gif",
  cheer: "/mascot/pip-cheer.gif",
  wave: "/mascot/pip-wave.gif",
  think: "/mascot/pip-think.gif",
  love: "/mascot/pip-love.gif",
  tired: "/mascot/pip-tired.gif",
};

export function PipMascot({
  className = "h-24 w-24",
  hopping = true,
}: {
  className?: string;
  hopping?: boolean;
}) {
  return (
    <span
      className={[
        "inline-flex origin-bottom",
        hopping ? "pip-mascot-hop" : "",
        className,
      ].join(" ")}
      aria-hidden
    >
      <svg
        viewBox="0 0 120 120"
        className="h-full w-full"
        xmlns="http://www.w3.org/2000/svg"
      >
        <ellipse cx="60" cy="108" rx="28" ry="6" fill="#5c3d82" opacity="0.12" />
        <ellipse cx="60" cy="68" rx="34" ry="36" fill="#7BC95A" />
        <ellipse cx="60" cy="78" rx="20" ry="18" fill="#C8F0A8" />
        <ellipse cx="60" cy="52" rx="30" ry="26" fill="#9BE06E" />
        <ellipse cx="46" cy="48" rx="12" ry="14" fill="#FFFFFF" />
        <ellipse cx="74" cy="48" rx="12" ry="14" fill="#FFFFFF" />
        <circle cx="48" cy="50" r="5.5" fill="#2A2435" />
        <circle cx="76" cy="50" r="5.5" fill="#2A2435" />
        <circle cx="50" cy="47" r="2" fill="#FFFFFF" />
        <circle cx="78" cy="47" r="2" fill="#FFFFFF" />
        <path
          d="M48 66c4 6 20 6 24 0"
          stroke="#2A2435"
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
        />
        <ellipse cx="36" cy="62" rx="5" ry="3.5" fill="#F0B7D0" opacity="0.7" />
        <ellipse cx="84" cy="62" rx="5" ry="3.5" fill="#F0B7D0" opacity="0.7" />
        <ellipse cx="44" cy="100" rx="12" ry="7" fill="#E89B3C" />
        <ellipse cx="76" cy="100" rx="12" ry="7" fill="#E89B3C" />
      </svg>
    </span>
  );
}

/** Animated Pip GIF — pick mood for the moment. */
export function PipMascotGif({
  className = "h-28 w-28 object-contain",
  size = "md",
  mood = "happy",
}: {
  className?: string;
  size?: "sm" | "md" | "lg";
  mood?: PipMood;
}) {
  const dim =
    size === "sm" ? "h-11 w-11" : size === "lg" ? "h-32 w-32" : "h-28 w-28";
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={PIP_GIF[mood] || PIP_GIF.happy}
      alt=""
      width={size === "sm" ? 44 : size === "lg" ? 128 : 112}
      height={size === "sm" ? 44 : size === "lg" ? 128 : 112}
      className={[dim, "object-contain", className].join(" ")}
      decoding="async"
    />
  );
}
