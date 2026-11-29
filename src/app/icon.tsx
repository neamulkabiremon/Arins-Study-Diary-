import { ImageResponse } from "next/og";
import { PipIconMark } from "@/components/brand/PipIconMark";

export const size = { width: 192, height: 192 };
export const contentType = "image/png";

/** App / PWA icon — Pip face (not the old "S" tile). */
export default function Icon() {
  return new ImageResponse(<PipIconMark size={192} />, size);
}
