import { chownSync, existsSync, mkdirSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { createApp } from "./app.ts"

const env = process.env
const dataDir = env.DATA_DIR ?? "dados"
const port = Number(env.PORT ?? 8080)

const hosts = (env.HOSTS ?? "").toLowerCase().split(",").map((h) => h.trim()).filter(Boolean)

mkdirSync(dataDir, { recursive: true })
// O Docker cria a pasta montada como root. Se o container começou como root,
// entrega a pasta ao usuário comum (node, 1000) e deixa de ser root.
if (process.getuid?.() === 0 && env.DROP_ROOT === "1") {
  chownSync(dataDir, 1000, 1000)
  const plan = join(dataDir, "plano.json")
  if (existsSync(plan)) chownSync(plan, 1000, 1000)
  process.setgroups!([])
  process.setgid!(1000)
  process.setuid!(1000)
}

const server = createApp({ dataDir, hosts, webDir: fileURLToPath(new URL("../dist", import.meta.url)) })
server.listen(port, env.HOST ?? "127.0.0.1", () => console.log(`Skills Factory na porta ${port}`))

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    server.close(() => process.exit(0))
    server.closeAllConnections()
  })
}
