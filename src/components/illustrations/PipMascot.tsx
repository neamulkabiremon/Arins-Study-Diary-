"use client";
import Image from "next/image";

/**
 * Pip mascot — SVG for tiny chrome, GIF for small icons, MP4 for hero moments.
 * Emails keep *-mail.gif (clients rarely play video).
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

const PIP_VIDEO: Record<PipMood, string> = {
  happy: "/mascot/pip-hop.mp4",
  sad: "/mascot/pip-cry.mp4",
  work: "/mascot/pip-work.mp4",
  sleep: "/mascot/pip-sleep.mp4",
  cheer: "/mascot/pip-cheer.mp4",
  wave: "/mascot/pip-wave.mp4",
  think: "/mascot/pip-think.mp4",
  love: "/mascot/pip-love.mp4",
  tired: "/mascot/pip-tired.mp4",
};

const PIP_POSTER: Partial<Record<PipMood, string>> = {
  happy: "/mascot/pip-still.jpg",
  sad: "/mascot/pip-cry-still.jpg",
  work: "/mascot/pip-work-still.jpg",
  sleep: "/mascot/pip-sleep-still.jpg",
  cheer: "/mascot/pip-cheer-still.jpg",
  wave: "/mascot/pip-wave-still.jpg",
  think: "/mascot/pip-think-still.jpg",
  love: "/mascot/pip-love-still.jpg",
  tired: "/mascot/pip-tired-still.jpg",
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

/**
 * Animated Pip — GIF for tiny icons, MP4 for hero / focus (smoother).
 * `media="auto"`: sm → gif, md/lg → video.
 */
export function PipMascotGif({
  className = "h-28 w-28 object-contain",
  size = "md",
  mood = "happy",
  media = "auto",
}: {
  className?: string;
  size?: "sm" | "md" | "lg";
  mood?: PipMood;
  /** auto = gif for sm, video for md/lg */
  media?: "auto" | "gif" | "video";
}) {
  const dim =
    size === "sm" ? "h-11 w-11" : size === "lg" ? "h-32 w-32" : "h-28 w-28";
  const px = size === "sm" ? 44 : size === "lg" ? 128 : 112;
  const useVideo =
    media === "video" || (media === "auto" && size !== "sm");
  const gifSrc = PIP_GIF[mood] || PIP_GIF.happy;
  const videoSrc = PIP_VIDEO[mood] || PIP_VIDEO.happy;
  const poster = PIP_POSTER[mood];

  if (mood==="wave"&&poster)return <Image alt="" src={poster} width={px} height={px} className={dim+" rounded-full object-cover "+className}/>;
  if (useVideo) {
    return (
      <video
        key={videoSrc}
        src={videoSrc}
        poster={poster}
        width={px}
        height={px}
        className={[dim, "object-contain", className].join(" ")}
        autoPlay
        muted
        loop
        playsInline
        preload="metadata"
        aria-hidden
      />
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={gifSrc}
      alt=""
      width={px}
      height={px}
      className={[dim, "object-contain", className].join(" ")}
      decoding="async"
    />
  );
}
