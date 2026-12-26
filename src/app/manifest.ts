import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "UniFlow",
    short_name: "UniFlow",
    description: "Gom thông báo học tập thành lịch nháp để duyệt nhanh.",
    lang: "vi",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f5f2e9",
    theme_color: "#4b5548",
    icons: [{ src: "/icon", sizes: "512x512", type: "image/png" }],
  };
}
