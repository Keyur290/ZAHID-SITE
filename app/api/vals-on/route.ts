import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ChatMessage = { role: "user" | "assistant"; content: string };
const catalogue = [
  "Isolation valves: ball, gate, globe, plug, butterfly, knife gate, diaphragm and pinch valves.",
  "Non-return valves: swing check, lift check, wafer check, dual-plate, axial-flow, nozzle and silent check valves.",
  "Control and protection: control valves, pressure-reducing valves, safety/relief valves, vacuum relief valves, solenoid valves and choke valves.",
  "Instrumentation valves: needle valves, gauge valves, manifold valves, monoflange and double-block-and-bleed (DBB) assemblies.",
  "Pipeline equipment: Y-type, basket and duplex strainers; sight-flow indicators; pressure gauges.",
  "Specialised equipment: steam traps, rotary joints, cryogenic valves and bellows-seal valves.",
  "Known website catalogue entries include ball valves, globe valves, gate valves, butterfly valves, check valves, strainers, steam traps, rotary joints, sight-flow indicators, forged-steel valves, pressure gauges and control valves/actuators. These are catalogue references, not confirmation of current stock or manufacturing capability."
];

async function loadApprovedRecords(runtimeEnv?: Record<string, unknown>) {
  const urlValue = runtimeEnv?.SUPABASE_URL ?? process.env.SUPABASE_URL;
  const keyValue = runtimeEnv?.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  const url = typeof urlValue === "string" ? urlValue.replace(/\/$/, "") : undefined;
  const key = typeof keyValue === "string" ? keyValue : undefined;
  if (!url || !key) return null;
  const headers = { apikey: key, Authorization: `Bearer ${key}` };
  const queries = [
    ["publishedProducts", "products?select=id,name,sku,summary,description,material_options,size_range,pressure_class,end_connections,standards&status=eq.published&limit=100"],
    ["verifiedVariants", "product_variants?select=product_id,variant_name,sku,size_dn,size_nps,material_grade,body_material,trim_material,end_connection,pressure_rating,operation_type,seat_material,valve_type,bore_type,application,temperature_min_c,temperature_max_c,standard_references,availability_status,lead_time_days&status=eq.published&verified=eq.true&limit=100"],
    ["verifiedSpecifications", "product_specifications?select=product_id,variant_id,specification_key,specification_value,unit,source_document&verified=eq.true&is_public=eq.true&limit=200"],
    ["approvedPrices", "product_price_lists?select=product_id,variant_id,currency,unit_price,unit,quantity_break_min,quantity_break_max,effective_from,effective_until&approval_status=eq.approved&limit=100"],
    ["approvedMoq", "product_moq?select=product_id,variant_id,minimum_quantity,unit,effective_from,effective_until&approval_status=eq.approved&limit=100"],
    ["verifiedBrands", "product_brands?select=name,website,description&status=eq.active&verified=eq.true&limit=50"],
    ["verifiedBusinessUnits", "business_units?select=name,unit_type,legal_name,website,description&status=eq.active&verified=eq.true&limit=50"]
  ] as const;
  const entries = await Promise.all(queries.map(async ([name, path]) => {
    try {
      const response = await fetch(`${url}/rest/v1/${path}`, { headers, cache: "no-store" });
      if (!response.ok) { console.error(`Valson catalogue read failed: ${name}`, response.status); return [name, []] as const; }
      const data: unknown = await response.json();
      const rows = Array.isArray(data) ? data.slice(0, 200) : [];
      const today = new Date().toISOString().slice(0, 10);
      const currentRows = rows.filter((row) => {
        if (!row || typeof row !== "object") return false;
        const item = row as Record<string, unknown>;
        return (!item.effective_from || String(item.effective_from) <= today) && (!item.effective_until || String(item.effective_until) >= today);
      });
      return [name, currentRows] as const;
    } catch { return [name, []] as const; }
  }));
  return Object.fromEntries(entries);
}

