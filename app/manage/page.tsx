"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity, ArrowUpRight, Boxes, Check, ChevronDown, CircleAlert,
  ClipboardList, Factory, ImagePlus, LogOut, PackagePlus, Pencil, Plus, RefreshCw,
  Search, ShieldCheck, Trash2, X
} from "lucide-react";
import "./manage.css";

type Role = "admin" | "sales" | "engineer" | "quality" | "production" | "inventory" | "analyst" | "customer";
type Profile = { id: string; full_name: string | null; company: string | null; role: Role };
type Product = {
  id: string; name: string; slug: string; sku: string | null; category: string | null;
  summary: string | null; description: string | null; material: string | null;
  pressure_rating: string | null; pressure_class: string | null; size_range: string | null;
  connection_type: string | null; status: "draft" | "published" | "archived";
};
type Enquiry = {
  id: string; name: string; email: string; company: string | null; need: string;
  message: string; status: string; created_at: string;
};
type ProductForm = {
  id?: string; name: string; sku: string; category: string; summary: string;
  description: string; material: string; pressure_rating: string; size_range: string;
  connection_type: string; status: "draft" | "published" | "archived";
};

const emptyProduct: ProductForm = {
  name: "", sku: "", category: "", summary: "", description: "", material: "",
  pressure_rating: "", size_range: "", connection_type: "", status: "draft",
};

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    cache: "no-store",
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "The request could not be completed.");
  return data as T;
}

function canManageProducts(role: Role) {
  return role === "admin" || role === "engineer";
}
function canManageEnquiries(role: Role) {
  return role === "admin" || role === "sales";
}

