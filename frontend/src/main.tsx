import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import AdminGate from "./AdminGate";
import App from "./App";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AdminGate>
      <App />
    </AdminGate>
  </StrictMode>,
);
