import React from "react";
import ReactDOM from "react-dom/client";
import "./shared/theme/tokens.css";
import "./shared/theme/winter.css";
import { App } from "./App";

const pauseSnow = () => document.documentElement.classList.toggle("snow-paused", document.hidden);
document.addEventListener("visibilitychange", pauseSnow);
pauseSnow();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