export default function ManageDashboardPage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [tab, setTab] = useState<"overview" | "products" | "enquiries">("overview");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<ProductForm>(emptyProduct);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const session = await api<{ profile: Profile; mfaRequired?: boolean }>("/api/auth/me");
      if (session.mfaRequired) { window.location.href = "/auth/mfa?next=/manage"; return; }
      setProfile(session.profile);

      const jobs: Promise<unknown>[] = [];
      if (canManageProducts(session.profile.role)) {
        jobs.push(api<Product[]>("/api/products").then(setProducts));
      }
      if (canManageEnquiries(session.profile.role)) {
        jobs.push(api<Enquiry[]>("/api/enquiries").then(setEnquiries));
      }
      await Promise.all(jobs);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Unable to load workspace.";
      setError(message);
      if (message.includes("MFA_REQUIRED")) {
        window.location.href = "/auth/mfa?next=/manage";
      } else if (message.toLowerCase().includes("sign in") || message.toLowerCase().includes("session")) {
        window.location.href = "/auth";
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const filteredProducts = useMemo(() => {
    const needle = search.toLowerCase().trim();
    if (!needle) return products;
    return products.filter((product) =>
      [product.name, product.sku, product.category, product.material]
        .filter(Boolean).join(" ").toLowerCase().includes(needle)
    );
  }, [products, search]);

  const recentEnquiries = enquiries.slice(0, 5);
  const openEnquiries = enquiries.filter((item) => !["closed", "spam"].includes(item.status)).length;
  const publishedProducts = products.filter((item) => item.status === "published").length;

  function startNewProduct() {
    setForm(emptyProduct);
    setFormOpen(true);
    setError("");
    setNotice("");
  }

  function startEditProduct(product: Product) {
    setForm({
      id: product.id,
      name: product.name || "",
      sku: product.sku || "",
      category: product.category || "",
      summary: product.summary || "",
      description: product.description || "",
      material: product.material || "",
      pressure_rating: product.pressure_rating || product.pressure_class || "",
      size_range: product.size_range || "",
      connection_type: product.connection_type || "",
      status: product.status || "draft",
    });
    setFormOpen(true);
    setError("");
    setNotice("");
  }

  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const payload = {
        ...form,
        material_options: form.material ? [form.material] : [],
        end_connections: form.connection_type ? [form.connection_type] : [],
      };
      await api("/api/products", {
        method: form.id ? "PATCH" : "POST",
        body: JSON.stringify(payload),
      });
      setNotice(form.id ? "Product record updated." : "Product record created.");
      setFormOpen(false);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to save product.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteProduct(product: Product) {
    if (!window.confirm(`Permanently delete “${product.name}”? This cannot be undone.`)) return;
    setError("");
    setNotice("");
    try {
      await api(`/api/products?id=${encodeURIComponent(product.id)}`, { method: "DELETE" });
      setNotice("Product deleted.");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to delete product.");
    }
  }

  async function updateEnquiry(enquiry: Enquiry, status: string) {
    setError("");
    setNotice("");
    try {
      await api("/api/enquiries", {
        method: "PATCH",
        body: JSON.stringify({ id: enquiry.id, status }),
      });
      setEnquiries((current) => current.map((item) =>
        item.id === enquiry.id ? { ...item, status } : item
      ));
      setNotice("Enquiry status updated.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to update enquiry.");
    }
  }

  async function deleteEnquiry(enquiry: Enquiry) {
    if (!window.confirm(`Permanently delete the enquiry from ${enquiry.name}?`)) return;
    try {
      await api(`/api/enquiries?id=${encodeURIComponent(enquiry.id)}`, { method: "DELETE" });
      setEnquiries((current) => current.filter((item) => item.id !== enquiry.id));
      setNotice("Enquiry deleted.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to delete enquiry.");
    }
  }

  async function signOut() {
    try {
      const { createSupabaseBrowserClient } = await import("@/lib/supabase/client");
      await createSupabaseBrowserClient().auth.signOut();
    } finally {
      window.location.href = "/auth";
    }
  }

  if (loading) {
    return <main className="vt-admin-loading"><span className="vt-admin-spinner" /> Loading secure workspace…</main>;
  }

  if (!profile) {
    return <main className="vt-admin-loading"><CircleAlert /> {error || "This account is not authorised."} <a href="/auth">Return to sign in</a></main>;
  }

  const role = profile.role;
  const productAccess = canManageProducts(role);
  const enquiryAccess = canManageEnquiries(role);

  return (
    <main className="vt-admin-shell">
      <aside className="vt-admin-sidebar">
        <a href="/" className="vt-admin-brand">
          <span>ValvTech<small>CONTROL WORKSPACE</small></span>
        </a>
        <div className="vt-admin-nav-label">WORKSPACE</div>
        <nav>
          <button className={tab === "overview" ? "active" : ""} onClick={() => setTab("overview")}><Activity size={17} /> Overview</button>
          {productAccess && <button className={tab === "products" ? "active" : ""} onClick={() => setTab("products")}><Boxes size={17} /> Product catalogue</button>}
          {enquiryAccess && <button className={tab === "enquiries" ? "active" : ""} onClick={() => setTab("enquiries")}><ClipboardList size={17} /> Enquiries</button>}
          {(productAccess || role === "quality") && <a className="vt-admin-nav-link" href="/manage/media"><ImagePlus size={17} /> Product media & AR</a>}
          <a className="vt-admin-nav-link" href="/operations"><Factory size={17} /> Operations console</a>
        </nav>
        <div className="vt-admin-sidebar-foot">
          <ShieldCheck size={16} /> Role-controlled access
        </div>
      </aside>

      <section className="vt-admin-main">
        <header className="vt-admin-topbar">
          <div>
            <span className="vt-admin-eyebrow">VALVTECH / OPERATIONS</span>
            <h1>{tab === "overview" ? "Workspace overview" : tab === "products" ? "Product catalogue" : "Enquiry management"}</h1>
          </div>
          <div className="vt-admin-user">
            <span className="vt-admin-avatar">{(profile.full_name || "V").slice(0, 1).toUpperCase()}</span>
            <span><strong>{profile.full_name || "ValvTech user"}</strong><small>{role.toUpperCase()}</small></span>
            <button title="Sign out" onClick={signOut}><LogOut size={17} /></button>
          </div>
        </header>

        {(error || notice) && (
          <div className={error ? "vt-admin-alert error" : "vt-admin-alert success"}>
            {error ? <CircleAlert size={16} /> : <Check size={16} />}
            <span>{error || notice}</span>
            <button onClick={() => { setError(""); setNotice(""); }} aria-label="Dismiss"><X size={15} /></button>
          </div>
        )}

        {tab === "overview" && (
          <div className="vt-admin-content">
            <div className="vt-admin-welcome">
              <div><span>AUTHENTICATED WORKSPACE</span><h2>Good to have you here{profile.full_name ? `, ${profile.full_name.split(" ")[0]}` : ""}.</h2><p>Your available modules are determined by your assigned ValvTech role.</p></div>
              <button onClick={() => void load()} className="vt-admin-secondary"><RefreshCw size={15} /> Refresh data</button>
            </div>
            <div className="vt-admin-stat-grid">
              {productAccess && <article className="vt-admin-stat"><span>CATALOGUE RECORDS</span><strong>{products.length}</strong><small>{publishedProducts} published</small><Boxes /></article>}
              {enquiryAccess && <article className="vt-admin-stat"><span>ENQUIRIES</span><strong>{enquiries.length}</strong><small>{openEnquiries} active records</small><ClipboardList /></article>}
              <article className="vt-admin-stat"><span>ACCESS ROLE</span><strong className="role-value">{role}</strong><small>Verified server-side</small><ShieldCheck /></article>
            </div>
            <div className="vt-admin-section-head"><div><span>QUICK ACCESS</span><h3>Operational modules</h3></div></div>
            <div className="vt-admin-module-grid">
              {productAccess && <button onClick={() => setTab("products")}><Boxes /><strong>Product catalogue</strong><span>Create, revise, publish and archive product records.</span><ArrowUpRight /></button>}
              {enquiryAccess && <button onClick={() => setTab("enquiries")}><ClipboardList /><strong>Customer enquiries</strong><span>Review incoming requirements and update enquiry status.</span><ArrowUpRight /></button>}
              <a href="/operations"><Factory /><strong>Operations console</strong><span>Quotations, materials, inventory, work orders, quality and dispatch workflows.</span><ArrowUpRight /></a>
              <a href="/portal"><Factory /><strong>Client portal</strong><span>Customer-facing account and linked enquiry records.</span><ArrowUpRight /></a>
            </div>
            {enquiryAccess && <section className="vt-admin-table-card"><div className="vt-admin-section-head"><div><span>RECENT ACTIVITY</span><h3>Latest enquiries</h3></div><button onClick={() => setTab("enquiries")}>View all <ArrowUpRight size={14} /></button></div><EnquiryTable rows={recentEnquiries} onStatus={updateEnquiry} onDelete={deleteEnquiry} admin={role === "admin"} /></section>}
          </div>
        )}

        {tab === "products" && productAccess && (
          <div className="vt-admin-content">
            <div className="vt-admin-toolbar">
              <div className="vt-admin-search"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search products, SKU or material" /></div>
              <button className="vt-admin-primary" onClick={startNewProduct}><Plus size={16} /> Add product</button>
            </div>
            <div className="vt-admin-table-card">
              <div className="vt-admin-table-title"><div><span>PRODUCT DATA</span><h3>Catalogue records <small>({filteredProducts.length})</small></h3></div><button className="vt-admin-icon-button" onClick={() => void load()} title="Refresh"><RefreshCw size={16} /></button></div>
              <div className="vt-admin-table-scroll"><table><thead><tr><th>PRODUCT</th><th>SKU</th><th>MATERIAL</th><th>PRESSURE / CLASS</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>
                {filteredProducts.map((product) => <tr key={product.id}><td><strong>{product.name}</strong><small>{product.category || "Uncategorised"}</small></td><td>{product.sku || "—"}</td><td>{product.material || "—"}</td><td>{product.pressure_rating || product.pressure_class || "—"}</td><td><span className={`vt-status ${product.status}`}>{product.status}</span></td><td><div className="vt-row-actions"><button title="Edit" onClick={() => startEditProduct(product)}><Pencil size={15} /></button><button title="Delete" onClick={() => void deleteProduct(product)}><Trash2 size={15} /></button></div></td></tr>)}
                {!filteredProducts.length && <tr><td colSpan={6} className="vt-empty">No product records match this search.</td></tr>}
              </tbody></table></div>
            </div>
          </div>
        )}

        {tab === "enquiries" && enquiryAccess && (
          <div className="vt-admin-content">
            <div className="vt-admin-toolbar"><div className="vt-admin-result-note">{enquiries.length} enquiry records · newest first</div><button className="vt-admin-secondary" onClick={() => void load()}><RefreshCw size={15} /> Refresh</button></div>
            <div className="vt-admin-table-card"><div className="vt-admin-table-title"><div><span>CUSTOMER RELATIONSHIPS</span><h3>Enquiry pipeline</h3></div></div><EnquiryTable rows={enquiries} onStatus={updateEnquiry} onDelete={deleteEnquiry} admin={role === "admin"} /></div>
          </div>
        )}
      </section>

      {formOpen && productAccess && (
        <div className="vt-admin-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setFormOpen(false); }}>
          <section className="vt-admin-modal" role="dialog" aria-modal="true" aria-labelledby="vt-product-form-title">
            <header><div><span>CATALOGUE MANAGEMENT</span><h2 id="vt-product-form-title">{form.id ? "Edit product" : "Create product"}</h2></div><button onClick={() => setFormOpen(false)} aria-label="Close"><X /></button></header>
            <form onSubmit={saveProduct}>
              <div className="vt-form-grid">
                <label>Product name *<input required minLength={2} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
                <label>SKU / reference<input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} /></label>
                <label>Product family<input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></label>
                <label>Material / grade<input value={form.material} onChange={(e) => setForm({ ...form, material: e.target.value })} placeholder="e.g. Confirm from approved datasheet" /></label>
                <label>Pressure rating / class<input value={form.pressure_rating} onChange={(e) => setForm({ ...form, pressure_rating: e.target.value })} /></label>
                <label>Size range<input value={form.size_range} onChange={(e) => setForm({ ...form, size_range: e.target.value })} /></label>
                <label>End connection<input value={form.connection_type} onChange={(e) => setForm({ ...form, connection_type: e.target.value })} /></label>
                <label>Publication status<select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as ProductForm["status"] })}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></label>
                <label className="wide">Short summary<textarea rows={2} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} /></label>
                <label className="wide">Technical description<textarea rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
              </div>
              <p className="vt-form-note">Publish only specifications verified against approved drawings, datasheets and applicable standards.</p>
              <footer><button type="button" className="vt-admin-secondary" onClick={() => setFormOpen(false)}>Cancel</button><button type="submit" className="vt-admin-primary" disabled={saving}>{saving ? "Saving…" : form.id ? "Save changes" : "Create product"}</button></footer>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}

