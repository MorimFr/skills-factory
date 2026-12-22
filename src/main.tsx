import { StrictMode } from "react"
import { createRoot } from "react-dom/client"

import { App } from "./app"
import { hosted, startSync } from "./lib/sync"
import "./index.css"

if (hosted) startSync()

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
