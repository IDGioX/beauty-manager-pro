import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";

// Disabilita il menu contestuale di Windows (tasto destro)
document.addEventListener('contextmenu', (e) => e.preventDefault());

// Su macOS la barra del titolo è integrata nel menu (tauri.macos.conf.json): serve spazio per i semafori
document.documentElement.classList.toggle('platform-mac', navigator.userAgent.includes('Mac'));
// Nell'app Tauri su macOS la finestra è trasparente con il materiale di sistema dietro (tauri.macos.conf.json)
document.documentElement.classList.toggle('vibrancy', navigator.userAgent.includes('Mac') && '__TAURI_INTERNALS__' in window);

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
