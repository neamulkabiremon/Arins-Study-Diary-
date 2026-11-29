import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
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
        }}
      >
        <div
          style={{
            width: 120,
            height: 120,
            borderRadius: 32,
            background: "linear-gradient(145deg, #efe6f7 0%, #8b6bb5 100%)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 58,
            color: "#2a2435",
            fontWeight: 700,
          }}
        >
          S
        </div>
      </div>
    ),
    size,
  );
}
