import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

if (new URLSearchParams(location.search).has('code') && !location.hash) {
  history.replaceState(null, '', location.pathname + location.search + '#/auth');
}

createRoot(document.getElementById("root")!).render(<App />);
