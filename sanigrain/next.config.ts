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
  // Cabeceras HTTP de seguridad para todas las rutas (integración de seguridad)
  async headers() {
    const base = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(self), geolocation=(self), microphone=()" },
      { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
    ];
    // CSP solo en producción: el HMR de desarrollo requiere 'unsafe-eval' y websocket propio
    const prod =
      process.env.NODE_ENV === "production"
        ? [
            {
              key: "Content-Security-Policy",
              value:
                "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
            },
          ]
        : [];
    return [{ source: "/(.*)", headers: [...base, ...prod] }];
  },
};

export default nextConfig;
