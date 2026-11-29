import { ImageResponse } from "next/og";
import { PipIconMark } from "@/components/brand/PipIconMark";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Apple touch icon — same Pip mark, ivory field. */
export default function AppleIcon() {
  return new ImageResponse(<PipIconMark size={180} />, size);
}
