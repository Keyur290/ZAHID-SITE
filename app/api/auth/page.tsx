"use client";

import { useEffect, useMemo, useState, useRef } from "react";
import {
  ArrowRight, ArrowUpRight, Menu, X, ShieldCheck, Factory, Gauge, Sun, Moon,
  Boxes, FlaskConical, Bot, BarChart3, Search, CheckCircle2,
  Cpu, Mail, Phone, MapPin, Workflow, Wrench, Activity,
  ChevronLeft, ChevronRight, SlidersHorizontal, MoveUpRight, ZoomIn, ZoomOut, Maximize2, RotateCcw
} from "lucide-react";
import BrandLockup from "../../../components/brand-lockup";

type Product = {
  name: string;
  family: string;
  description: string;
  image: string;
  specs: string[];
  priceReference?: { display: string; note: string; sources: { label: string; url: string }[] };
};

const products: Product[] = [
  { name: "Cast Steel Ball Valve · Flanged", family: "Ball valves", description: "Quarter-turn isolation for industrial process and utility services. Confirm body material, trim, pressure class and end connection against the application.", image: "https://www.emerson.com/is/image/emerson/a-k-ball-series-194-floating-ball-valve-stainless-steel-1", specs: ["Cast steel body", "Flanged ends", "Pressure class: confirm per order"], priceReference: { display: "₹1,155–₹1,450 / piece", note: "Third-party Indian listings: examples include 1 in WCB, Class 150, flanged manual valve. Size, design and vendor change the price.", sources: [{ label: "Asten Controls — ₹1,155/piece", url: "https://www.indiamart.com/astencontrols/ball-valve.html" }, { label: "K S Valves — ₹1,450/piece", url: "https://www.indiamart.com/ksvalves/ball-valve.html" }] } },
  { name: "SS Globe Valve · Flanged ASA 150", family: "Globe valves", description: "Linear-motion valve for throttling and shut-off duties. Final trim, seat and temperature limits require engineering confirmation.", image: "https://www.tianyuvalves.com/wp-content/uploads/2024/10/3-1728951767.webp", specs: ["Stainless steel", "Flanged ends", "ASME Class 150 reference"], priceReference: { display: "₹3,300–₹4,360 / piece", note: "Third-party Indian listings for flanged SS globe valves; published examples vary by SS grade, size and supplier. Treat as a market comparison only.", sources: [{ label: "House of Industrial Valves — ₹3,300/piece", url: "https://www.houseofindustrialvalves.com/steel-globe-valve.html" }, { label: "Flow Line Valves — ₹4,360/piece", url: "https://www.flowlinevalveandcontrol.com/globe-valve.html" }] } },
  { name: "SS Globe Valve · Screwed Ends", family: "Globe valves", description: "Screwed-end stainless steel globe valve variant for compatible process services. Confirm size, material grade, pressure-temperature rating and thread standard from the approved datasheet.", image: "https://valvefittingstore.com/cdn/shop/files/800px_1-GlobeNPTSS.jpg?v=1708017895&width=1445", specs: ["Stainless steel", "Screwed ends", "Thread and rating to confirm"], priceReference: { display: "₹900–₹1,650 / piece", note: "Published Indian listing references for screwed-end stainless-steel globe-valve configurations; confirm exact model, size, grade, thread and rating before comparison.", sources: [{ label: "House of Industrial Valves · ₹900/piece", url: "https://www.houseofindustrialvalves.com/steel-globe-valve.html" }, { label: "TradeIndia · ₹1,650/piece", url: "https://www.tradeindia.com/products/ss-globe-valves-c2628153.html" }] } },
  { name: "SS Globe Valve · Flanged ASA 300", family: "Globe valves", description: "Higher-class flanged globe-valve variant. The displayed image is a family reference; exact Class 300 configuration and dimensions must be confirmed against the approved product drawing.", image: "https://img.jeawincdn.com/resource/upfiles/244/images/products/industrial-valves/globe-valves/bs-1873-globe-valve-asme-b16-34-a351-cf3m-3-in-cl300-rf_0eAcjw.jpg", specs: ["Stainless steel", "Flanged ends", "ASME Class 300 variant — verify datasheet"] },
  { name: "SS Gate Valve · Flanged ASA 150", family: "Gate valves", description: "Full-bore isolation design for on/off service. Configuration and dimensions are confirmed against the approved datasheet.", image: "https://www.kairuitevalves.com/data/watermark/main/20240229/65dff962cc364_.webp", specs: ["Stainless steel", "Flanged ends", "ASME Class 150 reference"] },
  { name: "SS Butterfly Valve", family: "Butterfly valves", description: "Compact quarter-turn flow isolation for suitable industrial applications. Seat material and actuation are application-dependent.", image: "https://5.imimg.com/data5/SELLER/Default/2025/10/550317529/ND/KN/DX/3468153/butterfly-valve-250x250.jpeg", specs: ["Body / disc / seat options", "Wafer or lug options", "Manual or actuated options"] },
  { name: "Y-Type Strainer · SS / CS", family: "Strainers", description: "Pipeline debris protection with removable screen. Mesh, pressure class and connection details are specified per duty.", image: "https://www.yerdenisitma.com.tr/idea/ml/17/myassets/products/754/caleffi-579-y-tipi-filtre.webp?revision=1749825511", specs: ["Y-pattern body", "SS / CS options", "Screen mesh by application"] },
  { name: "Swing Check Valve · NRV", family: "Check valves", description: "Non-return protection designed to reduce reverse flow. Installation orientation and cracking / pressure-loss data must be confirmed.", image: "https://img500.exportersindia.com/product_images/bc-500/2022/9/8853942/swing-check-valve-1663136833-6537899.jpeg", specs: ["Swing / wafer options", "SS / CS options", "End connection by selection"] },
  { name: "Steam Trap Assemblies", family: "Steam traps", description: "Condensate discharge and steam-loss control solutions selected to suit load, pressure and process conditions.", image: "https://www.fagerberg.dk/Files/Images/Products/GestraBK282937/GestraBK282937.jpg", specs: ["Float / thermodynamic options", "Duty-based sizing", "Operating conditions required"] },
  { name: "Forged Steel Globe Valve", family: "Forged steel valves", description: "Compact forged construction for selected high-pressure services. Exact class, bore, bonnet and trim require confirmation.", image: "https://www.joepaivalve.com/upload/8225/manual-straight-globe-valve-with-good-anti-scuffing-properties-31774.jpg", specs: ["Forged construction", "Globe configuration", "Class and trim by specification"] },
  { name: "Rotary Joints", family: "Rotary joints", description: "Rotating union solutions for transferring media between stationary and rotating equipment. Media, speed and pressure are essential inputs.", image: "https://img.directindustry.com/pt/images_di/photo-g/235107-21073553.jpg", specs: ["Media-specific seals", "Speed / pressure dependent", "Connection by equipment"] },
  { name: "Sight Flow Indicators", family: "Sight flow indicators", description: "Visual process-flow monitoring through a suitable sight window. Materials, glass type and operating limits must be engineered.", image: "https://5.imimg.com/data5/SELLER/Default/2023/10/353663695/AY/MA/TX/35264654/ms-jacketed-double-window-sight-flow-indicator-sight-glass-1000x1000.jpg", specs: ["Single / double window", "Body and glass options", "Temperature / pressure limits by design"] },
  { name: "Industrial Pressure Gauges", family: "Pressure gauges", description: "Industrial pressure measurement for process monitoring. Model, dial range, accuracy, process connection and wetted materials require confirmation.", image: "https://cdn11.bigcommerce.com/s-ca10qrhzok/images/stencil/1280x1280/products/232752/340941/wika-50650670-mechanical-pressure-gauge-lrg__57762.1665569556.jpg?c=1", specs: ["Dial and range options", "Connection by selection", "Accuracy class to confirm"] },
  { name: "Control Valves & Actuators", family: "Control valves", description: "Modulating and automated flow-control assemblies selected from process data and control requirements.", image: "https://emidas-thai-production.s3.ap-southeast-7.amazonaws.com/machine_thumbnail/2889/2fc1fc3faac7bd34cce7d4005c14499b_thumb_1766945631_CkLJTk.jpg", specs: ["Pneumatic / electric options", "Sizing from process data", "Fail action by control philosophy"] },
];


