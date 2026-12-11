import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  // GitHub Pages serves this repository under /ruang-23/.
  base: "/ruang-23/",
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: null,
      includeAssets: ["favicon.svg", "apple-touch-icon.svg"],
      manifest: {
        name: "RUANG 23 — Administrasi & Keuangan RT",
        short_name: "RUANG 23",
        description: "Administrasi & Keuangan RT 02 RW 03",
        lang: "id",
        start_url: "/ruang-23/",
        scope: "/ruang-23/",
        display: "standalone",
        orientation: "portrait",
        background_color: "#F8FAFC",
        theme_color: "#172554",
        icons: [
          { src: "/ruang-23/pwa-192.svg", sizes: "192x192", type: "image/svg+xml", purpose: "any" },
          { src: "/ruang-23/pwa-512.svg", sizes: "512x512", type: "image/svg+xml", purpose: "any maskable" }
        ]
      },
      workbox: {
        cleanupOutdatedCaches: true,
        skipWaiting: true,
        clientsClaim: true,
        navigateFallback: "/ruang-23/index.html",
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/[^/]+\.supabase\.co\/(rest\/v1|auth\/v1|storage\/v1|functions\/v1)\//,
            handler: "NetworkOnly"
          }
        ]
      }
    })
  ]
});
