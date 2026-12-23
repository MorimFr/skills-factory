import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { get } from "node:http"
import type { AddressInfo } from "node:net"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, expect, it } from "vitest"

import { fromBackup } from "../src/lib/backup"
import { examplePlan } from "../src/lib/example"
import { createApp } from "./app.ts"

let dir: string
let server: ReturnType<typeof createApp>
let url: string

async function open(hosts: string[] = []) {
  server = createApp({ dataDir: join(dir, "dados"), webDir: join(dir, "web"), hosts })
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok))
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
}
const close = () => new Promise((ok) => { server.close(ok); server.closeAllConnections() })
const send = (method: string, path: string, body: unknown) =>
  fetch(url + path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
const read = () => fetch(`${url}/api/plan`)
const planFile = () => join(dir, "dados", "plano.json")

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "skills-factory-"))
  mkdirSync(join(dir, "dados"))
  mkdirSync(join(dir, "web", "assets"), { recursive: true })
  writeFileSync(join(dir, "web", "index.html"), "<p>tela</p>")
  writeFileSync(join(dir, "web", "assets", "a.js"), "1")
  await open()
})
afterEach(async () => {
  await close()
  rmSync(dir, { recursive: true })
})

it("serve a tela e nada fora dela", async () => {
  expect(await (await fetch(url)).text()).toBe("<p>tela</p>")
  expect((await fetch(`${url}/assets/a.js`)).headers.get("cache-control")).toContain("immutable")
  expect((await fetch(`${url}/..%2fdados%2fplano.json`)).status).toBe(404)
  expect((await fetch(`${url}/dados/plano.json`)).status).toBe(404)
})

it("deixa a tela falar só com o próprio servidor e com o GitHub", async () => {
  const policy = (await fetch(url)).headers.get("content-security-policy")
  expect(policy).toContain("default-src 'self'; connect-src 'self' https://api.github.com https://raw.githubusercontent.com;")
})

it("recusa envio que não seja JSON, como o de um formulário de outro site", async () => {
  const res = await fetch(`${url}/api/plan`, { method: "PUT", headers: { "Content-Type": "text/plain" }, body: "{}" })
  expect(res.status).toBe(415)
})

it("guarda o plano num arquivo que também serve de cópia de segurança", async () => {
  expect(await (await read()).json()).toEqual({ revision: null, plan: null })
  expect((await send("PUT", "/api/plan", { base: null, next: "revisao-1", plan: examplePlan() })).status).toBe(200)
  expect(fromBackup(readFileSync(planFile(), "utf8"))).toEqual(examplePlan())
})

it("não grava por cima do que outro aparelho mudou", async () => {
  await send("PUT", "/api/plan", { base: null, next: "revisao-1", plan: { a: 1 } })
  const late = await send("PUT", "/api/plan", { base: null, next: "revisao-2", plan: { a: 2 } })
  expect(late.status).toBe(409)
  expect(await late.json()).toEqual({ revision: "revisao-1", plan: { a: 1 } })
  expect((await send("PUT", "/api/plan", { base: "revisao-1", next: "revisao-2", plan: { a: 2 } })).status).toBe(200)
})

it("mantém o plano ao reiniciar", async () => {
  await send("PUT", "/api/plan", { base: null, next: "revisao-1", plan: { a: 1 } })
  await close()
  await open()
  expect(await (await read()).json()).toEqual({ revision: "revisao-1", plan: { a: 1 } })
})

it("atende só nos nomes conhecidos", async () => {
  await close()
  await open(["plano.exemplo.com"])
  const as = (host: string) => new Promise<number>((ok) => get(`${url}/api/plan`, { headers: { host } }, (r) => { r.resume(); ok(r.statusCode!) }))
  expect(await (await read()).json()).toEqual({ revision: null, plan: null })
  expect((await send("PUT", "/api/plan", { base: null, next: "revisao-1", plan: {} })).status).toBe(200)
  expect(await as("localhost:8080")).toBe(200)
  expect(await as("[::1]:8080")).toBe(200)
  expect(await as("plano.exemplo.com")).toBe(200)
  expect(await as("site-de-outro.com")).toBe(421)
})

it("não toca num arquivo de plano ilegível", async () => {
  writeFileSync(planFile(), "{quebrado")
  expect((await read()).status).toBe(500)
  expect((await send("PUT", "/api/plan", { base: null, next: "revisao-1", plan: {} })).status).toBe(500)
  expect(readFileSync(planFile(), "utf8")).toBe("{quebrado")
})