// Broader product-family discovery catalogue. These are product-type references, not claims of stock or approved ValvTech models.
const extendedProducts: Product[] = [
  { name: "Plug Valves", family: "Plug valves", description: "Quarter-turn isolation family. Lubricated, sleeved and non-lubricated designs require service-specific review.", image: "https://flowserve.widen.net/content/jy0cgjbkz1/jpeg/DynamicBalance-steel.jpeg", specs: ["Plug / sleeve configuration", "Material and pressure class unverified", "Application review required"] },
  { name: "Knife Gate Valves", family: "Knife gate valves", description: "Gate-style isolation for selected slurry, solids-handling and utility duties.", image: "https://image.made-in-china.com/365f3j00WvhqQTsEnJon/Hand-Wheel-Manual-Operated-CF8m-Ductile-Iron-Knife-Gate-Valve.webp", specs: ["Unidirectional / bidirectional options", "Body, gate and seat to confirm", "Slurry suitability requires review"] },
  { name: "Diaphragm Valves", family: "Diaphragm valves", description: "Isolation and control family used where lining, diaphragm and media compatibility are critical.", image: "https://image.made-in-china.com/202f0j00dyobHNumiFkz/Sanitary-Stainless-Steel-SS304-SS316L-Manual-Diaphragm-Valve.webp", specs: ["Weir / straight-through patterns", "Diaphragm material to confirm", "Media compatibility review"] },
  { name: "Pinch Valves", family: "Pinch valves", description: "Sleeve-based flow isolation for selected abrasive or solids-bearing services.", image: "https://5.imimg.com/data5/SELLER/Default/2024/2/389644629/AX/VT/JS/2141314/industrial-pinch-valve-250x250.jpeg", specs: ["Sleeve material to confirm", "Manual / actuated options", "Pressure and vacuum limits unverified"] },
  { name: "Lift Check Valves", family: "Lift check valves", description: "Non-return valve family for compatible piping layouts and flow conditions.", image: "https://image.made-in-china.com/2f0j00UlJkpRofgGqO/304-316-Stainless-Steel-Lift-Check-Valve-Flange-Check-Valve.jpg", specs: ["Horizontal / vertical suitability", "Cracking pressure to confirm", "Pressure loss requires datasheet"] },
  { name: "Wafer Check Valves", family: "Wafer check valves", description: "Compact between-flange non-return configurations, including swing and dual-plate types.", image: "https://www.ritag.com/fileadmin/_processed_/3/8/csm_OK_RITAG2015_002_213007ae55.jpg", specs: ["Wafer / dual-plate designs", "Face-to-face and class to confirm", "Installation orientation matters"] },
  { name: "Dual Plate Check Valves", family: "Dual plate check valves", description: "Spring-assisted non-return design for suitable pipeline services.", image: "https://cpimg.tistatic.com/08157474/b/4/Dual-Plates-Wafer-Check-Valve.jpg", specs: ["Disc and spring materials to confirm", "Flange compatibility required", "Dynamic performance unverified"] },
  { name: "Axial / Nozzle Check Valves", family: "Axial check valves", description: "Specialised non-return configurations for selected high-performance applications.", image: "https://image.made-in-china.com/2f0j00FhOUWmvBQKor/High-Quality-DIN-Flanged-No-Slam-Nozzle-Silent-Axial-Flow-Check-Valve.jpg", specs: ["Flow and surge analysis required", "Exact design availability unverified", "Engineering review required"] },
  { name: "Pressure Reducing Valves", family: "Pressure reducing valves", description: "Pressure-control equipment selected against upstream/downstream conditions and flow demand.", image: "https://flows-flowstar-gob2b.b-cdn.net/imagecache/096ae965-ba19-4b48-9965-b3e0013fce5c/Bailey-Birkett-G4-Pressure-Reducing-Valve---Fig-2046_1000x1000.png", specs: ["Set pressure and flow range required", "Pilot / direct acting to confirm", "No rating implied"] },
  { name: "Safety & Relief Valves", family: "Safety relief valves", description: "Overpressure protection equipment requiring certified sizing and application-specific review.", image: "https://indonesian.shgongboshi.com/photo/pt110661405-emerson_crosby_h_series_spring_safety_valve_pressure_relief_valve.jpg", specs: ["Set pressure and capacity calculation", "Applicable code and certification to verify", "Qualified engineering approval essential"] },
  { name: "Vacuum Relief Valves", family: "Vacuum relief valves", description: "Pressure/vacuum protection family for tanks and compatible process systems.", image: "https://www.emerson.com/is/image/emerson/prod_as_enar_851-1", specs: ["Set vacuum / pressure required", "Capacity and materials to verify", "Application review essential"] },
  { name: "Solenoid Valves", family: "Solenoid valves", description: "Electrically actuated on/off valve family for compatible media and control systems.", image: "https://assets.rs-online.com/image/upload/v1772470987/74449417.jpg", specs: ["Normally open / closed", "Voltage, coil and seal to confirm", "Media and pressure limits unverified"] },
  { name: "Needle Valves", family: "Needle valves", description: "Fine flow regulation and instrumentation isolation family.", image: "https://www.tienda.slokmexico.com/cdn/shop/files/101_fa30360c-c22f-4841-a95d-e53a4b5d1682.png?v=1720119043&width=1445", specs: ["Straight / angle patterns", "Tip, stem and seat material to confirm", "Thread / tube connection to specify"] },
  { name: "Gauge & Instrument Manifolds", family: "Manifold valves", description: "Instrument isolation and equalisation assemblies for pressure measurement systems.", image: "https://image.made-in-china.com/2f0j00ikObLDJHPdqA/5-Way-Manifold-Valve-5-Valve-Manifolds-for-Rosemount-Transmitter-Stainless-Steel-Manifolds.jpg", specs: ["2 / 3 / 5 valve arrangements", "Process connection to confirm", "Material and pressure rating unverified"] },
  { name: "Monoflange & DBB Assemblies", family: "DBB and monoflange valves", description: "Compact isolation assemblies for selected instrumentation and process interfaces.", image: "https://image.made-in-china.com/2f0j00TJuVhjAEYgrp/Hikelok-Dbb3-Series-Monoflange-Double-Block-Bleed-Valves-SS316.jpg", specs: ["Configuration-specific design", "Materials and connections to confirm", "Drawing approval required"] },
  { name: "Basket Strainers", family: "Basket strainers", description: "Pipeline filtration family for applications requiring accessible basket elements.", image: "https://5.imimg.com/data5/SELLER/Default/2023/4/304409106/HH/SZ/TJ/3468153/ms-fabricated-basket-strainer-500x500.jpg", specs: ["Mesh / perforation to specify", "Basket capacity and pressure drop to calculate", "Body material to confirm"] },
  { name: "Duplex Strainers", family: "Duplex strainers", description: "Changeover filtration arrangement for selected continuous-operation duties.", image: "https://cdn11.bigcommerce.com/s-rsvmdxl/images/stencil/1280x1280/products/83537/142362/TFCDS596SS0150__93728__37448.1770402603.jpg?c=2", specs: ["Changeover arrangement to confirm", "Mesh and flow capacity required", "Differential pressure monitoring option"] },
  { name: "Thermostatic Steam Traps", family: "Thermostatic steam traps", description: "Steam trap family using temperature-responsive operating elements.", image: "https://media.rs-online.com/image/upload/bo_1.5px_solid_white%2Cb_auto%2Cc_pad%2Cdpr_2%2Cf_auto%2Ch_399%2Cq_auto%2Cw_710/c_pad%2Ch_399%2Cw_710/F3656319-02?pgw=1", specs: ["Condensate load required", "Operating pressure and backpressure required", "Element and body material to confirm"] },
  { name: "Float & Thermodynamic Steam Traps", family: "Steam trap variants", description: "Steam trap configurations selected by load, pressure, air venting and process duty.", image: "https://ebora.nl/resize/ft43h_14401265727693.jpg/0/1100/True/spirax-sarco-gesloten-vlottercondenspotten-ft43h-10tv-dn50-pn16-gg25-horizontaal-drukbereik-0-10bar-1870050200.jpg", specs: ["Float / thermodynamic options", "Capacity calculation required", "Exact model unverified"] },
  { name: "Cryogenic Valves", family: "Cryogenic valves", description: "Low-temperature valve family requiring extended bonnet and material suitability assessment.", image: "https://www.acevflowcontrol.com/Uploads/pro/Cryogenic-Globe-Valve.23.3-3.jpg", specs: ["Minimum design temperature required", "Bonnet and packing design to verify", "Cryogenic qualification unverified"] },
  { name: "Bellows Seal Valves", family: "Bellows seal valves", description: "Stem-sealing design family for selected fugitive-emission-sensitive duties.", image: "https://bermo.com.br/arquivos/produtos/imagens_adicionais/i000001646_Valvula_Bloqueio_ARI-FABA-Supra-C.jpg", specs: ["Bellows material and cycle life to verify", "Pressure-temperature envelope unverified", "Applicable standards to confirm"] },
  { name: "Choke Valves", family: "Choke valves", description: "Specialised flow restriction and pressure-control family for demanding process conditions.", image: "https://image.made-in-china.com/2f0j00pdVhEevWLobn/API-6A-High-Quality-Manual-Adjustable-Choke-Valve.webp", specs: ["Flow coefficient and trim sizing required", "Erosion / cavitation review", "Service-specific engineering required"] },
];
const allProducts = [...products, ...extendedProducts];

