/**
 * Pip face for next/og ImageResponse (Satori-safe layout).
 * Palette aligned with Frog.tsx + app theme.
 */

export function PipIconMark({ size = 192 }: { size?: number }) {
  const u = size / 100;

  return (
    <div
      style={{
        width: size,
        height: size,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#faf7f3",
        position: "relative",
      }}
    >
      <div
        style={{
          position: "absolute",
          width: 72 * u,
          height: 72 * u,
          borderRadius: 22 * u,
          background: "linear-gradient(160deg, #efe6f7 0%, #ddd0ec 100%)",
          display: "flex",
        }}
      />

      {/* Head */}
      <div
        style={{
          position: "absolute",
          width: 54 * u,
          height: 48 * u,
          borderRadius: 27 * u,
          background: "#7cb86a",
          top: 28 * u,
          display: "flex",
        }}
      />

      {/* Eyes */}
      <div
        style={{
          position: "absolute",
          width: 22 * u,
          height: 22 * u,
          borderRadius: 11 * u,
          background: "#98d988",
          top: 22 * u,
          left: 26 * u,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            width: 9 * u,
            height: 9 * u,
            borderRadius: 5 * u,
            background: "#2a2435",
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "flex-end",
            paddingTop: 1.5 * u,
            paddingRight: 1.5 * u,
          }}
        >
          <div
            style={{
              width: 3 * u,
              height: 3 * u,
              borderRadius: 2 * u,
              background: "#ffffff",
              display: "flex",
            }}
          />
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          width: 22 * u,
          height: 22 * u,
          borderRadius: 11 * u,
          background: "#98d988",
          top: 22 * u,
          right: 26 * u,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            width: 9 * u,
            height: 9 * u,
            borderRadius: 5 * u,
            background: "#2a2435",
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "flex-end",
            paddingTop: 1.5 * u,
            paddingRight: 1.5 * u,
          }}
        >
          <div
            style={{
              width: 3 * u,
              height: 3 * u,
              borderRadius: 2 * u,
              background: "#ffffff",
              display: "flex",
            }}
          />
        </div>
      </div>

      {/* Soft smile */}
      <div
        style={{
          position: "absolute",
          top: 58 * u,
          display: "flex",
          fontSize: 18 * u,
          color: "#2a2435",
          lineHeight: 1,
          fontWeight: 700,
        }}
      >
        ⌣
      </div>

      {/* Lavender spark — brand link to UI */}
      <div
        style={{
          position: "absolute",
          width: 7 * u,
          height: 7 * u,
          borderRadius: 4 * u,
          background: "#8b6bb5",
          top: 18 * u,
          right: 22 * u,
          display: "flex",
        }}
      />
    </div>
  );
}
