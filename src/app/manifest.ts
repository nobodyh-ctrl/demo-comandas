import type { MetadataRoute } from "next";
import { LOCAL } from "@/lib/local";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: `Comandas · ${LOCAL.nombre}`,
    short_name: "Comandas",
    description: "Tomá pedidos en el salón y mandalos a cocina al instante.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f6f1e7",
    theme_color: "#f6f1e7",
    lang: "es-AR",
    categories: ["food", "business", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