const capabilities = [
  { icon: Factory, title: "Manufacturing", text: "A controlled route card can govern material receipt, heat identity, casting or forging review, CNC turning and milling, drilling, facing, deburring, surface preparation, component finishing and assembly. Each operation is linked to an approved drawing, work instruction, in-process check and authorised release." },
  { icon: ShieldCheck, title: "Quality & testing", text: "A product-specific inspection and test plan connects material certificates, heat and batch traceability, PMI where specified, dimensional reports, calibrated instruments, assembly verification, shell and seat-leak tests, non-conformance closure and final release. API 598 or ISO 5208 is applied only where specified and appropriate to the valve." },
  { icon: Workflow, title: "Engineering", text: "A documented selection review captures medium and concentration, design and operating pressure, temperature, flow and shut-off duty, size, material compatibility, pressure class, end connection, actuation, face-to-face and applicable design standards. Drawings, calculations and datasheets remain under revision control." },
  { icon: BarChart3, title: "Business intelligence", text: "Role-based operational views connect enquiry qualification, quotation revision and approval, order status, material availability, inventory movements, work-order milestones, inspection outcomes, dispatch readiness, audit history and management KPIs." },
];

const heroSlides = [products[0], products[1], products[4]];

function ProductImage({ product, className = "", priority = false }: { product: Product; className?: string; priority?: boolean }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={`product-visual ${className}`}>
      {product.image && !failed ? (
        <img src={product.image} alt={`${product.name} — representative industrial product photograph`} loading={priority ? "eager" : "lazy"} decoding="async" fetchPriority={priority ? "high" : "auto"} onError={() => setFailed(true)} />
      ) : (
        <div className="photo-pending"><span>PRODUCT PHOTOGRAPH</span><strong>Verified image pending</strong><small>No illustration or substitute image is displayed.</small></div>
      )}
    </div>
  );
}

