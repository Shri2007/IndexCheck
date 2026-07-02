import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import "./index.css";

// Apply the saved high-contrast preference before first paint, so there is no
// flash. This is the only thing we persist, and it holds no personal data.
try {
  if (localStorage.getItem("ic-contrast") === "on") {
    document.documentElement.classList.add("hc");
  }
} catch {
  /* localStorage unavailable (private mode): fall back to system setting */
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
