"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Check, ExternalLink, ImagePlus, LoaderCircle, ShieldCheck, Trash2, Upload } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

type ProductRef = { id: string; name: string; status: string };
type Media = { id: string; view_angle: string; alt_text: string; verified: boolean; image_url: string | null; external_url: string | null };
type Model = { id: string; model_revision: string | null; source_note: string | null; verified: boolean; glb_url: string | null; usdz_url: string | null };

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, cache: "no-store", headers: { "Content-Type": "application/json", ...(init?.headers || {}) } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "The request could not be completed.");
  return body as T;
}
const safeName = (name: string) => name.toLowerCase().replace(/[^a-z0-9._-]+/g, "-").slice(-90);

export default function ProductMediaManager({ products, role }: { products: ProductRef[]; role: string }) {
  const [productId, setProductId] = useState(products[0]?.id || "");
  const [media, setMedia] = useState<Media[]>([]);
  const [models, setModels] = useState<Model[]>([]);
  const [angle, setAngle] = useState("Side view");
  const [alt, setAlt] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageUrl, setImageUrl] = useState("");
  const [glbFile, setGlbFile] = useState<File | null>(null);
  const [usdzFile, setUsdzFile] = useState<File | null>(null);
  const [revision, setRevision] = useState("");
  const [sourceNote, setSourceNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const canReview = role === "admin" || role === "quality";
  const canDelete = role === "admin";
  const canUpload = role === "admin" || role === "engineer";
  const selected = products.find((product) => product.id === productId);

  async function load() {
    if (!productId) return;
    setError("");
    try {
      const [mediaRows, modelRows] = await Promise.all([
        api<Media[]>(`/api/product-media?product_id=${encodeURIComponent(productId)}`),
        api<Model[]>(`/api/product-models?product_id=${encodeURIComponent(productId)}`),
      ]);
      setMedia(mediaRows); setModels(modelRows);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Unable to load product media."); }
  }
  useEffect(() => { void load(); }, [productId]);

  async function uploadFile(file: File, path: string) {
    const { data, error: uploadError } = await createSupabaseBrowserClient().storage.from("valvtech-public").upload(path, file, { contentType: file.type, upsert: false });
    if (uploadError || !data?.path) throw new Error(uploadError?.message || "File upload failed.");
    return data.path;
  }
  async function addImage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      if ((!imageFile && !imageUrl.trim()) || (imageFile && imageUrl.trim())) throw new Error("Choose one image file or enter one image URL.");
      let storagePath: string | undefined;
      if (imageFile) {
        if (!imageFile.type.startsWith("image/") || imageFile.size > 20 * 1024 * 1024) throw new Error("Choose an image under 20 MB.");
        storagePath = await uploadFile(imageFile, `products/${productId}/media/${crypto.randomUUID()}-${safeName(imageFile.name)}`);
      }
      await api("/api/product-media", { method: "POST", body: JSON.stringify({ product_id: productId, storage_path: storagePath, external_url: imageUrl.trim() || undefined, view_angle: angle, alt_text: alt || `${selected?.name || "Product"} ${angle.toLowerCase()} reference image`, sort_order: media.length + 1 }) });
      setImageFile(null); setImageUrl(""); setAlt(""); setMessage("Image saved as pending review. It appears in the public gallery after Quality or an administrator approves it."); await load();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Unable to save the image."); }
    finally { setBusy(false); }
  }
  async function addModel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      if (!glbFile) throw new Error("A matching GLB model is required.");
      if (!glbFile.name.toLowerCase().endsWith(".glb") || glbFile.size > 100 * 1024 * 1024) throw new Error("Choose a GLB model under 100 MB.");
      if (usdzFile && (!usdzFile.name.toLowerCase().endsWith(".usdz") || usdzFile.size > 100 * 1024 * 1024)) throw new Error("The optional iPhone model must be a USDZ file under 100 MB.");
      const base = `products/${productId}/models/${crypto.randomUUID()}`;
      const glbPath = await uploadFile(glbFile, `${base}-${safeName(glbFile.name)}`);
      const usdzPath = usdzFile ? await uploadFile(usdzFile, `${base}-${safeName(usdzFile.name)}`) : undefined;
      await api("/api/product-models", { method: "POST", body: JSON.stringify({ product_id: productId, glb_storage_path: glbPath, usdz_storage_path: usdzPath, model_revision: revision, source_note: sourceNote }) });
      setGlbFile(null); setUsdzFile(null); setRevision(""); setSourceNote(""); setMessage("3D model uploaded and held for approval. AR is enabled only after the model is confirmed against this product."); await load();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Unable to save the 3D model."); }
    finally { setBusy(false); }
  }
  async function review(endpoint: string, id: string, verified: boolean) {
    setBusy(true); setError(""); setMessage("");
    try { await api(endpoint, { method: "PATCH", body: JSON.stringify({ id, verified }) }); setMessage(verified ? "Approved. The public product page can now use this asset." : "Approval removed; this asset is hidden from the public page."); await load(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Review update failed."); }
    finally { setBusy(false); }
  }
  async function removeImage(id: string) {
    if (!window.confirm("Remove this gallery record?")) return;
    setBusy(true); setError("");
    try { await api(`/api/product-media?id=${encodeURIComponent(id)}`, { method: "DELETE" }); setMessage("Gallery record removed."); await load(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Unable to remove the image."); }
    finally { setBusy(false); }
  }

  return <main className="vt-media-page">
    <a href="/manage">← Back to dashboard</a>
    <p className="vt-media-kicker">VALVTECH · PRODUCT ASSETS</p><h1>Gallery & AR model management</h1>
    <p className="vt-media-intro">Add product-specific side views, section images and CAD models. New assets stay private until approved. External internet images must be licensed for use and labelled as reference images unless they are confirmed ValvTech product media.</p>
    <label className="vt-media-product">Product<select value={productId} onChange={(event) => setProductId(event.target.value)}>{products.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.status}</option>)}</select></label>
    {(message || error) && <p className={error ? "vt-media-alert error" : "vt-media-alert"} role={error ? "alert" : "status"}>{error || message}</p>}
    {canUpload && <div className="vt-media-grid">
      <section className="vt-media-card"><h2><ImagePlus size={19} /> Add a gallery view</h2><form onSubmit={(event) => void addImage(event)}><label>View type<select value={angle} onChange={(event) => setAngle(event.target.value)}>{["Primary", "Front view", "Side view", "Rear view", "Section view", "Exploded view", "0°", "30°", "60°", "90°", "120°", "150°", "180°", "210°", "240°", "270°", "300°", "330°"].map((view) => <option key={view}>{view}</option>)}</select></label><label>Upload image (max 20 MB)<input type="file" accept="image/png,image/jpeg,image/webp,image/avif" onChange={(event) => setImageFile(event.target.files?.[0] || null)} /></label><div className="vt-media-or">or use an image URL</div><label>External image URL<input type="url" value={imageUrl} onChange={(event) => setImageUrl(event.target.value)} placeholder="https://…" /></label><label>Image description<input value={alt} onChange={(event) => setAlt(event.target.value)} placeholder={`${selected?.name || "Product"} side view`} /></label><button disabled={busy || !productId}><Upload size={16} /> Save pending image</button></form></section>
      <section className="vt-media-card"><h2><ImagePlus size={19} /> Add an AR model</h2><form onSubmit={(event) => void addModel(event)}><label>GLB model (required, max 100 MB)<input type="file" accept=".glb,model/gltf-binary" onChange={(event) => setGlbFile(event.target.files?.[0] || null)} /></label><label>USDZ model for iPhone (optional)<input type="file" accept=".usdz,model/vnd.usdz+zip" onChange={(event) => setUsdzFile(event.target.files?.[0] || null)} /></label><label>Model revision/reference<input value={revision} onChange={(event) => setRevision(event.target.value)} placeholder="Approved drawing or model revision" /></label><label>Source and verification note<textarea value={sourceNote} onChange={(event) => setSourceNote(event.target.value)} rows={3} placeholder="Record model source, product match, scale and review evidence" /></label><button disabled={busy || !productId}><Upload size={16} /> Upload pending model</button></form></section>
    </div>}
    <section className="vt-media-card"><h2>Gallery images <span>{media.length}</span></h2>{media.length ? <div className="vt-media-assets">{media.map((item) => <article key={item.id}>{item.image_url && <img src={item.image_url} alt={item.alt_text} />}<div><strong>{item.view_angle}</strong><small>{item.alt_text}</small><span className={item.verified ? "approved" : "pending"}>{item.verified ? "Approved" : "Pending review"}</span>{item.external_url && <a href={item.external_url} target="_blank" rel="noreferrer">Source <ExternalLink size={13} /></a>}</div><div className="vt-media-actions">{canReview && <button type="button" disabled={busy} onClick={() => void review("/api/product-media", item.id, !item.verified)}>{item.verified ? "Unapprove" : <><Check size={14} /> Approve</>}</button>}{canDelete && <button type="button" disabled={busy} onClick={() => void removeImage(item.id)} aria-label="Remove image"><Trash2 size={15} /></button>}</div></article>)}</div> : <p className="vt-media-empty">No gallery images have been added for this product.</p>}</section>
    <section className="vt-media-card"><h2><ShieldCheck size={19} /> 3D models <span>{models.length}</span></h2>{models.length ? <div className="vt-model-list">{models.map((model) => <article key={model.id}><div><strong>{model.model_revision || "Unlabelled revision"}</strong><small>{model.source_note || "No review note provided"}</small><span className={model.verified ? "approved" : "pending"}>{model.verified ? "Approved for AR" : "Pending quality review"}</span></div><div className="vt-media-actions">{model.glb_url && <a href={model.glb_url} target="_blank" rel="noreferrer">Preview GLB <ExternalLink size={13} /></a>}{canReview && <button type="button" disabled={busy} onClick={() => void review("/api/product-models", model.id, !model.verified)}>{model.verified ? "Unapprove" : <><Check size={14} /> Approve AR model</>}</button>}</div></article>)}</div> : <p className="vt-media-empty">No matching CAD models uploaded. A model must match the product and approved drawing before AR can be enabled.</p>}</section>
    {busy && <div className="vt-media-busy"><LoaderCircle size={16} /> Saving…</div>}
  </main>;
}
