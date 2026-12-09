"use client";

import { useCallback, useEffect, useState } from "react";
type Row = Record<string, any>;
async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, cache: "no-store", headers: { "Content-Type": "application/json", ...(init?.headers || {}) } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "Request failed.");
  return body as T;
}
const steps = [
  "Material receipt & heat identity", "Casting / forging review", "CNC turning", "Milling, drilling & facing",
  "Deburring & surface preparation", "Component finishing", "Component preparation", "Assembly",
  "Dimensional inspection", "Shell pressure test", "Seat leakage test", "Final release & dossier",
  "Identification & dispatch",
];
export default function RouteCardManager({ role }: { role: string }) {
  const [orders, setOrders] = useState<Row[]>([]), [order, setOrder] = useState(""), [rows, setRows] = useState<Row[]>([]), [events, setEvents] = useState<Row[]>([]);
  const [form, setForm] = useState<Record<string, string>>({ operation_name: steps[0] }), [error, setError] = useState(""), [message, setMessage] = useState(""), [busy, setBusy] = useState(false);
  const canDefine = ["admin", "engineer"].includes(role), canRun = ["admin", "engineer", "production"].includes(role), canSign = ["admin", "quality"].includes(role);
  const load = useCallback(async () => {
    setError("");
    try {
      const [orderResult, routeResult] = await Promise.all([
        request<{data: Row[] }>("/api/operations?resource=work_orders"),
        request<{data: Row[]; events: Row[]}>(`/api/route-cards${order ? `?work_order_id=${encodeURIComponent(order)}` : ""}`),
      ]);
      setOrders(orderResult.data || []); setRows(routeResult.data || []); setEvents(routeResult.events || []);
      if (!order && orderResult.data?.[0]?.id) setOrder(orderResult.data[0].id);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Unable to load route cards."); }
  }, [order]);
  useEffect(() => { void load(); }, [load]);
  const set = (key: string, value: string) => setForm((current) => ({ ...current, [key]: value }));
  async function add(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      await request("/api/route-cards", { method: "POST", body: JSON.stringify({ ...form, work_order_id: order, step_order: rows.length + 1 }) });
      setForm({ operation_name: steps[0] }); setMessage("Route step added."); await load();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Unable to add route step."); }
    finally { setBusy(false); }
  }
  async function change(row: Row, status: string) {
    const note = status === "voided" ? window.prompt("Reason for voiding this step (required):") : window.prompt(status === "in_progress" ? "Optional start note:" : "Enter the result, test record or release note:");
    if (status === "voided" && !note?.trim()) return;
    const signed_by_name = status === "passed" || status === "failed" ? window.prompt("Inspector full name:") : undefined;
    if ((status === "passed" || status === "failed") && !signed_by_name?.trim()) return;
    setBusy(true); setError(""); setMessage("");
    try { await request("/api/route-cards", { method: "PATCH", body: JSON.stringify({ id: row.id, status, result_notes: note || undefined, signed_by_name }) }); setMessage("Route step updated and audit event recorded."); await load(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Unable to update route step."); }
    finally { setBusy(false); }
  }
  const field = (key: string, title: string, placeholder = "") => <label>{title}<input value={form[key] || ""} placeholder={placeholder} onChange={(event) => set(key, event.target.value)} /></label>;
  return <section className="vt-route-manager">
    <div className="vt-route-heading"><div><span>CONTROLLED MANUFACTURING</span><h2>Work-order route card</h2><p>Link operation instructions, approved drawing revisions, material heat certificates and inspection records. Signed steps are retained in the audit history.</p></div><button type="button" onClick={() => void load()} disabled={busy}>Refresh</button></div>
    {error && <p className="vt-op-error" role="alert">{error}</p>}{message && <p className="vt-op-success" role="status">{message}</p>}
    <label className="vt-route-order">Work order<select value={order} onChange={(event) => setOrder(event.target.value)}><option value="">Select a work order</option>{orders.map((item) => <option key={item.id} value={item.id}>{item.work_order_number} · {item.status}</option>)}</select></label>
    {!orders.length && <p className="vt-op-empty">Create a work order first in the Work orders tab.</p>}
    {order && canDefine && <form className="vt-route-form" onSubmit={(event) => void add(event)}><h3>Add controlled operation</h3><div className="vt-route-fields"><label>Operation<select value={form.operation_name || ""} onChange={(event) => set("operation_name", event.target.value)}>{steps.map((step) => <option key={step}>{step}</option>)}</select></label>{field("operation_code", "Operation code", "e.g. MACH-10")}{field("work_instruction_reference", "Work instruction reference")}{field("drawing_reference", "Approved drawing reference")}{field("drawing_revision", "Drawing revision")}{field("material_heat_number", "Material heat / batch number")}{field("material_certificate_reference", "Material certificate reference")}{field("inspection_plan_reference", "Inspection plan / test procedure")}</div><button disabled={busy}>Add step {rows.length + 1}</button></form>}
    {order && <div className="vt-route-list">{rows.map((row) => <article key={row.id} className="vt-route-step"><div className="vt-route-step-top"><span>STEP {row.step_order}{row.operation_code ? ` · ${row.operation_code}` : ""}</span><strong className={`vt-route-status ${row.status}`}>{row.status.replaceAll("_", " ")}</strong></div><h3>{row.operation_name}</h3><dl>{[["Work instruction",row.work_instruction_reference],["Drawing / revision",[row.drawing_reference,row.drawing_revision].filter(Boolean).join(" · ")],["Heat / batch",row.material_heat_number],["Material certificate",row.material_certificate_reference],["Inspection plan",row.inspection_plan_reference],["Inspection record",row.quality_inspection_id]].filter((pair) => pair[1]).map(([label,value]) => <div key={String(label)}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>{row.result_notes && <p className="vt-route-note">{row.result_notes}</p>}{row.signed_by_name && <small>Signed by {row.signed_by_name}{row.signed_at ? ` · ${new Date(row.signed_at).toLocaleString()}` : ""}</small>}<div className="vt-route-actions">{canRun && ["queued","on_hold","failed"].includes(row.status) && <button disabled={busy} onClick={() => void change(row,"in_progress")}>Start / resume</button>}{canRun && row.status === "in_progress" && <><button disabled={busy} onClick={() => void change(row,"on_hold")}>Put on hold</button>{["admin","engineer"].includes(role) && <button disabled={busy} onClick={() => void change(row,"voided")}>Void with reason</button>}</>}{canSign && row.status === "in_progress" && <><button disabled={busy} onClick={() => void change(row,"passed")}>Quality pass</button><button disabled={busy} onClick={() => void change(row,"failed")}>Quality fail</button></>}</div></article>)}{!rows.length && <p className="vt-op-empty">No route steps yet. Add operation 1 using the approved manufacturing plan.</p>}</div>}
    <details className="vt-route-audit"><summary>Route audit history ({events.length})</summary><ol>{events.map((event) => <li key={event.id}><strong>{event.action.replaceAll("_", " ")}</strong> · {event.from_status ? `${event.from_status} → ` : ""}{event.to_status || ""}{event.note ? ` · ${event.note}` : ""}<small>{new Date(event.created_at).toLocaleString()}</small></li>)}</ol>{!events.length && <p>No route events recorded yet.</p>}</details>
    <p className="vt-route-footnote">File links are reference IDs only; attach controlled documents through your approved document repository. This keeps the database traceable without storing uncontrolled drawing copies.</p>
  </section>;
}
