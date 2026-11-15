import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "BrickSign · Portal de contratos inmobiliarios",
    short_name: "BrickSign",
    description:
      "Contratos inmobiliarios guiados con normativa del BOE y firma electrónica con evidencia criptográfica.",
    id: "/app",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "any",
    background_color: "#f8f5ef",
    theme_color: "#0e2c3a",
    lang: "es",
    dir: "ltr",
    categories: ["business", "productivity", "legal"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Nuevo contrato", short_name: "Nuevo", url: "/app/contratos/nuevo" },
      { name: "Mis contratos", short_name: "Contratos", url: "/app/contratos" },
      { name: "Legislación BOE", short_name: "BOE", url: "/app/legislacion" },
    ],
  };
}
