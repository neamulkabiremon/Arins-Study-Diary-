import { useId } from "react";
import Image from "next/image";
export const faces = ["Professor Frogo", "Claire", "Voice only"];
export function Stage({
  face,
  state,
  level = 0,
}: {
  face: number;
  state: string;
  level?: number;
}) {
  const uid = useId();
  const talking = state === "Speaking",
    listening = state === "Listening";
  return (
    <div className="relative overflow-hidden rounded-3xl bg-[#12383c] mx-auto w-full aspect-video max-h-[39dvh] flex items-center justify-center">
      {face === 1 ? (
        <Image
          src="/claire.png"
          alt="Claire, a fictional AI interviewer"
          fill
          sizes="(max-width: 700px) 100vw, 630px"
          className="object-cover object-[50%_35%]"
        />
      ) : face === 2 ? (
        <div
          className="rounded-full w-24 h-24 bg-gradient-to-br from-teal-100 via-emerald-400 to-indigo-700 shadow-[0_0_50px_#73ffca88]"
          style={{ transform: "scale(" + (1 + level * 0.4) + ")" }}
        />
      ) : (
        <svg
          className="w-full h-full"
          viewBox="0 0 480 270"
          role="img"
          aria-label="Professor Frogo in a navy suit behind a desk"
        >
          <defs>
            <linearGradient id={uid + "office"}>
              <stop stopColor="#9da68c" />
              <stop offset="1" stopColor="#4f6459" />
            </linearGradient>
            <linearGradient id={uid + "lime"} x2="0" y2="1">
              <stop stopColor="#bee878" />
              <stop offset="1" stopColor="#62a849" />
            </linearGradient>
          </defs>
          <path fill={"url(#" + uid + "office)"} d="M0 0H480V270H0Z" />
          <path fill="#e5dbbf" d="M20 0H130V172H20Z" />
          <path stroke="#faf3dd" strokeWidth="6" d="M75 0V172M20 84H130" />
          <path fill="#443b36" d="M363 0H480V221H363Z" />
          {[0, 1, 2].map((r) => (
            <g key={r} transform={"translate(369 " + r * 65 + ")"}>
              {[0, 1, 2, 3, 4, 5, 6].map((i) => (
                <rect
                  key={i}
                  x={i * 16}
                  y={8 + ((i * r) % 3) * 4}
                  width="14"
                  height={48 - ((i * r) % 3) * 4}
                  fill={
                    ["#bc8860", "#867955", "#577680", "#985546"][(i + r) % 4]
                  }
                />
              ))}
              <path stroke="#b08354" strokeWidth="5" d="M-6 59H112" />
            </g>
          ))}
          <rect
            x="129"
            y="72"
            width="222"
            height="181"
            rx="40"
            fill="#324441"
          />
          <path
            d="M117 254Q115 168 201 160H279Q365 168 363 254"
            fill="#132644"
          />
          <path d="M180 165L240 260L300 165" fill="#f8f3df" />
          <path
            fill="#ad4c42"
            d="M220 175L235 194L225 240H255L245 194L260 175Z"
          />
          <path
            fill="#284064"
            d="M184 158L151 188L181 194L164 208L232 251ZM296 158L329 188L299 194L316 208L248 251Z"
          />
          <g className={listening ? "nod" : ""}>
            <path
              fill={"url(#" + uid + "lime)"}
              stroke="#345837"
              strokeWidth="3"
              d="M140 105Q127 87 146 62C144 9 211 7 225 44H255C269 7 336 9 334 62Q353 87 340 105C365 204 115 204 140 105"
            />
            <ellipse cx="240" cy="134" rx="77" ry="36" fill="#dfefa4" />
            {[184, 296].map((x) => (
              <g key={x}>
                <circle cx={x} cy="77" r="34" fill="#fffced" />
                <g className="blink">
                  <circle cx={x} cy="78" r="19" fill="#182c30" />
                  <circle cx={x - 6} cy="70" r="6" fill="white" />
                </g>
                <circle
                  cx={x}
                  cy="79"
                  r="41"
                  fill="none"
                  stroke="#263a44"
                  strokeWidth="5"
                />
              </g>
            ))}
            <path
              d="M225 80Q240 70 255 80"
              fill="none"
              stroke="#263a44"
              strokeWidth="5"
            />
            <path
              d={
                "M198 130Q240 143 282 130Q240 " +
                (151 + (talking ? level * 36 : 0)) +
                " 198 130Z"
              }
              fill="#572938"
              stroke="#472134"
              strokeWidth="2"
            />
          </g>
          <path fill="#be865b" d="M0 235H480V270H0Z" />
          <path fill="#e6dec5" d="M188 240H292L317 257H163Z" />
          <path stroke="#1e3543" strokeWidth="4" d="M275 244L225 252" />
        </svg>
      )}
      <div className="absolute left-3 top-3 bg-black/70 text-white rounded-full px-3 py-1 text-xs">
        {faces[face]} · AI
      </div>
      <div
        className="absolute bottom-3 right-3 bg-black/80 text-white rounded-full px-3 py-1 text-sm flex items-center gap-1"
        role="status"
      >
        {[1, 2, 3, 2, 1].map((n, i) => (
          <span
            key={i}
            className="w-0.5 bg-emerald-300"
            style={{ height: 3 + level * n * 5 }}
          />
        ))}{" "}
        {state}
      </div>
      <style>
        {
          "@media(prefers-reduced-motion:no-preference){.blink{transform-origin:center;transform-box:fill-box;animation:frogblink 5s infinite}.nod{transform-origin:center;animation:frognod 4s infinite}@keyframes frogblink{0%,94%,100%{transform:scaleY(1)}97%{transform:scaleY(.06)}}@keyframes frognod{0%,70%,100%{transform:translateY(0)}80%{transform:translateY(4px)}}}"
        }
      </style>
    </div>
  );
}
