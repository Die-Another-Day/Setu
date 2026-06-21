import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon.svg"],
      manifest: {
        name: "Setu — Co-traveler Safety Network",
        short_name: "Setu",
        description: "Share your train journey, let family verify you're really on board, and reach a fellow traveler nearby if you go quiet.",
        theme_color: "#101826",
        background_color: "#101826",
        display: "standalone",
        start_url: "/",
        icons: [
          { src: "icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any maskable" },
        ],
      },
    }),
  ],
  server: {
    port: 5173,
  },
});