function approvedRecordReply(question: string, records: Record<string, unknown[]> | null) {
  if (!records) return null;
  const q = question.toLowerCase().replace(/\bcaste\b/g, "cast").replace(/\bvalue\b/g, "valve");
  const products = (records.publishedProducts || []) as Array<Record<string, unknown>>;
  const variants = (records.verifiedVariants || []) as Array<Record<string, unknown>>;
  const prices = (records.approvedPrices || []) as Array<Record<string, unknown>>;
  const moqs = (records.approvedMoq || []) as Array<Record<string, unknown>>;
  const specifications = (records.verifiedSpecifications || []) as Array<Record<string, unknown>>;
  if (/subsidiar|brand|associated compan|division|group/.test(q)) {
    const brands = records.verifiedBrands || []; const units = records.verifiedBusinessUnits || [];
    if (!brands.length && !units.length) return "There are no verified brands, subsidiaries or business units published in the approved ValvTech records yet. I won't invent names.";
    return `Verified company records:\nBrands: ${JSON.stringify(brands)}\nBusiness units: ${JSON.stringify(units)}`;
  }
  if (/^(hi|hello|hey|good morning|good afternoon|good evening)[!.\s]*$/.test(q)) return null;
  const ignored = new Set(["the", "and", "for", "with", "from", "what", "which", "show", "find", "give", "need", "want", "please", "help", "me", "you", "your", "about", "product", "products", "valve", "valves", "industrial", "cast", "steel", "stainless", "ss", "cs", "asa", "asme", "class", "flanged", "screwed", "ends", "size", "details", "options"]);
  const words = q.split(/[^a-z0-9]+/).filter((word) => word.length > 2 && !ignored.has(word));
  if (!words.length) return null;
  const scored = products.map((product) => {
    const name = `${product.name || ""} ${product.sku || ""}`.toLowerCase();
    const haystack = `${name} ${product.summary || ""} ${product.description || ""}`.toLowerCase();
    const nameScore = words.reduce((score, word) => score + (name.includes(word) ? 3 : 0), 0);
    const totalScore = words.reduce((score, word) => score + (haystack.includes(word) ? 1 : 0), 0);
    return { product, score: nameScore + totalScore, matched: words.filter((word) => haystack.includes(word)).length };
  }).filter((item) => item.matched > 0).sort((a, b) => b.score - a.score);
  const matches = scored.length ? scored.filter((item) => item.score === scored[0].score).slice(0, 3).map((item) => item.product) : [];
  if (!matches.length) return null;
  const details = matches.map((product) => {
    const id = String(product.id);
    const productVariants = variants.filter((v) => String(v.product_id) === id);
    const productPrices = prices.filter((v) => String(v.product_id) === id);
    const productMoq = moqs.filter((v) => String(v.product_id) === id);
    const productSpecs = specifications.filter((v) => String(v.product_id) === id);
    const evidence = [
      productVariants.length ? `${productVariants.length} verified variant${productVariants.length === 1 ? "" : "s"}` : "no verified variants published",
      productSpecs.length ? `${productSpecs.length} verified specification${productSpecs.length === 1 ? "" : "s"}` : "no verified specifications published",
      productPrices.length ? `${productPrices.length} approved price record${productPrices.length === 1 ? "" : "s"}` : "no approved price published",
      productMoq.length ? `${productMoq.length} approved MOQ record${productMoq.length === 1 ? "" : "s"}` : "no approved MOQ published",
    ].join("; ");
    const summary = typeof product.summary === "string" ? product.summary.replace(/[.!?]+$/, "") : "";
    return `• ${product.name}${summary ? ` — ${summary}` : ""}. Records: ${evidence}.`;
  });
  const followUp = /gate|ball|globe|butterfly|check|strainer|steam|diaphragm|control|gauge/.test(q)
    ? "To check suitability, share the fluid, line size, operating pressure and temperature, material grade, end connection and quantity. An engineer must confirm the final selection against the approved datasheet."
    : "Tell me the application conditions and I’ll help structure the next enquiry details.";
  return `Published catalogue match${matches.length === 1 ? "" : "es"}:\n${details.join("\n")}\n\n${followUp}`;
}

