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
  test: { include: ["src/**/*.test.ts"] },
}))
