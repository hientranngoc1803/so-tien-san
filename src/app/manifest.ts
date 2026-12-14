import type { MetadataRoute } from "next";
import { IS_TEST_ENV } from "@/lib/app-env";

export default function manifest(): MetadataRoute.Manifest {
  const name = IS_TEST_ENV ? "Sổ tiền sân (Test)" : "Sổ tiền sân";
  return {
    id: "/",
    name,
    short_name: IS_TEST_ENV ? "Sân (Test)" : "Sổ tiền sân",
    description: "Vote buổi chơi và xem sổ tiền sân của đội cầu lông",
    lang: "vi",
    start_url: "/?nguon=app",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f6f7f9",
    theme_color: "#1f6feb",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Vote buổi chơi", short_name: "Vote", url: "/vote", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Sổ của tôi", short_name: "Sổ", url: "/", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
