"use client";

import { useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent, type CSSProperties } from "react";
import { Bot, X, Send, Sparkles, ArrowUpRight, GripVertical } from "lucide-react";

type Message = { role: "user" | "assistant"; content: string };
type ValsOnResponse = { reply?: string; error?: string };

const INITIAL_MESSAGE: Message = {
  role: "assistant",
  content: "Welcome to ValvTech. I’m Valson, your industrial valve and flow-control assistant. Tell me about your product, process conditions or enquiry. I’ll help structure the information and identify when engineering review is needed.",
};
const STARTERS = [
  "Explore the valve catalogue",
  "Help me select a valve",
  "What application details are required?",
  "Prepare a product enquiry",
];

export default function ValsonAssistant() {
  const [messages, setMessages] = useState<Message[]>([INITIAL_MESSAGE]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [floatingPosition, setFloatingPosition] = useState<{ left: number; top: number } | null>(null);
  const dragRef = useRef<{ pointerId: number; element: HTMLElement; offsetX: number; offsetY: number; moved: boolean } | null>(null);
  const suppressNextClick = useRef(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("valvtech-assistant-position");
      if (!saved) return;
      const parsed = JSON.parse(saved) as { left?: unknown; top?: unknown };
      if (typeof parsed.left === "number" && Number.isFinite(parsed.left) && typeof parsed.top === "number" && Number.isFinite(parsed.top)) {
        setFloatingPosition({ left: parsed.left, top: parsed.top });
      }
    } catch { /* Storage may be unavailable; the default dock remains usable. */ }
  }, []);

  useEffect(() => {
    const clampToViewport = () => {
      setFloatingPosition((position) => {
        if (!position) return position;
        const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
        const selector = open ? ".valson-panel" : ".valson-launcher";
        const element = document.querySelector<HTMLElement>(selector);
        if (!element) return position;
        const next = {
          left: Math.max(8, Math.min(position.left, viewportWidth - element.offsetWidth - 8)),
          top: Math.max(8, Math.min(position.top, window.innerHeight - element.offsetHeight - 8)),
        };
        if (next.left === position.left && next.top === position.top) return position;
        try { localStorage.setItem("valvtech-assistant-position", JSON.stringify(next)); } catch { /* Keep the current in-memory placement. */ }
        return next;
      });
    };
    window.addEventListener("resize", clampToViewport);
    return () => window.removeEventListener("resize", clampToViewport);
  }, [open]);

  const viewportPosition = floatingPosition && typeof window !== "undefined" ? (() => {
    const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
    const mobile = viewportWidth <= 600;
    const width = open
      ? (mobile ? Math.max(0, viewportWidth - 36) : Math.min(430, viewportWidth - 28))
      : (mobile ? 58 : 280);
    const height = open
      ? (mobile ? Math.min(620, window.innerHeight * 0.72) : Math.min(680, window.innerHeight - 110))
      : 58;
    return {
      left: Math.max(8, Math.min(floatingPosition.left, Math.max(8, viewportWidth - width - 8))),
      top: Math.max(8, Math.min(floatingPosition.top, Math.max(8, window.innerHeight - height - 8))),
    };
  })() : floatingPosition;

  const positionStyle = viewportPosition ? {
    "--valson-left": `${viewportPosition.left}px`,
    "--valson-top": `${viewportPosition.top}px`,
    "--valson-right": "auto",
    "--valson-bottom": "auto",
  } as CSSProperties : undefined;

  function beginDrag(event: ReactPointerEvent<HTMLElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    const element = event.currentTarget;
    const bounds = element.getBoundingClientRect();
    element.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      element,
      offsetX: event.clientX - bounds.left,
      offsetY: event.clientY - bounds.top,
      moved: false,
    };
  }

  function moveDrag(event: ReactPointerEvent<HTMLElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
    const left = Math.max(8, Math.min(event.clientX - drag.offsetX, viewportWidth - drag.element.offsetWidth - 8));
    const top = Math.max(8, Math.min(event.clientY - drag.offsetY, window.innerHeight - drag.element.offsetHeight - 8));
    if (!drag.moved && Math.abs(event.clientX - (drag.element.getBoundingClientRect().left + drag.offsetX)) < 3 && Math.abs(event.clientY - (drag.element.getBoundingClientRect().top + drag.offsetY)) < 3) return;
    drag.moved = true;
    setFloatingPosition({ left, top });
  }

  function endDrag(event: ReactPointerEvent<HTMLElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (drag.moved) {
      suppressNextClick.current = true;
      window.setTimeout(() => { suppressNextClick.current = false; }, 350);
      const bounds = drag.element.getBoundingClientRect();
      const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
      const position = {
        left: Math.max(8, Math.min(bounds.left, viewportWidth - drag.element.offsetWidth - 8)),
        top: Math.max(8, Math.min(bounds.top, window.innerHeight - drag.element.offsetHeight - 8)),
      };
      setFloatingPosition(position);
      try { localStorage.setItem("valvtech-assistant-position", JSON.stringify(position)); } catch { /* Keep the current in-memory placement. */ }
    }
    if (drag.element.hasPointerCapture(event.pointerId)) drag.element.releasePointerCapture(event.pointerId);
    dragRef.current = null;
  }

  function handleLauncherClick() {
    if (suppressNextClick.current) {
      suppressNextClick.current = false;
      return;
    }
    setOpen(true);
  }

  function resetPosition() {
    if (suppressNextClick.current) {
      suppressNextClick.current = false;
      return;
    }
    try { localStorage.removeItem("valvtech-assistant-position"); } catch { /* Reset the in-memory placement even when storage is unavailable. */ }
    setFloatingPosition(null);
  }

  useEffect(() => {
    const openAssistant = () => setOpen(true);
    window.addEventListener("valvtech:open-assistant", openAssistant);
    return () => window.removeEventListener("valvtech:open-assistant", openAssistant);
  }, []);

  async function sendMessage(event?: FormEvent<HTMLFormElement>, suggested?: string) {
    event?.preventDefault();
    const content = (suggested ?? input).trim();
    if (!content || loading) return;
    const next = [...messages, { role: "user" as const, content }].slice(-12);
    setMessages(next);
    setInput("");
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/vals-on", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next }),
      });
      const data = (await response.json()) as ValsOnResponse;
      if (!response.ok) throw new Error(data.error || "Valson could not complete that request.");
      if (!data.reply?.trim()) throw new Error("Valson returned an empty response. Please try again.");
      setMessages((current): Message[] => [
       ...current,
      { role: "assistant", content: data.reply! } satisfies Message,
      ].slice(-12));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Connection issue. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      {!open && (
        <button className="valson-launcher" type="button" style={positionStyle} onClick={handleLauncherClick} onPointerDown={beginDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} aria-label="Open or drag Valson industrial assistant" title="Drag to move Valson">
          <span className="valson-launcher-icon"><Bot size={21} /></span>
          <span><strong>Ask Valson</strong><small>Industrial assistant · Online interface</small></span>
          <Sparkles className="valson-sparkle" size={17} />
        </button>
      )}
      {open && (
        <section className="valson-panel" style={positionStyle} aria-label="Valson industrial assistant" aria-modal="false">
          <header className="valson-head">
            <span className="valson-avatar"><Bot size={21} /></span>
            <div className="valson-head-copy"><strong>Valson industrial assistant</strong><small><i /> Product discovery · Application intake · Enquiries</small></div>
            <button className="valson-drag-handle" type="button" aria-label="Drag to move Valson; click to reset its position" title="Drag to move · Click to reset" onClick={resetPosition} onPointerDown={beginDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag}><GripVertical size={18} /></button>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close Valson"><X size={19} /></button>
          </header>
          <div className="valson-trust">Source-aware support · Technical limits and specifications require approved documentation</div>
          <div className="valson-messages" aria-live="polite" aria-relevant="additions">
            {messages.map((message, index) => <div key={`${index}-${message.role}`} className={`valson-message ${message.role}`}>{message.content}</div>)}
            {loading && <div className="valson-message assistant valson-typing" role="status"><span /> <span /> <span /> Valson is reviewing your request…</div>}
          </div>
          {messages.length === 1 && !loading && <div className="valson-starters">{STARTERS.map((starter) => <button key={starter} type="button" onClick={() => void sendMessage(undefined, starter)}>{starter}<ArrowUpRight size={12} /></button>)}</div>}
          {error && <div className="valson-error" role="alert">{error}</div>}
          <form className="valson-compose" onSubmit={(event) => void sendMessage(event)}>
            <textarea value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void sendMessage(); } }} placeholder="Describe your valve or process requirement…" aria-label="Message Valson" rows={2} disabled={loading} />
            <button type="submit" disabled={loading || !input.trim()} aria-label="Send message"><Send size={17} /></button>
          </form>
          <div className="valson-foot">AI-assisted guidance · Final selection remains subject to engineering approval</div>
        </section>
      )}
    </>
  );
}
