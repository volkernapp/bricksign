import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

/**
 * BrickSign resolves its "surface" (marketing site, app, superadmin) from the
 * hostname in `proxy.ts`, which stamps `x-bricksign-surface` on the request.
 * These rewrites map every surface onto the internal route subtrees so that
 * both `app.bricksign.es` and the path-based `/app/...` preview keep working.
 */
const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The Cloud preview proxy serves the dev server through this hostname.
  allowedDevOrigins: ["pv-0e580c6a0c85-437792f2-fb8b-4806-a6c7-1e5899f10c54.style.dev"],
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/app/:path*",
          has: [{ type: "header", key: "x-bricksign-surface", value: "app" }],
          destination: "/app/:path*",
        },
        {
          source: "/sadmin/:path*",
          has: [{ type: "header", key: "x-bricksign-surface", value: "sadmin" }],
          destination: "/sadmin/:path*",
        },
        {
          source: "/",
          has: [{ type: "header", key: "x-bricksign-surface", value: "app" }],
          destination: "/app",
        },
        {
          source: "/",
          has: [{ type: "header", key: "x-bricksign-surface", value: "sadmin" }],
          destination: "/sadmin",
        },
        {
          source: "/:path((?!app/|sadmin/|api/|_next/|auth/|legal/|icons/|firmar/|verificar/|entrar|registro|recuperar|salir|offline|manifest).*)",
          has: [{ type: "header", key: "x-bricksign-surface", value: "app" }],
          destination: "/app/:path",
        },
        {
          source: "/:path((?!app/|sadmin/|api/|_next/|auth/|legal/|icons/|firmar/|verificar/|entrar|registro|recuperar|salir|offline|manifest).*)",
          has: [{ type: "header", key: "x-bricksign-surface", value: "sadmin" }],
          destination: "/sadmin/:path",
        },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Cloudflare ya sirve todo por HTTPS; HSTS evita el primer salto en claro.
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
        ],
      },
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

initOpenNextCloudflareForDev({ configPath: "./freebuff.wrangler.jsonc" });

export default nextConfig;
