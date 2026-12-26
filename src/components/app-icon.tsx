import { ImageResponse } from "next/og";

export function renderAppIcon(size: { width: number; height: number }) {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#4b5548",
          color: "#ffffff",
          fontSize: size.width * 0.5,
          fontWeight: 700,
        }}
      >
        Uf
      </div>
    ),
    size
  );
}
