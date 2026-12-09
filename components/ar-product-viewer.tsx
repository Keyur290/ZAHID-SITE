"use client";

import { useEffect, useState } from "react";

const ModelViewer = "model-viewer" as React.ElementType;

const MODEL_VIEWER_SCRIPT = "https://ajax.googleapis.com/ajax/libs/model-viewer/4.0.0/model-viewer.min.js";
export default function ArProductViewer({ src, iosSrc, alt }: { src: string; iosSrc?: string | null; alt: string }) {
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState("");
  useEffect(() => {
    if (customElements.get("model-viewer")) { setReady(true); return; }
    const existing = document.querySelector<HTMLScriptElement>("script[data-valvtech-model-viewer]");
    const script = existing || document.createElement("script");
    const loaded = () => setReady(Boolean(customElements.get("model-viewer")));
    script.addEventListener("load", loaded);
    if (!existing) {
      script.type = "module";
      script.src = MODEL_VIEWER_SCRIPT;
      script.dataset.valvtechModelViewer = "true";
      script.onerror = () => setStatus("3D viewer library did not load. Check your internet connection and retry.");
      document.head.appendChild(script);
    }
    return () => script.removeEventListener("load", loaded);
  }, []);
  useEffect(() => {
    const element = document.querySelector("model-viewer");
    if (!element) return;
    const onArStatus = (event: Event) => {
      const detail = (event as CustomEvent<{ status?: string }>).detail;
      if (detail?.status === "failed") setStatus("AR is unavailable on this device/browser. Try Safari on iPhone, Chrome on Android, or the interactive 3D viewer.");
      else if (detail?.status === "session-started") setStatus("");
    };
    element.addEventListener("ar-status", onArStatus);
    return () => element.removeEventListener("ar-status", onArStatus);
  }, [ready, src]);
  if (!ready) return <div className="vt-model-loading" role="status">{status || "Loading interactive 3D viewer…"}</div>;
  return <div className="vt-ar-viewer-wrap">
    <ModelViewer src={src} ios-src={iosSrc || undefined} alt={alt} ar ar-modes="webxr scene-viewer quick-look" ar-scale="fixed" camera-controls touch-action="pan-y" shadow-intensity="1" exposure="1" style={{ width: "100%", height: "100%", minHeight: 320, background: "#f6f7f8" }}>
      <button slot="ar-button" className="vt-ar-launch">View in your space</button>
    </ModelViewer>
    {status && <p className="vt-ar-status" role="status">{status}</p>}
  </div>;
}