function ProductViewer({ product }: { product: Product }) {
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [failed, setFailed] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ x: number; y: number; offsetX: number; offsetY: number } | null>(null);
  const reset = () => { setZoom(1); setOffset({ x: 0, y: 0 }); };
  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (zoom <= 1) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { x: event.clientX, y: event.clientY, offsetX: offset.x, offsetY: offset.y };
  };
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    setOffset({ x: dragRef.current.offsetX + event.clientX - dragRef.current.x, y: dragRef.current.offsetY + event.clientY - dragRef.current.y });
  };
  const onPointerUp = () => { dragRef.current = null; };
  const fullscreen = () => {
    const node = stageRef.current;
    if (!node) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (node.requestFullscreen) void node.requestFullscreen();
  };
  return (
    <div className="product-viewer">
      <div className={`product-viewer-stage${zoom > 1 ? " is-zoomed" : ""}`} ref={stageRef} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
        {product.image && !failed ? <img src={product.image} alt={`${product.name} — product reference photograph`} loading="eager" decoding="async" fetchPriority="high" style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})` }} onError={() => setFailed(true)} draggable={false} /> : <div className="photo-pending"><span>PRODUCT PHOTOGRAPH</span><strong>Verified image pending</strong><small>No illustration or substitute image is displayed.</small></div>}
      </div>
      <div className="viewer-controls" aria-label="Product photo controls">
        <button type="button" onClick={() => setZoom((z) => Math.max(1, +(z - 0.25).toFixed(2)))} aria-label="Zoom out" disabled={zoom <= 1}><ZoomOut size={17} /></button>
        <span>{Math.round(zoom * 100)}%</span>
        <button type="button" onClick={() => setZoom((z) => Math.min(2.5, +(z + 0.25).toFixed(2)))} aria-label="Zoom in" disabled={zoom >= 2.5}><ZoomIn size={17} /></button>
        <button type="button" onClick={reset} aria-label="Reset zoom"><RotateCcw size={16} /></button>
        <button type="button" onClick={fullscreen} aria-label="View photo fullscreen"><Maximize2 size={16} /></button>
      </div>
      <p className="viewer-note">Interactive photo inspection · zoom, pan and fullscreen. True AR/3D placement requires a verified product CAD model (GLB/USDZ).</p>
    </div>
  );
}

export default function Home() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [activeFamily, setActiveFamily] = useState("All products");
  const [search, setSearch] = useState("");
  const [activeHero, setActiveHero] = useState(0);
  const [catalogProducts, setCatalogProducts] = useState<Product[]>(allProducts);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [form, setForm] = useState({ name: "", email: "", company: "", product: "", message: "" });
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState("");
  const heroTouchStart = useRef<number | null>(null);

  const families = useMemo(() => ["All products", ...Array.from(new Set(catalogProducts.map((product) => product.family)))], [catalogProducts]);
  const visibleProducts = useMemo(() => catalogProducts.filter((product) =>
    (activeFamily === "All products" || product.family === activeFamily) &&
    `${product.name} ${product.family} ${product.description}`.toLowerCase().includes(search.trim().toLowerCase())
  ), [catalogProducts, activeFamily, search]);

  // Light is the intentional first-visit default; saved preference is restored after hydration.
  useEffect(() => {
    const saved = window.localStorage.getItem("valvtech-theme");
    if (saved === "dark" || saved === "light") setTheme(saved);
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/products", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Catalogue API unavailable");
        if (!Array.isArray(data)) throw new Error("Unexpected catalogue response");
        if (data.length === 0) return;
        const normalized = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
        const mapped: Product[] = data.map((row: Record<string, unknown>) => {
          const name = String(row.name || "Unnamed product");
          const reference = allProducts.find((item) => normalized(item.name) === normalized(name));
          const description = String(row.description || row.summary || reference?.description || "Technical details are available on request and must be confirmed against the approved datasheet.");
          return {
            name,
            family: reference?.family || "Other products",
            description,
            image: reference?.image || "",
            specs: reference?.specs || ["Material and grade: confirm from approved datasheet", "Size and pressure class: confirm for application", "End connections and standards: confirm before order"],
            priceReference: reference?.priceReference,
          };
        });
        if (active) setCatalogProducts(mapped);
      })
      .catch(() => { /* Local reference catalogue remains available when Supabase is not configured. */ });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem("valvtech-theme", theme);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#101923" : "#ffffff");
  }, [theme]);

  const toggleTheme = () => setTheme((current) => current === "light" ? "dark" : "light");

  useEffect(() => {
    const syncTheme = () => setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
    window.addEventListener("valvtech-theme-change", syncTheme);
    return () => window.removeEventListener("valvtech-theme-change", syncTheme);
  }, []);

  useEffect(() => {
    heroSlides.forEach((product) => { if (product.image) { const image = new Image(); image.src = product.image; } });
  }, []);

  useEffect(() => {
    const nodes = document.querySelectorAll<HTMLElement>("[data-reveal]");
    if (!("IntersectionObserver" in window)) {
      nodes.forEach((node) => node.classList.add("is-visible"));
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -36px 0px" });
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [activeFamily, search, catalogProducts]);

  useEffect(() => {
    if (!selectedProduct) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelectedProduct(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [selectedProduct]);

  const closeMenu = () => setMobileOpen(false);
  const chooseProduct = (product: Product) => {
    setForm((current) => ({ ...current, product: product.name }));
    setSelectedProduct(null);
    window.location.hash = "contact";
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSending(true);
    setNotice("");
    try {
      const response = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, need: form.product || "General enquiry", message: form.message }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to submit enquiry.");
      setNotice("Your enquiry has been received.");
      setForm({ name: "", email: "", company: "", product: "", message: "" });
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Submission failed. Please try again.");
    } finally {
      setSending(false);
    }
  };

  const featuredSlides = catalogProducts.length ? catalogProducts.slice(0, Math.min(3, catalogProducts.length)) : heroSlides;
  const slide = featuredSlides[activeHero % featuredSlides.length];

  return (
    <main className="site-shell">
      <div className="announcement-bar">
        <span className="announcement-pulse" />
        <span>ENGINEERING-LED FLOW CONTROL</span>
        <span className="announcement-divider">/</span>
        <span>INDUSTRIAL VALVES & PROCESS EQUIPMENT</span>
        <a href="#products">Explore portfolio <ArrowUpRight size={14} /></a>
      </div>

      <header className="site-header">
        <a className="brand" href="#home" aria-label="ValvTech home"><BrandLockup /></a>
        <button className="menu-toggle" onClick={() => setMobileOpen((open) => !open)} aria-label={mobileOpen ? "Close navigation" : "Open navigation"} aria-expanded={mobileOpen}>
          {mobileOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
        <nav className={`site-nav${mobileOpen ? " nav-open" : ""}`} aria-label="Main navigation">
          <a href="#company" onClick={closeMenu}>Company</a>
          <a href="#products" onClick={closeMenu}>Products</a>
          <a href="#manufacturing" onClick={closeMenu}>Capabilities</a>
          <a href="#quality" onClick={closeMenu}>Quality</a>
          <a href="#intelligence" onClick={closeMenu}>Technology</a>
          <button className="theme-toggle" type="button" onClick={toggleTheme} aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`} aria-pressed={theme === "dark"}>{theme === "light" ? <Moon size={18} /> : <Sun size={18} />}</button>
          <a className="nav-login" href="/auth" onClick={closeMenu}>Client login</a>
          <a className="nav-cta" href="#contact" onClick={closeMenu}>Start an enquiry <ArrowUpRight size={15} /></a>
        </nav>
      </header>

      <section className="hero-v2" id="home">
        <video className="hero-video-bg" autoPlay muted loop playsInline preload="auto" poster="https://images.pexels.com/videos/32065794/bright-light-close-up-contact-dynamics-32065794.jpeg?auto=compress&dpr=1&h=750&w=1260" aria-label="Close-up industrial metal grinding process with sparks" onCanPlay={(event) => { const video = event.currentTarget; if (video.paused) void video.play().catch(() => undefined); }} onError={(event) => { event.currentTarget.dataset.videoError = "true"; }}>
          <source src="https://videos.pexels.com/video-files/32065794/32065794-uhd_3840_2160_30fps.mp4" type="video/mp4" />
        </video>
        <div className="hero-v2-grid" />
        <div className="hero-v2-copy" data-reveal>
          <div className="eyebrow"><span /> FLOW CONTROL, RE-ENGINEERED</div>
          <h1>Precision in motion.<br /><em>Confidence in control.</em></h1>
          <p className="hero-v2-lead">Industrial valves and process equipment, brought together through clear technical information, application-led selection and a more intelligent customer experience.</p>
          <div className="hero-v2-actions">
            <a className="button-primary" href="#products">Explore products <ArrowRight size={17} /></a>
            <a className="button-quiet" href="#company" onClick={(event) => { event.preventDefault(); document.getElementById("company")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>Discover ValvTech <MoveUpRight size={16} /></a>
          </div>
          <div className="hero-trust-row">
            <span><ShieldCheck size={17} /> Specification-led selection</span>
            <span><Activity size={17} /> Application-first support</span>
          </div>
        </div>

        <div className="hero-v2-media" data-reveal>
          <div className="hero-product-frame"
            onTouchStart={(event) => { heroTouchStart.current = event.touches[0]?.clientX ?? null; }}
            onTouchEnd={(event) => {
              const start = heroTouchStart.current;
              const end = event.changedTouches[0]?.clientX;
              heroTouchStart.current = null;
              if (start === null || end === undefined) return;
              const delta = end - start;
              if (Math.abs(delta) > 45) setActiveHero((index) => (index + (delta < 0 ? 1 : featuredSlides.length - 1)) % featuredSlides.length);
            }}
          >
            <img key={slide.image} src={slide.image} alt={slide.name} />
            <div className="hero-image-overlay" />
            <div className="hero-media-top"><span>FEATURED EQUIPMENT</span><span>0{(activeHero % featuredSlides.length) + 1} / 0{featuredSlides.length}</span></div>
            <div className="hero-media-caption"><span>{slide.family}</span><strong>{slide.name}</strong><button onClick={() => setSelectedProduct(slide)}>View product <ArrowUpRight size={15} /></button></div>
          </div>
          <div className="hero-slider-controls" aria-label="Featured product slides">
            <span>DISCOVER THE RANGE</span>
            <div>
              <button onClick={() => setActiveHero((index) => (index + featuredSlides.length - 1) % featuredSlides.length)} aria-label="Previous featured product"><ChevronLeft size={17} /></button>
              <button onClick={() => setActiveHero((index) => (index + 1) % featuredSlides.length)} aria-label="Next featured product"><ChevronRight size={17} /></button>
            </div>
          </div>
        </div>
        <div className="hero-bottom-line"><span>ENGINEERING</span><i /><span>MANUFACTURING</span><i /><span>QUALITY</span><i /><span>INTELLIGENCE</span></div>
      </section>

      <section className="proof-strip" aria-label="ValvTech approach">
        <span>BUILT AROUND THE APPLICATION</span><i />
        <span>TECHNICAL CLARITY</span><i />
        <span>RESPONSIBLE ENGINEERING</span><i />
        <span>CONNECTED WORKFLOWS</span>
      </section>

      <section className="section-v2 company-v2" id="company">
        <div className="section-kicker" data-reveal><span>01</span> THE ValvTech APPROACH</div>
        <div className="editorial-heading" data-reveal>
          <h2>Industrial thinking.<br /><em>Intuitive by design.</em></h2>
          <div><p className="editorial-lead">A clearer way to discover, specify and enquire about industrial flow-control equipment.</p><p>ValvTech brings product information, technical conversations and connected business workflows into one considered digital platform. Capability statements and compliance claims remain subject to verification.</p></div>
        </div>
        <div className="capability-grid-v2">
          {capabilities.map(({ icon: Icon, title, text }, index) => (
            <article className="capability-v2" key={title} data-reveal style={{ transitionDelay: `${index * 70}ms` }}>
              <div className="capability-topline"><span>0{index + 1}</span><Icon size={22} /></div>
              <h3>{title}</h3><p>{text}</p><ArrowUpRight className="capability-arrow" size={18} />
            </article>
          ))}
        </div>
      </section>

      <section className="catalog-v2" id="products">
        <div className="section-v2 catalog-inner-v2">
          <div className="section-kicker" data-reveal><span>02</span> PRODUCT PORTFOLIO</div>
          <div className="catalog-heading" data-reveal>
            <div><h2>Find the right fit.<br /><em>Start with the details.</em></h2></div>
            <p>Explore the portfolio by product family or search by name. Open a product for its overview and technical considerations, then send an application-specific enquiry.</p>
          </div>
          <div className="catalog-toolbar" data-reveal>
            <div className="catalog-filter-label"><SlidersHorizontal size={16} /><span>FILTER BY FAMILY</span></div>
            <div className="catalog-filters" role="group" aria-label="Filter products by family">
              {families.map((family) => <button key={family} className={activeFamily === family ? "catalog-filter active" : "catalog-filter"} onClick={() => setActiveFamily(family)}>{family}</button>)}
            </div>
            <label className="catalog-search"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search the catalogue" aria-label="Search products" />{search && <button type="button" onClick={() => setSearch("")} aria-label="Clear search"><X size={15} /></button>}</label>
          </div>
          <div className="catalog-result-line"><span>{visibleProducts.length} PRODUCTS</span><span>{activeFamily === "All products" ? "FULL PORTFOLIO" : activeFamily.toUpperCase()}</span></div>
          <div className="product-grid-v2">
            {visibleProducts.map((product, index) => (
              <article className="product-card-v2" key={product.name} data-reveal style={{ transitionDelay: `${(index % 3) * 65}ms` }}>
                <button className="product-card-open" onClick={() => setSelectedProduct(product)} aria-label={`View ${product.name}`}>
                  <ProductImage product={product} priority={index < 6} />
                  <span className="product-open-icon"><ArrowUpRight size={18} /></span>
                </button>
                <div className="product-card-copy">
                  <span className="product-family-label">{product.family}</span>
                  <h3>{product.name}</h3>
                  <p>{product.description}</p>
                  <div className="product-card-bottom"><button type="button" onClick={() => setSelectedProduct(product)}>View details <ArrowRight size={15} /></button></div>
                </div>
              </article>
            ))}
          </div>
          {visibleProducts.length === 0 && <div className="catalog-empty"><Search size={25} /><strong>No matching products</strong><span>Try a different search term or clear the selected family.</span><button onClick={() => { setSearch(""); setActiveFamily("All products"); }}>Reset filters</button></div>}
        </div>
      </section>

      <section className="section-v2 capability-showcase" id="manufacturing">
        <div className="section-kicker" data-reveal><span>03</span> CAPABILITIES & PROCESS</div>
        <div className="catalog-heading" data-reveal><div><h2>From specification<br /><em>to solution.</em></h2></div><p>A disciplined production framework—from material identity and controlled machining through assembly, inspection, traceability and dispatch. Each job should be released against an approved drawing, specification and inspection plan.</p></div>
        <div className="process-layout-v2">
          <div className="process-image-v2" data-reveal><img src="https://dynatech.co.in/assets/fac-cnc-shopfloor.jpg" alt="CNC machining and industrial valve manufacturing floor" /><div className="process-image-label"><span>PROCESS OVERVIEW</span><strong>Engineered around performance.</strong></div></div>
          <div className="process-steps-v2">
            {[
              { icon: Factory, title: "Material review & machining", text: "Review purchase specifications, material test certificates and heat identity. Inspect castings or forgings, establish the route card, then perform controlled CNC turning, milling, drilling, facing, deburring and in-process dimensional verification against the approved drawing." },
              { icon: Wrench, title: "Component preparation & assembly", text: "Clean, preserve and identify body, bonnet, stem, disc or ball, seat, gland and packing components. Verify the bill of materials, critical fits, clearances, orientation, torque values and assembly sequence; record deviations before release." },
              { icon: FlaskConical, title: "Inspection & pressure testing", text: "Execute the inspection and test plan: visual and dimensional checks, material/PMI checks where specified, shell and seat-leak tests to the applicable standard, calibrated-instrument verification, witness/hold points and documented non-conformance closure." },
              { icon: Boxes, title: "Identification & dispatch", text: "Verify nameplate and marking, preservation, end protection, packing and dispatch release. Compile the order-linked dossier—material certificates, inspection reports, pressure-test records, approved drawings and final release documents as contractually required." },
            ].map(({ icon: Icon, title, text }, index) => <article key={title} data-reveal><span className="process-number">0{index + 1}</span><Icon size={21} /><div><h3>{title}</h3><p>{text}</p></div><ArrowUpRight size={16} className="process-arrow" /></article>)}
          </div>
        </div>
      </section>

      <section className="quality-v2" id="quality">
        <div className="quality-orbit" />
        <div className="quality-icon-v2"><ShieldCheck size={31} /></div>
        <div className="quality-copy-v2" data-reveal><div className="section-kicker light"><span>04</span> QUALITY & ASSURANCE</div><h2>Trust is built<br /><em>on evidence.</em></h2><p>A controlled quality plan links each purchase requirement to objective evidence. Typical controls include incoming inspection, material certificates and heat traceability, positive material identification where specified, drawing and revision control, dimensional reports, calibrated-gauge status, assembly records, shell and seat-leak testing, non-conformance and corrective-action closure, final release and an indexed manufacturing record book. Test pressure, duration, leakage acceptance and sampling must follow the contractually applicable product and test standards—commonly API 598, ISO 5208 or the specified project standard, as applicable to the valve type and purchase order. No certification or test result is claimed unless supported by a current, verifiable record.</p></div>
        <a className="button-outline-light" href="#contact">Discuss your requirements <ArrowUpRight size={16} /></a>
      </section>

      <section className="section-v2 intelligence-v2" id="intelligence">
        <div className="section-kicker" data-reveal><span>05</span> DIGITAL & INTELLIGENT OPERATIONS</div>
        <div className="catalog-heading" data-reveal><div><h2>Better decisions.<br /><em>Clearer information.</em></h2></div><p>Digital tools should make technical and operational work more transparent. Every insight must be grounded in permission-controlled source data, stated assumptions and reviewable outputs.</p></div>
        <div className="intelligence-grid-v2">
          {[
            { icon: Bot, number: "01 / ASSIST", title: "Valson industrial assistant", text: "Guided product discovery, structured application intake, approved-document retrieval and enquiry preparation—with source-aware answers and clear escalation to engineering." },
            { icon: BarChart3, number: "02 / ANALYSE", title: "Business intelligence", text: "Role-controlled views of enquiry conversion, quotation ageing, order status, stock exposure, production throughput, inspection outcomes and dispatch performance." },
            { icon: Activity, number: "03 / FORECAST", title: "Demand & inventory forecasting", text: "Time-phased demand and replenishment estimates with backtesting, confidence intervals, exception review and visible source-data lineage." },
            { icon: Cpu, number: "04 / OPTIMIZE", title: "Operational performance", text: "Bottleneck trends, overdue-work alerts, stock-risk signals, quality escapes and maintenance indicators—reviewed by accountable staff before action." },
          ].map(({ icon: Icon, number, title, text }) => <article key={number} data-reveal><div className="intelligence-card-top"><Icon size={22} /><span>{number}</span></div><h3>{title}</h3><p>{text}</p><span className="intelligence-card-line" /></article>)}
        </div>
      </section>

      <section className="contact-v2" id="contact">
        <div className="contact-copy-v2" data-reveal>
          <div className="section-kicker light"><span>06</span> START A CONVERSATION</div>
          <h2>Let's solve<br /><em>the flow challenge.</em></h2>
          <p>Share your application, product requirement or technical question. Include the operating conditions that matter so the enquiry can be reviewed with context.</p>
          <div className="contact-detail-v2"><Mail size={17} /><span>Official email to be configured</span></div>
          <div className="contact-detail-v2"><Phone size={17} /><span>Contact number to be configured</span></div>
          <div className="contact-detail-v2"><MapPin size={17} /><span>Company address to be verified</span></div>
        </div>
        <form className="contact-form-v2" onSubmit={submit} data-reveal>
          <div className="form-heading-v2"><span>PRODUCT & APPLICATION ENQUIRY</span><strong>Tell us what you need.</strong><p>Fields marked * are required.</p></div>
          <div className="form-grid-v2">
            <label>Your name *<input required minLength={2} maxLength={120} autoComplete="name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Full name" /></label>
            <label>Work email *<input required type="email" autoComplete="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} placeholder="name@company.com" /></label>
          </div>
          <label>Company<input autoComplete="organization" value={form.company} onChange={(event) => setForm({ ...form, company: event.target.value })} placeholder="Company name" /></label>
          <label>Product / requirement<input value={form.product} onChange={(event) => setForm({ ...form, product: event.target.value })} placeholder="e.g. SS globe valve, ASA 150" /></label>
          <label>Application details *<textarea required minLength={8} value={form.message} onChange={(event) => setForm({ ...form, message: event.target.value })} placeholder="Size, material, pressure, temperature, medium and application..." rows={4} /></label>
          <button className="button-primary form-submit-v2" disabled={sending}>{sending ? "Sending enquiry..." : "Submit enquiry"}<ArrowRight size={17} /></button>
          {notice && <p className="form-notice-v2" role="status">{notice}</p>}
          <small>Do not submit confidential drawings or sensitive data through this initial form.</small>
        </form>
      </section>

      <footer className="footer-v2">
        <div className="footer-main-v2"><a className="brand" href="#home" aria-label="ValvTech home"><BrandLockup /></a><p>Precision flow control.<br />Engineered with purpose.</p><div className="footer-links-v2"><a href="#company">Company</a><a href="#products">Products</a><a href="#manufacturing">Capabilities</a><a href="#quality">Quality</a><a href="#intelligence">Technology</a><a href="#contact">Contact</a></div><a className="footer-top-link" href="#home">Back to top <ArrowUpRight size={15} /></a></div>
        <div className="footer-bottom-v2"><span>© {new Date().getFullYear()} ValvTech. All rights reserved.</span><span>Built on clarity. Driven by engineering.</span></div>
      </footer>

      {selectedProduct && (
        <div className="product-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedProduct(null); }}>
          <section className="product-modal" role="dialog" aria-modal="true" aria-labelledby="product-modal-title">
            <button className="modal-close" onClick={() => setSelectedProduct(null)} aria-label="Close product details"><X size={20} /></button>
            <ProductViewer product={selectedProduct} />
            <div className="modal-product-copy"><span className="product-family-label">{selectedProduct.family}</span><h2 id="product-modal-title">{selectedProduct.name}</h2><p>{selectedProduct.description}</p><h3>Selection considerations</h3><ul>{selectedProduct.specs.map((spec) => <li key={spec}><CheckCircle2 size={15} />{spec}</li>)}</ul><h3>Technical & commercial details</h3><div className="modal-spec-grid">{[["Indicative market reference", selectedProduct.priceReference?.display || "Not verified for this configuration"], ["Minimum order quantity", "Confirm per enquiry"], ["Size (DN / NPS)", "Confirm from approved datasheet"], ["Material grade / brand", "Not yet verified for ValvTech"], ["End connection", "Confirm by configuration"], ["Pressure rating", "Engineering confirmation required"], ["Operation type", "Manual / actuated options; verify"], ["Seat material", "Application-dependent; verify"], ["Valve type / bore type", "Confirm exact model"], ["Application", "Review service conditions"]].map(([label, value]) => <div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>{selectedProduct.priceReference && <div className="market-source-links"><span>Market listings</span>{selectedProduct.priceReference.sources.map((source) => <a key={source.url} href={source.url} target="_blank" rel="noreferrer">{source.label} ↗</a>)}</div>}<p className="market-reference-note">Indicative published listing references only · not a ValvTech offer.</p><button className="button-primary" onClick={() => chooseProduct(selectedProduct)}>Enquire about this product <ArrowRight size={16} /></button></div>
          </section>
        </div>
      )}
    </main>
  );
}