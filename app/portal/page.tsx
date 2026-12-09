"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, ClipboardList, LogOut, ShieldCheck } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import "./portal.css";

type Enquiry = {
  id: string; need: string; message: string; status: string; created_at: string;
};

export default function ClientPortalPage() {
  const [name, setName] = useState("Client");
  const [company, setCompany] = useState("");
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const sessionResponse = await fetch("/api/auth/me", { cache: "no-store" });
        const session = await sessionResponse.json();
        if (!sessionResponse.ok) throw new Error(session.error || "Please sign in.");
        if (session.profile.role !== "customer") {
          window.location.replace("/manage");
          return;
        }
        if (!active) return;
        setName(session.profile.full_name || session.user.email || "Client");
        setCompany(session.profile.company || "");
        const response = await fetch("/api/enquiries", { cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Unable to load your enquiries.");
        if (active) setEnquiries(data);
      } catch (caught) {
        if (active) {
          setError(caught instanceof Error ? caught.message : "Unable to load client portal.");
          window.setTimeout(() => window.location.replace("/auth"), 900);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  async function signOut() {
    await createSupabaseBrowserClient().auth.signOut();
    window.location.href = "/auth";
  }

  if (loading) return <main className="vt-portal-loading">Loading your secure client account…</main>;

  return (
    <main className="vt-portal-shell">
      <header className="vt-portal-header">
        <a href="/" className="vt-portal-brand">ValvTech</a>
        <button onClick={signOut}><LogOut size={16} /> Sign out</button>
      </header>
      <section className="vt-portal-content">
        <div className="vt-portal-kicker"><ShieldCheck size={16} /> SECURE CLIENT AREA</div>
        <h1>Welcome, {name.split("@")[0]}.</h1>
        <p className="vt-portal-lead">{company ? `${company} · ` : ""}View your enquiry history and follow up with the ValvTech team.</p>
        {error && <p className="vt-portal-error">{error}</p>}
        <section className="vt-portal-card">
          <div className="vt-portal-card-head"><div><span>ACCOUNT ACTIVITY</span><h2>Your enquiries</h2></div><ClipboardList /></div>
          {enquiries.length ? enquiries.map((item) => (
            <article className="vt-portal-enquiry" key={item.id}>
              <div><strong>{item.need}</strong><p>{item.message}</p><small>{new Date(item.created_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}</small></div>
              <span className={`vt-portal-status ${item.status}`}>{item.status.replace("_", " ")}</span>
            </article>
          )) : <div className="vt-portal-empty">No enquiries are linked to this account yet. Submit a request through the ValvTech contact page and sign in to track it here.</div>}
        </section>
        <a className="vt-portal-contact" href="/#contact">Submit a new enquiry <ArrowUpRight size={16} /></a>
      </section>
    </main>
  );
}

