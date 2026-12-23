import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // cacheComponents desactivado: la app es un cotizador dinámico por sesión (cookies + BD en vivo)
  cacheComponents: false,
  // standalone: salida autocontenida para despliegue (ZCode Sites) — no afecta a `next dev`
  output: "standalone",
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