function EnquiryTable({
  rows, onStatus, onDelete, admin,
}: {
  rows: Enquiry[];
  onStatus: (row: Enquiry, status: string) => void;
  onDelete: (row: Enquiry) => void;
  admin: boolean;
}) {
  if (!rows.length) return <div className="vt-empty">No enquiries are available in this workspace yet.</div>;

  return (
    <div className="vt-admin-table-scroll"><table><thead><tr><th>CONTACT</th><th>REQUIREMENT</th><th>RECEIVED</th><th>STATUS</th>{admin && <th>ACTIONS</th>}</tr></thead><tbody>
      {rows.map((row) => <tr key={row.id}>
        <td><strong>{row.name}</strong><small>{row.email}{row.company ? ` · ${row.company}` : ""}</small></td>
        <td><strong>{row.need}</strong><small className="vt-message-preview">{row.message}</small></td>
        <td>{new Date(row.created_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}</td>
        <td><select className="vt-status-select" value={row.status} onChange={(event) => onStatus(row, event.target.value)}><option value="new">New</option><option value="assigned">Assigned</option><option value="in_progress">In progress</option><option value="quoted">Quoted</option><option value="closed">Closed</option><option value="spam">Spam</option></select></td>
        {admin && <td><button className="vt-delete-small" title="Delete enquiry" onClick={() => onDelete(row)}><Trash2 size={15} /></button></td>}
      </tr>)}
    </tbody></table></div>
  );
}

