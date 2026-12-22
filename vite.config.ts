import { fileURLToPath } from "node:url"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { viteSingleFile } from "vite-plugin-singlefile"
import { defineConfig } from "vitest/config"

// `npm run build:single` junta tudo em um único HTML, que abre sem servidor.
export default defineConfig(({ mode }) => ({
  base: "./",
  plugins: [react(), tailwindcss(), ...(mode === "single" ? [viteSingleFile()] : [])],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  build: { outDir: mode === "single" ? "dist-single" : "dist", chunkSizeWarningLimit: 900 },
  // `npm run dev -- --mode server` conversa com o servidor aberto por `npm start`.
  server: { proxy: { "/api": "http://127.0.0.1:8080" } },
  test: { include: ["src/**/*.test.ts", "server/**/*.test.ts"] },
}))