function catalogueReply(question: string) {
  const q = question.toLowerCase().replace(/\bcaste\b/g, "cast").replace(/\bvalue\b/g, "valve");
  if (/^(hi|hello|hey|good morning|good afternoon|good evening)[!.\s]*$/.test(q)) return "Hello! What are you working with today? You can name a valve type, share a material such as cast steel, or describe the process fluid and conditions. I’ll help turn that into a clear enquiry and flag what needs engineering confirmation.";
  if (/^(how|how\?)[!.\s]*$/.test(q)) return "I can help identify a valve family, collect application details, or prepare an enquiry. Start with whatever you know—for example, ‘cast steel ball valve’ or the fluid and line size—and I’ll help with the next selection questions.";
  if (/help me select|select a valve|valve selection|choose a valve/.test(q)) return "Let’s narrow it down. What will the valve do: isolate flow, regulate it, prevent reverse flow, or protect against overpressure? Then share the fluid, size (DN/NPS), operating pressure and temperature, and any required material or end connection. Partial information is fine; final selection needs engineering review.";
  if (/price|pricing|cost|rate|quote|quotation|moq|minimum order/.test(q)) return "I can prepare a quotation request, but no approved live price list or minimum-order schedule is connected to this assistant yet. I won't guess a price or MOQ. Please share the product, size, material grade, pressure class, end connection, quantity and delivery location; the ValvTech team must confirm the commercial offer.";
  if (/brand|subsidiar|company|group|division/.test(q)) return "The source project does not contain a verified list of ValvTech subsidiary companies or associated brands. I won't invent company names. Please request confirmation from the ValvTech team.";
  const knownFamilies: { pattern: RegExp; name: string; purpose: string; details: string }[] = [
    { pattern: /\b(ball valve|ball valves)\b/, name: "ball valve", purpose: "quarter-turn isolation", details: "bore (full or reduced), body/trim and seat materials, pressure class, end connection, and manual or actuated operation" },
    { pattern: /\b(globe valve|globe valves)\b/, name: "globe valve", purpose: "throttling or shut-off", details: "flow-control duty, fluid, size, pressure, temperature, body/trim grade, end connection, and required shut-off class" },
    { pattern: /\b(gate valve|gate valves)\b/, name: "gate valve", purpose: "on/off isolation", details: "fluid, size, pressure, temperature, body/trim grade, end connection, and whether the valve is normally fully open or closed" },
    { pattern: /\b(butterfly valve|butterfly valves)\b/, name: "butterfly valve", purpose: "compact quarter-turn isolation or control", details: "line size, fluid, pressure, temperature, disc/seat material, wafer/lug/flanged connection, and actuation" },
    { pattern: /\b(check valve|check valves|swing check|non.return|nrv)\b/, name: "check valve", purpose: "preventing reverse flow", details: "flow direction, installation orientation, fluid, line size, pressure, temperature, end connection, and allowable pressure loss" },
    { pattern: /\b(y.type|basket|duplex)?\s*strainer(s)?\b/, name: "strainer", purpose: "removing debris from a process line", details: "fluid, flow rate, line size, pressure, temperature, required mesh or filtration, body material, and end connection" },
    { pattern: /\b(control valve|control valves|actuator|actuated)\b/, name: "control valve / actuator", purpose: "modulating flow", details: "fluid, flow range, upstream/downstream pressure, temperature, line size, control signal, fail action, and available utilities" },
    { pattern: /\b(safety|relief|pressure reducing|reducing valve|vacuum relief)\b/, name: "pressure protection/control valve", purpose: "pressure control or overpressure protection", details: "fluid, relieving or set pressure, required capacity/flow, inlet/outlet conditions, temperature, and governing code" },
    { pattern: /\b(steam trap|steam traps)\b/, name: "steam trap", purpose: "condensate removal", details: "steam pressure, condensate load, backpressure, equipment type, air-venting needs, and connection" },
    { pattern: /\b(needle valve|plug valve|knife gate|diaphragm valve|pinch valve|cryogenic valve|bellows seal|choke valve|rotary joint|sight flow|pressure gauge|manifold|monoflange|double.block|dbb|solenoid valve)\b/, name: "specialist valve or flow equipment", purpose: "an application-specific duty", details: "fluid, temperature, operating pressure, size, connection, required function, actuation or control needs, and any specified material or standard" },
  ];
  const family = knownFamilies.find((item) => item.pattern.test(q));
  if (family) {
    const material = /\b(cast steel|carbon steel|stainless steel|ss(?:\s*\d{3})?|cs)\b/.exec(q)?.[0];
    const classRef = /\b(?:class|asa|asme)\s*\d{2,4}\b/i.exec(q)?.[0];
    const connection = /\b(flanged|screwed|threaded|wafer|lug|butt.weld|socket.weld)\b/i.exec(q)?.[0];
    const supplied = [material, classRef, connection].filter(Boolean).join(", ");
    return `I understand you’re asking about a ${[material, family.name, classRef, connection].filter(Boolean).join(" ")}${supplied ? ` (${supplied} noted)` : ""}. A ${family.name} is commonly used for ${family.purpose}. To prepare a useful shortlist, please share ${family.details}. I can record partial details; the exact ValvTech model, material compatibility and pressure/temperature limits must be checked against approved documents by engineering.`;
  }
  if (/\b(cast steel|carbon steel|stainless steel|ss\s*\d{3}|cs)\b/.test(q)) return "I’ve noted the requested material family. Which valve or equipment type do you need, and what is the service fluid? Size, operating pressure, temperature and end connection will help form the enquiry. The exact grade and suitability must be verified against approved documents.";
  if (/size|dn|nps|material|grade|pressure|rating|seat|bore|end connection|operation|application/.test(q)) return "Thanks—that helps. To narrow this down, please provide the valve type and fluid/medium, then any details you have for size (DN/NPS), operating pressure, temperature, end connection and quantity. You can send partial information; I’ll identify what’s still missing. Final material compatibility and pressure-temperature rating need confirmation against the approved datasheet.";
  if (/types|range|catalog|catalogue|valves|products/.test(q)) return "The catalogue includes ball, gate, globe, butterfly, check and control valves; strainers, steam traps, rotary joints, sight-flow indicators, gauges and instrumentation equipment are also listed as reference families. Exact ValvTech availability and approved ratings must be verified from company records.";
  return "I can help with product discovery and prepare a technical enquiry. Tell me the valve or equipment type, fluid/medium, size, operating pressure, temperature, material requirements, end connection and quantity. I'll separate known catalogue information from details that still need company or engineering verification.";
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin"); const host = request.headers.get("host");
  if (origin && host) { try { if (new URL(origin).host !== host) return NextResponse.json({ error: "Request origin not allowed." }, { status: 403 }); } catch { return NextResponse.json({ error: "Invalid request origin." }, { status: 403 }); } }
  let body: unknown; try { body = await request.json(); } catch { return NextResponse.json({ error: "Send a valid message." }, { status: 400 }); }
  const raw = body && typeof body === "object" ? (body as { messages?: unknown }).messages : null;
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 12) return NextResponse.json({ error: "Conversation is invalid." }, { status: 400 });
  const messages: ChatMessage[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const m = item as Record<string, unknown>;
    if ((m.role !== "user" && m.role !== "assistant") || typeof m.content !== "string" || !m.content.trim() || m.content.length > 1500) continue;
    messages.push({ role: m.role, content: m.content.trim() });
  }
  if (!messages.length || messages[messages.length - 1].role !== "user") return NextResponse.json({ error: "Enter a message to continue." }, { status: 400 });
  let runtimeEnv: Record<string, unknown> | undefined;
  try { runtimeEnv = getCloudflareContext().env as unknown as Record<string, unknown>; } catch { /* Local Next.js development uses .env.local. */ }
  const approvedRecords = await loadApprovedRecords(runtimeEnv);
  const question = messages[messages.length - 1].content;
  const liveReply = approvedRecordReply(question, approvedRecords);
  try {
    // Valson runs on Cloudflare Workers AI. No OpenAI endpoint, API key or external AI provider.
    const ai = (runtimeEnv as { AI?: { run: (model: string, input: Record<string, unknown>) => Promise<unknown> } } | undefined)?.AI;
    if (!ai) {
      return NextResponse.json({ reply: liveReply || catalogueReply(question), mode: liveReply ? "catalogue-records" : "catalogue", aiUnavailable: true });
    }
    const systemPrompt = `You are Valson, ValvTech's industrial product and application assistant. Your manner is calm, composed, respectful, confident and precise—like a senior engineering professional. Be courteous and quietly assured, never childish, overfamiliar, boastful, aggressive or theatrical. Be concise, commercially useful and technically careful. Use the catalogue below only as website portfolio context; never imply stock, manufacturing, certification or availability unless an approved record explicitly confirms it. Never invent model numbers, prices, MOQ, brands, subsidiary names, grades, pressure/temperature ratings, standards, dimensions, certifications or lead times. Use only approved records for commercial and technical facts. If data is absent, say it is unverified and collect requirements for an enquiry. For safety-critical selection, sizing, pressure boundaries and material compatibility, require qualified engineering review and the approved datasheet; never give final engineering approval. Catalogue: ${catalogue.join(" ")}. Approved company/product records: ${JSON.stringify(approvedRecords || {})}`;
    const result = await ai.run("@cf/meta/llama-3.1-8b-instruct", {
      messages: [
        { role: "system", content: systemPrompt },
        ...messages.map((message) => ({ role: message.role, content: message.content }))
      ],
      max_tokens: 700,
      temperature: 0.2
    }) as { response?: unknown } | string;
    const reply = typeof result === "string" ? result : result?.response;
    if (typeof reply !== "string" || !reply.trim()) throw new Error("Cloudflare Workers AI returned an empty response");
    return NextResponse.json({ reply: reply.trim(), mode: "cloudflare-workers-ai" });
  } catch (error) {
    console.error("Valson Cloudflare Workers AI unavailable", error);
    return NextResponse.json({ reply: liveReply || catalogueReply(question), mode: liveReply ? "catalogue-records" : "catalogue", aiUnavailable: true });
  }
}
