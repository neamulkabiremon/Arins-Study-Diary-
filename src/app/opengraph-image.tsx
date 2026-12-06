import { ImageResponse } from "next/og";
import { PipIconMark } from "@/components/brand/PipIconMark";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Social preview — Pip + product line. */
export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#faf7f3",
          gap: 48,
        }}
      >
        <div
          style={{
            display: "flex",
            borderRadius: 40,
            overflow: "hidden",
            boxShadow: "0 18px 50px rgba(92,61,130,0.12)",
          }}
        >
          <PipIconMark size={280} />
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            maxWidth: 520,
          }}
        >
          <div
            style={{
              fontSize: 64,
              fontWeight: 700,
              color: "#5c3d82",
              lineHeight: 1.1,
            }}
          >
            Frogoday
          </div>
          <div
            style={{
              marginTop: 16,
              fontSize: 28,
              color: "#6f657c",
              lineHeight: 1.35,
            }}
          >
            Soft daily plans with Pip — one Frog first.
          </div>
        </div>
      </div>
    ),
    size,
  );
}
