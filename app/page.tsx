"use client";

import { useEffect, useMemo, useState, useRef } from "react";
import {
  ArrowLeft, ArrowRight, ArrowUpRight, Menu, X, ShieldCheck, Factory, Gauge, Sun, Moon,
  Boxes, FlaskConical, Bot, BarChart3, Search, CheckCircle2,
  Cpu, Mail, Phone, MapPin, Workflow, Wrench, Activity,
  ChevronDown, SlidersHorizontal, MoveUpRight, ZoomIn, ZoomOut, Maximize2, RotateCcw,
  ChevronLeft, ChevronRight
} from "lucide-react";
import BrandLockup from "../components/brand-lockup";
import ArProductViewer from "../components/ar-product-viewer";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { getPublicSiteUrl } from "@/lib/site-url";

type Product = {
  name: string;
  family: string;
  description: string;
  image: string;
  imageLabel?: string;
  imageAlt?: string;
  imageCredit?: { attribution: string; sourceUrl: string; licenseUrl: string };
  gallery?: { url: string; label: string; alt: string }[];
  arModel?: { glb_url: string; usdz_url: string | null; revision?: string | null };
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
  { name: "Swing Check Valve · NRV", family: "Check valves", description: "Non-return protection designed to reduce reverse flow. Installation orientation and cracking / pressure-loss data must be confirmed.", image: "https://upload.wikimedia.org/wikipedia/commons/6/63/Stainless_steel_swing_check_valve.jpg", imageCredit: { attribution: "Photo by Heather Smith for The Alloy Valve Stockist, via Wikimedia Commons", sourceUrl: "https://commons.wikimedia.org/wiki/File:Stainless_steel_swing_check_valve.jpg", licenseUrl: "https://creativecommons.org/licenses/by/3.0/" }, specs: ["Swing / wafer options", "SS / CS options", "End connection by selection"] },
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
const productIllustrationSlug = (name: string) => name
  .normalize("NFKD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, "-")
  .replace(/^-|-$/g, "");

const localPhotoPreview = process.env.NODE_ENV === "development";
const userProvidedProductImages: Record<string, string> = {
  "Cast Steel Ball Valve · Flanged": "cast-steel-ball-valve-flanged.png",
  "Control Valves & Actuators": "cs-wcb-diaphragm-operated-control-valve-asa-150.png",
  "Y-Type Strainer · SS / CS": "cs-wcb-y-type-strainer-asa-150.png",
  "Sight Flow Indicators": "double-window-sight-flow-indicator.png",
  "Forged Steel Globe Valve": "forged-steel-globe-valve.png",
  "Industrial Pressure Gauges": "industrial-pressure-gauge-reference.png",
  "Rotary Joints": "industrial-rotary-joint.png",
  "SS Gate Valve · Flanged ASA 150": "ss-gate-valve-flanged-asa-150.png",
  "SS Globe Valve · Flanged ASA 150": "ss-globe-valve-flanged-asa-150.png",
  "SS Globe Valve · Flanged ASA 300": "ss-globe-valve-flanged-asa-300.png",
  "SS Globe Valve · Screwed Ends": "ss-globe-valve-screwed-ends.png",
  "Swing Check Valve · NRV": "ss-swing-check-valve-nrv.png",
  "SS Butterfly Valve": "ss-butterfly-valve.png",
  "Steam Trap Assemblies": "thermodynamic-steam-trap.png",
};

const allProducts: Product[] = [...products, ...extendedProducts].map((product) => {
  const illustration = `/images/products/reference/${productIllustrationSlug(product.name)}`;
  const providedPhoto = userProvidedProductImages[product.name];
  const hasExternalReference = /^https?:\/\//i.test(product.image);
  const previewImage = providedPhoto ? `/images/products/user-provided/${providedPhoto}` : localPhotoPreview && hasExternalReference ? product.image : `${illustration}-isometric.svg`;
  const previewLabel = providedPhoto ? "User-provided product photo · verify exact model" : localPhotoPreview && hasExternalReference ? "External product reference · preview only" : "Illustrative view";
  const alt = providedPhoto
    ? `User-provided reference photograph associated with ${product.name}. Confirm exact model, configuration and rating against approved ValvTech documents.`
    : localPhotoPreview && hasExternalReference
      ? `Third-party manufacturer reference photo for ${product.name}. Preview only; not verified as a ValvTech product or specification.`
    : `Illustrative, not-to-scale ${product.name} schematic. General reference only, not an approved ValvTech product photo or drawing.`;
  return {
    ...product,
    image: previewImage,
    imageLabel: previewLabel,
    imageAlt: alt,
    gallery: [
      { url: `${illustration}-side.svg`, label: "Illustrative side view", alt: `Illustrative, not-to-scale side view for ${product.name}; not an approved ValvTech drawing.` },
      { url: `${illustration}-section.svg`, label: "Illustrative section", alt: `Illustrative, not-to-scale section schematic for ${product.name}; not an approved ValvTech drawing.` },
    ],
  };
});

const capabilities = [
  { icon: Factory, title: "Manufacturing", text: "A controlled route card can govern material receipt, heat identity, casting or forging review, CNC turning and milling, drilling, facing, deburring, surface preparation, component finishing and assembly. Each operation is linked to an approved drawing, work instruction, in-process check and authorised release." },
  { icon: ShieldCheck, title: "Quality & testing", text: "A product-specific inspection and test plan connects material certificates, heat and batch traceability, PMI where specified, dimensional reports, calibrated instruments, assembly verification, shell and seat-leak tests, non-conformance closure and final release. API 598 or ISO 5208 is applied only where specified and appropriate to the valve." },
  { icon: Workflow, title: "Engineering", text: "A documented selection review captures medium and concentration, design and operating pressure, temperature, flow and shut-off duty, size, material compatibility, pressure class, end connection, actuation, face-to-face and applicable design standards. Drawings, calculations and datasheets remain under revision control." },
  { icon: BarChart3, title: "Business intelligence", text: "Role-based operational views connect enquiry qualification, quotation revision and approval, order status, material availability, inventory movements, work-order milestones, inspection outcomes, dispatch readiness, audit history and management KPIs." },
];

const heroSlides = [allProducts[0], allProducts[1], allProducts[4]];
const heroStories = [
  {
    eyebrow: "FLOW CONTROL, RE-ENGINEERED",
    lead: "Precision in motion.",
    emphasis: "Confidence in control.",
    description: "Industrial valves and process equipment, brought together through clear technical information, application-led selection and a more intelligent customer experience.",
    action: "Explore products",
    href: "#products",
    label: "Product discovery",
    video: "/videos/valvtech-manufacturing-hero.mp4",
  },
  {
    eyebrow: "APPLICATION-LED ENGINEERING",
    lead: "Start with the duty.",
    emphasis: "Specify with clarity.",
    description: "Bring medium, pressure, temperature, flow duty, materials and connections into one structured review before a model or rating is selected.",
    action: "Open the portfolio",
    href: "#products",
    label: "Engineering",
    video: "/videos/valvtech-cnc-cutting.mp4",
  },
  {
    eyebrow: "CONTROLLED MANUFACTURING",
    lead: "Every operation",
    emphasis: "has a place.",
    description: "Follow material identity through machining, component preparation, assembly, inspection and dispatch with records tied to approved requirements.",
    action: "See the process",
    href: "#manufacturing",
    label: "Manufacturing",
    video: "/videos/valvtech-metal-machining.mp4",
  },
  {
    eyebrow: "QUALITY WITH TRACEABILITY",
    lead: "Release with evidence.",
    emphasis: "Keep every detail connected.",
    description: "Inspection plans, calibrated instruments, test records and documented release help keep product decisions reviewable from enquiry to dispatch.",
    action: "Explore quality",
    href: "#quality",
    label: "Quality",
    video: "/videos/valvtech-manufacturing-hero.mp4",
  },
];

const processGallery = [
  { image: "/images/process/factory-cnc-floor.jpg", title: "A well-organised machine shop", alt: "Industrial factory floor with CNC equipment", credit: "Pexels · YIHAI LASER" },
  { image: "/images/process/workshop-machining.jpg", title: "Precision machining", alt: "CNC machine operating in a workshop", credit: "Pexels · Mikhail Nilov" },
  { image: "/images/process/metal-cutting.jpg", title: "Controlled metal cutting", alt: "Worker using a metal cutting machine in a workshop", credit: "Pexels · Joaquin Reyes Ramos" },
  { image: "/images/process/precision-drilling.jpg", title: "Careful in-process work", alt: "Metal drilling in an industrial workshop", credit: "Pexels · Kostiantyn Klymovets" },
];

function ProcessGallery() {
  const [active, setActive] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(query.matches);
    const update = () => setReducedMotion(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (hovered || reducedMotion) return;
    const timer = window.setInterval(() => setActive((index) => (index + 1) % processGallery.length), 2000);
    return () => window.clearInterval(timer);
  }, [hovered, reducedMotion]);
  const slide = processGallery[active];
  const show = (index: number) => setActive((index + processGallery.length) % processGallery.length);
  return (
    <div className="process-image-v2 process-gallery-v2" data-reveal onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} onFocus={() => setHovered(true)} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setHovered(false); }}>
      {processGallery.map((item, index) => <img key={item.image} className={index === active ? "is-active" : ""} src={item.image} alt={index === active ? item.alt : ""} aria-hidden={index !== active} loading={index === 0 ? "eager" : "lazy"} decoding="async" />)}
      <div className="process-image-label" key={slide.image}><span>PROCESS OVERVIEW · {String(active + 1).padStart(2, "0")} / {String(processGallery.length).padStart(2, "0")}</span><strong>{slide.title}</strong><small>Illustrative manufacturing photography · {slide.credit}</small></div>
      <div className="process-gallery-controls" aria-label="Manufacturing gallery controls">
        <button type="button" onClick={() => show(active - 1)} aria-label="Previous manufacturing photo"><ChevronLeft size={18} /></button>
        <div>{processGallery.map((item, index) => <button key={item.image} type="button" onClick={() => show(index)} aria-label={`Show photo ${index + 1}: ${item.title}`} aria-pressed={active === index} className={active === index ? "is-active" : ""} />)}</div>
        <button type="button" onClick={() => show(active + 1)} aria-label="Next manufacturing photo"><ChevronRight size={18} /></button>
      </div>
    </div>
  );
}

function ProductImage({ product, className = "", priority = false }: { product: Product; className?: string; priority?: boolean }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={`product-visual ${className}`}>
      {product.image && !failed ? (
        <img src={product.image} alt={product.imageAlt || `${product.name} — representative product reference`} loading={priority ? "eager" : "lazy"} decoding="async" fetchPriority={priority ? "high" : "auto"} onError={() => setFailed(true)} />
      ) : (
        <div className="photo-pending"><span>PRODUCT PHOTOGRAPH</span><strong>Verified image pending</strong><small>No illustration or substitute image is displayed.</small></div>
      )}
      {product.imageLabel?.startsWith("User-provided product photo") && <span className="local-photo-preview-badge">USER-PROVIDED PRODUCT PHOTO · VERIFY MODEL</span>}
      {localPhotoPreview && product.imageLabel?.startsWith("External product reference") && <span className="local-photo-preview-badge">REFERENCE PHOTO · LOCAL PREVIEW</span>}
    </div>
  );
}

function ProductViewer({ product }: { product: Product }) {
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [failed, setFailed] = useState(false);
  const [galleryNotice, setGalleryNotice] = useState("");
  const [showAr, setShowAr] = useState(false);
  const [brokenViews, setBrokenViews] = useState<string[]>([]);
  const gallery = useMemo(() => [
    ...(product.image ? [{ url: product.image, label: product.imageLabel || "Primary", alt: `${product.name} ${product.imageLabel || "primary"} product view` }] : []),
    ...(product.gallery || []),
  ].filter((view, index, all) => all.findIndex((candidate) => candidate.url === view.url) === index), [product]);
  const [activeView, setActiveView] = useState(0);
  const activeViewSafe = Math.min(activeView, Math.max(0, gallery.length - 1));
  const activeImage = gallery[activeViewSafe]?.url || "";
  const hasFullTurntable = gallery.length >= 12
    && gallery.some((view) => /(?:^|\D)0{1,3}(?:°|\s*deg)/i.test(view.label))
    && gallery.some((view) => /(?:33\d|34\d|35\d)(?:°|\s*deg)/i.test(view.label));
  const stageRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ x: number; y: number; offsetX: number; offsetY: number } | null>(null);
  const reset = () => { setZoom(1); setOffset({ x: 0, y: 0 }); };
  useEffect(() => { setActiveView(0); setFailed(false); setBrokenViews([]); setShowAr(false); reset(); }, [product.name]);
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
      <div className="product-gallery-layout">
        <aside className="product-gallery-rail" aria-label="Product image gallery">
          {gallery.map((view, index) => <button type="button" key={`${view.url}-${index}`} className={`product-gallery-thumb${activeViewSafe === index ? " is-active" : ""}`} aria-label={`Show ${view.label} image`} aria-pressed={activeViewSafe === index} onClick={() => { setActiveView(index); setFailed(brokenViews.includes(view.url)); reset(); }}>
            {brokenViews.includes(view.url) ? <span className="product-gallery-unavailable">Image unavailable</span> : <img src={view.url} alt={view.alt} loading={index === 0 ? "eager" : "lazy"} decoding="async" onError={() => setBrokenViews((current) => current.includes(view.url) ? current : [...current, view.url])} />}
            <small>{index === 0 ? "Primary photo" : view.label}</small>
          </button>)}
          {gallery.length < 2 && <button type="button" className="product-gallery-pending" onClick={() => setGalleryNotice("A verified side-view photo has not been uploaded for this product yet.")} aria-label="Side view photo unavailable"><span>02</span><small>Side view</small><em>Photo pending · details</em></button>}
          {gallery.length < 3 && <button type="button" className="product-gallery-pending" onClick={() => setGalleryNotice("A verified section-view photo has not been uploaded for this product yet.")} aria-label="Section view photo unavailable"><span>03</span><small>Section view</small><em>Photo pending · details</em></button>}
          <button type="button" className="product-gallery-pending" onClick={() => {
            if (hasFullTurntable) { setActiveView((view) => (view + 1) % gallery.length); setFailed(false); reset(); setGalleryNotice("Showing the next verified product angle. Select again to continue rotating."); }
            else setGalleryNotice("360° rotation needs a complete, ordered set of approved product angle photos.");
          }} aria-label="Rotate through approved product photos"><span>360°</span><small>Rotation</small><em>{hasFullTurntable ? "Show next angle" : "Angle set needed"}</em></button>
          <button type="button" className="product-gallery-pending" onClick={() => {
            if (product.arModel?.glb_url) { setShowAr(true); setGalleryNotice(""); }
            else setGalleryNotice("No approved CAD model is linked to this exact product yet. Engineering must upload and Quality must approve a matching GLB/USDZ model.");
          }} aria-label={product.arModel ? "Open interactive 3D and AR model" : "AR model availability"}><span>AR</span><small>3D / AR</small><em>{product.arModel ? "View model" : "Approved model needed"}</em></button>
        </aside>
        <div className="product-viewer-stage-wrap">
          <div className={`product-viewer-stage${zoom > 1 ? " is-zoomed" : ""}`} ref={stageRef} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
            {showAr && product.arModel?.glb_url ? <div className="product-ar-stage"><ArProductViewer src={product.arModel.glb_url} iosSrc={product.arModel.usdz_url} alt={`${product.name}, approved model ${product.arModel.revision || ""}`} /><button type="button" className="product-ar-close" onClick={() => setShowAr(false)}>Back to product photos</button></div> : activeImage && !failed ? <img src={activeImage} alt={gallery[activeViewSafe]?.alt || `${product.name} — product reference view`} loading="eager" decoding="async" fetchPriority="high" style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})` }} onError={() => { setFailed(true); setBrokenViews((current) => current.includes(activeImage) ? current : [...current, activeImage]); }} draggable={false} /> : <div className="photo-pending"><span>{gallery[activeViewSafe]?.label || "PRODUCT PHOTOGRAPH"}</span><strong>{failed ? "This image is unavailable" : "Verified image pending"}</strong><small>{failed ? "Replace this broken reference in Gallery & AR management." : "No image is uploaded for this view yet."}</small></div>}
          </div>
          <div className="viewer-controls" aria-label="Product photo controls">
            <button type="button" onClick={() => setZoom((z) => Math.max(1, +(z - 0.25).toFixed(2)))} aria-label="Zoom out" disabled={zoom <= 1}><ZoomOut size={17} /></button>
            <span>{Math.round(zoom * 100)}%</span>
            <button type="button" onClick={() => setZoom((z) => Math.min(2.5, +(z + 0.25).toFixed(2)))} aria-label="Zoom in" disabled={zoom >= 2.5}><ZoomIn size={17} /></button>
            <button type="button" onClick={reset} aria-label="Reset zoom"><RotateCcw size={16} /></button>
            <button type="button" onClick={fullscreen} aria-label="View photo fullscreen"><Maximize2 size={16} /></button>
          </div>
        </div>
      </div>
      {galleryNotice && <div className="viewer-gallery-notice" role="status">{galleryNotice}<button type="button" onClick={() => setGalleryNotice("")} aria-label="Dismiss gallery message"><X size={14} /></button></div>}
      {hasFullTurntable && <label className="product-turntable-control">360° product rotation
        <input type="range" min={0} max={gallery.length - 1} step={1} value={activeView} aria-label="Rotate product through the approved 360 degree photo sequence" onChange={(event) => { setActiveView(Number(event.target.value)); setFailed(false); reset(); }} />
        <span>{gallery[activeViewSafe]?.label} · {activeViewSafe + 1} of {gallery.length} views</span>
      </label>}
      <p className="viewer-note">{product.image?.startsWith("/images/products/user-provided/") ? "Primary photo supplied in the project pics folder; exact ValvTech model, configuration and ratings must be verified against approved documents. Side and section views are illustrative schematics, not approved drawings. " : localPhotoPreview ? "Local development preview: primary photos are third-party manufacturer references, not verified ValvTech products. Side and section views are illustrative schematics, not approved drawings. Do not use these as product claims. " : "Illustrative views are schematic, not to scale, and are not approved ValvTech product photos, cutaways or manufacturing drawings. Confirm the exact configuration against approved documents. "}True 360° rotation requires a complete angle set. AR requires an approved matching GLB/USDZ model.{product.imageCredit && <> Photo credit: {product.imageCredit.attribution}. <a href={product.imageCredit.sourceUrl} target="_blank" rel="noreferrer">Source</a> · <a href={product.imageCredit.licenseUrl} target="_blank" rel="noreferrer">CC BY 3.0</a>. Image unmodified.</>}</p>
    </div>
  );
}

export default function Home() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [activeFamilies, setActiveFamilies] = useState<string[]>([]);
  const [familyFiltersOpen, setFamilyFiltersOpen] = useState(false);
  const [familySearch, setFamilySearch] = useState("");
  const [search, setSearch] = useState("");
  const [activeHero, setActiveHero] = useState(0);
  const [heroHovered, setHeroHovered] = useState(false);
  const [catalogProducts, setCatalogProducts] = useState<Product[]>(allProducts);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [form, setForm] = useState({ name: "", email: "", company: "", product: "", message: "" });
  const [sending, setSending] = useState(false);
  const [verificationSent, setVerificationSent] = useState(false);
  const [emailCode, setEmailCode] = useState("");
  const [notice, setNotice] = useState("");
  const familyFilterRef = useRef<HTMLDivElement>(null);

  const families = useMemo(() => ["All products", ...Array.from(new Set(catalogProducts.map((product) => product.family))).filter((family) => family !== "Other products").sort((a, b) => a.localeCompare(b)), ...(catalogProducts.some((product) => product.family === "Other products") ? ["Other products"] : [])], [catalogProducts]);
  const visibleProducts = useMemo(() => catalogProducts.filter((product) =>
    (!activeFamilies.length || activeFamilies.includes(product.family)) &&
    `${product.name} ${product.family} ${product.description}`.toLowerCase().includes(search.trim().toLowerCase())
  ), [catalogProducts, activeFamilies, search]);
  const availableFamilies = useMemo(() => families.slice(1).filter((family) => family.toLowerCase().includes(familySearch.trim().toLowerCase())), [families, familySearch]);

  useEffect(() => {
    if (!familyFiltersOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !familyFilterRef.current?.contains(event.target)) setFamilyFiltersOpen(false);
    };
    const closeEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setFamilyFiltersOpen(false); };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeEscape);
    };
  }, [familyFiltersOpen]);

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
        const matchReference = (name: string) => {
          const target = normalized(name);
          const exact = allProducts.find((item) => normalized(item.name) === target);
          if (exact) return exact;
          const aliases: [RegExp, string][] = [
            [/\bdiaphragm operated control valve\b/, "Control Valves & Actuators"], [/\bdouble window\b|\bsight flow\b/, "Sight Flow Indicators"],
            [/\bdiaphragm\b/, "Diaphragm Valves"],
            [/\by type\b|\bstrainer\b/, "Y-Type Strainer · SS / CS"], [/\b(?:swing|wafer|lift|dual plate|check|nrv)\b/, "Swing Check Valve · NRV"],
            [/\bpressure gauge|gauge\b/, "Industrial Pressure Gauges"], [/\b(?:safety|relief) valve\b/, "Safety & Relief Valves"],
            [/\bcontrol valve\b|\bactuator\b/, "Control Valves & Actuators"], [/\bsteam trap\b/, "Steam Trap Assemblies"],
            [/\b(?:gate) valve\b/, "SS Gate Valve · Flanged ASA 150"], [/\b(?:globe) valve\b/, "SS Globe Valve · Flanged ASA 150"],
            [/\bball valve\b/, "Cast Steel Ball Valve · Flanged"], [/\bbutterfly valve\b/, "SS Butterfly Valve"],
          ];
          for (const [pattern, referenceName] of aliases) {
            if (pattern.test(target)) {
              const reference = allProducts.find((item) => normalized(item.name) === normalized(referenceName));
              if (reference) return reference;
            }
          }
          const ignored = new Set(["the", "and", "for", "with", "asa", "asme", "class", "flanged", "screwed", "ends", "steel", "stainless", "cast", "cs", "ss", "150", "300", "wcb", "operated", "operation"]);
          const terms = target.split(" ").filter((word) => word.length > 2 && !ignored.has(word));
          let best: Product | undefined; let bestScore = 0;
          for (const item of allProducts) {
            const referenceTerms = normalized(`${item.name} ${item.family}`).split(" ");
            const score = terms.reduce((total, term) => total + (referenceTerms.some((part) => part.startsWith(term) || term.startsWith(part)) ? 1 : 0), 0);
            if (score > bestScore) { best = item; bestScore = score; }
          }
          return bestScore > 0 ? best : undefined;
        };
      const mapped: Product[] = data.map((row: Record<string, unknown>) => {
          const name = String(row.name || "Unnamed product");
          const reference = matchReference(name);
          const description = String(row.description || row.summary || reference?.description || "Technical details are available on request and must be confirmed against the approved datasheet.");
          const mediaViews = Array.isArray(row.gallery_images) ? row.gallery_images.flatMap((entry: unknown) => {
            if (!entry || typeof entry !== "object") return [];
            const view = entry as Record<string, unknown>;
            if (typeof view.url !== "string" || typeof view.alt !== "string") return [];
            return [{ url: view.url, label: typeof view.label === "string" ? view.label : "Product view", alt: view.alt }];
          }) : [];
          const rawModel = row.ar_model && typeof row.ar_model === "object" ? row.ar_model as Record<string, unknown> : null;
          const approvedSecondary = mediaViews.slice(1);
          const illustrativeSecondary = (reference?.gallery || []).filter((view) => {
            const label = view.label.toLowerCase();
            const viewType = label.includes("side") ? "side" : "section";
            return !approvedSecondary.some((approved) => approved.label.toLowerCase().includes(viewType));
          });
          return {
            name,
            family: reference?.family || "Other products",
            description,
            image: reference?.image?.startsWith("/images/products/user-provided/") ? reference.image : mediaViews[0]?.url || reference?.image || "",
            imageLabel: reference?.imageLabel?.startsWith("User-provided product photo") ? reference.imageLabel : mediaViews[0]?.label || reference?.imageLabel,
            imageAlt: reference?.imageAlt?.startsWith("User-provided reference photograph") ? reference.imageAlt : mediaViews[0]?.alt || reference?.imageAlt,
            imageCredit: reference?.imageCredit,
            gallery: [...approvedSecondary, ...illustrativeSecondary],
            arModel: rawModel && typeof rawModel.glb_url === "string" ? { glb_url: rawModel.glb_url, usdz_url: typeof rawModel.usdz_url === "string" ? rawModel.usdz_url : null, revision: typeof rawModel.revision === "string" ? rawModel.revision : null } : undefined,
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

  // Swap the muted hero footage with its selected editorial story.
  useEffect(() => {
    const video = document.querySelector<HTMLVideoElement>(".hero-video-bg");
    if (!video) return;
    video.muted = true;
    video.defaultMuted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = "metadata";
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) {
      video.pause();
      return;
    }
    const attemptPlayback = () => {
      if (document.visibilityState !== "visible") return;
      const result = video.play();
      if (result && typeof result.catch === "function") result.catch(() => undefined);
    };
    video.addEventListener("canplay", attemptPlayback);
    video.addEventListener("loadeddata", attemptPlayback);
    document.addEventListener("visibilitychange", attemptPlayback);
    attemptPlayback();
    return () => {
      video.removeEventListener("canplay", attemptPlayback);
      video.removeEventListener("loadeddata", attemptPlayback);
      document.removeEventListener("visibilitychange", attemptPlayback);
    };
  }, [activeHero]);

  useEffect(() => {
    if (heroHovered || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setActiveHero((index) => (index + 1) % heroStories.length), 8500);
    return () => window.clearInterval(timer);
  }, [heroHovered]);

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
  }, [activeFamilies, search, catalogProducts]);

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
      const supabase = createSupabaseBrowserClient();
      const email = form.email.trim().toLowerCase();

      // First submission sends a one-time email code. No account is required
      // to browse the site; Supabase creates/links the customer identity here.
      if (!verificationSent) {
        const { error } = await supabase.auth.signInWithOtp({
          email,
          options: {
            shouldCreateUser: true,
            emailRedirectTo: `${getPublicSiteUrl()}/#contact`,
            data: { full_name: form.name.trim(), company: form.company.trim() || null, company_name: form.company.trim() || null },
          },
        });
        if (error) throw error;
        setVerificationSent(true);
        setNotice(`A verification code has been sent to ${email}. Enter the code to submit your enquiry.`);
        return;
      }

      if (!/^\d{6}$/.test(emailCode.trim())) {
        throw new Error("Enter the six-digit code sent to your email address.");
      }

      const { data: verified, error: verifyError } = await supabase.auth.verifyOtp({
        email,
        token: emailCode.trim(),
        type: "email",
      });
      if (verifyError) throw verifyError;
      const accessToken = verified.session?.access_token;
      if (!accessToken) throw new Error("Email verification did not create a secure session. Please request a new code.");

      const response = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ ...form, email, need: form.product || "General enquiry", message: form.message }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to submit enquiry.");

      const channels = data.notifications as { email?: string; sms?: string } | undefined;
      const sentChannels = [
        channels?.email === "sent" ? "company email" : "",
        channels?.sms === "sent" ? "company SMS" : "",
      ].filter(Boolean);
      const failedChannels = [
        channels?.email === "failed" ? "company email" : "",
        channels?.sms === "failed" ? "company SMS" : "",
      ].filter(Boolean);
      const deliveryMessage = sentChannels.length
        ? `Your enquiry is saved in ValvTech’s workspace${failedChannels.length ? ` and sent by ${sentChannels.join(" and ")}. ${failedChannels.join(" and ")} notification failed; the saved enquiry is still available to staff.` : ` and sent by ${sentChannels.join(" and ")}.`}`
        : failedChannels.length
          ? `Your enquiry is saved in ValvTech’s workspace, but the configured ${failedChannels.join(" and ")} notification could not be sent. Staff can still review it in the dashboard; please do not submit it again.`
          : "Your enquiry is saved in ValvTech’s workspace. Company email and SMS notifications are not configured yet, so no notification was sent.";
      setNotice(deliveryMessage);
      await supabase.auth.signOut();
      setForm({ name: "", email: "", company: "", product: "", message: "" });
      setEmailCode("");
      setVerificationSent(false);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Submission failed. Please try again.");
    } finally {
      setSending(false);
    }
  };

  const story = heroStories[activeHero % heroStories.length];

  return (
    <main className="site-shell">
      <header className={`site-header${selectedProduct ? " is-product-open" : ""}`}>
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

      <section className="hero-v2" id="home" onMouseEnter={() => setHeroHovered(true)} onMouseLeave={() => setHeroHovered(false)} onFocus={() => setHeroHovered(true)} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setHeroHovered(false); }}>
        <video key={`hero-video-${activeHero}`} className="hero-video-bg" autoPlay muted loop playsInline preload="metadata" poster="/videos/hero-poster.jpg" aria-label="Illustrative industrial footage selected for the current ValvTech feature" onError={(event) => event.currentTarget.dataset.videoError = "true"}>
          <source src={story.video} type="video/mp4" />
        </video>
        <div className="hero-v2-grid" />
        <div className="hero-v2-copy" key={`hero-copy-${activeHero}`}>
          <div className="eyebrow"><span /> {story.eyebrow}</div>
          <h1>{story.lead}<br /><em>{story.emphasis}</em></h1>
          <p className="hero-v2-lead">{story.description}</p>
          <div className="hero-v2-actions">
            <a className="button-primary" href={story.href}>{story.action} <ArrowRight size={17} /></a>
            <a className="button-quiet" href="#contact">Talk with our team <MoveUpRight size={16} /></a>
          </div>
          <div className="hero-trust-row">
            <span><ShieldCheck size={17} /> Specification-led selection</span>
            <span><Activity size={17} /> Application-first support</span>
          </div>
        </div>
        <nav className="hero-story-strip" aria-label="ValvTech highlights">
          {heroStories.map((item, index) => <button key={item.label} type="button" onClick={() => setActiveHero(index)} aria-pressed={activeHero === index} className={activeHero === index ? "is-active" : ""}>
            <span className="hero-story-progress"><i /></span>
            <span className="hero-story-index">0{index + 1}</span>
            <strong>{item.label}</strong>
          </button>)}
        </nav>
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
            <div className="catalog-family-control" ref={familyFilterRef}>
              <button type="button" className={`catalog-family-trigger${familyFiltersOpen ? " is-open" : ""}`} aria-expanded={familyFiltersOpen} aria-controls="catalog-family-menu" onClick={() => setFamilyFiltersOpen((open) => !open)}>
                <SlidersHorizontal size={17} /><span>Filter families</span><span className="catalog-family-summary">{activeFamilies.length ? `${activeFamilies.length} selected` : "All products"}</span><ChevronDown size={16} />
              </button>
              {familyFiltersOpen && <div className="catalog-family-menu" id="catalog-family-menu" role="group" aria-label="Choose product families">
                <div className="catalog-family-menu-head"><strong>Product families</strong><span>Select one or more</span></div>
                <label className="catalog-family-search"><Search size={15} /><input value={familySearch} onChange={(event) => setFamilySearch(event.target.value)} placeholder="Find a family" aria-label="Find a product family" /></label>
                <div className="catalog-family-options">
                  {availableFamilies.map((family) => <label className="catalog-family-option" key={family}><input type="checkbox" checked={activeFamilies.includes(family)} onChange={() => setActiveFamilies((current) => current.includes(family) ? current.filter((item) => item !== family) : [...current, family])} /><span>{family}</span><small>{catalogProducts.filter((product) => product.family === family).length}</small></label>)}
                  {availableFamilies.length === 0 && <p className="catalog-family-empty">No family matches that search.</p>}
                </div>
                <div className="catalog-family-menu-foot"><button type="button" className="catalog-family-clear" onClick={() => setActiveFamilies([])}>Clear filters</button><button type="button" className="catalog-family-done" onClick={() => setFamilyFiltersOpen(false)}>Done</button></div>
              </div>}
            </div>
            <label className="catalog-search"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search the catalogue" aria-label="Search products" />{search && <button type="button" onClick={() => setSearch("")} aria-label="Clear search"><X size={15} /></button>}</label>
          </div>
          <div className="catalog-result-line"><span>{visibleProducts.length} PRODUCTS</span><span>{activeFamilies.length ? activeFamilies.join(" + ").toUpperCase() : "FULL PORTFOLIO"}</span></div>
          <div className="product-grid-v2">
            {visibleProducts.map((product, index) => (
              <article className="product-card-v2" key={product.name} data-reveal style={{ transitionDelay: `${(index % 3) * 65}ms` }}>
                <button className="product-card-open" onClick={() => setSelectedProduct(product)} aria-label={`View ${product.name}`}>
                  <ProductImage product={product} priority={index < 2} />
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
          {visibleProducts.length === 0 && <div className="catalog-empty"><Search size={25} /><strong>No matching products</strong><span>Try a different search term or clear the selected family.</span><button onClick={() => { setSearch(""); setActiveFamilies([]); }}>Reset filters</button></div>}
        </div>
      </section>

      <section className="section-v2 capability-showcase" id="manufacturing">
        <div className="section-kicker" data-reveal><span>03</span> CAPABILITIES & PROCESS</div>
        <div className="catalog-heading" data-reveal><div><h2>From specification<br /><em>to solution.</em></h2></div><p>A disciplined production framework—from material identity and controlled machining through assembly, inspection, traceability and dispatch. Each job should be released against an approved drawing, specification and inspection plan.</p></div>
        <div className="process-layout-v2">
          <ProcessGallery />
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
          ].map(({ icon: Icon, number, title, text }) => <article key={number} data-reveal><div className="intelligence-card-top"><Icon size={22} /><span>{number}</span></div><h3>{title}</h3><p>{text}</p>{title === "Valson industrial assistant" && <button type="button" className="intelligence-assistant-cta" onClick={() => window.dispatchEvent(new Event("valvtech:open-assistant"))}>Open Valson chat <ArrowUpRight size={15} /></button>}<span className="intelligence-card-line" /></article>)}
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
            <label>Work email *<input required type="email" autoComplete="email" readOnly={verificationSent} value={form.email} onChange={(event) => { setForm({ ...form, email: event.target.value }); setVerificationSent(false); setEmailCode(""); }} placeholder="name@company.com" /></label>
          </div>
          <label>Company<input autoComplete="organization" value={form.company} onChange={(event) => setForm({ ...form, company: event.target.value })} placeholder="Company name" /></label>
          <label>Product / requirement<input value={form.product} onChange={(event) => setForm({ ...form, product: event.target.value })} placeholder="e.g. SS globe valve, ASA 150" /></label>
          <label>Application details *<textarea required minLength={8} value={form.message} onChange={(event) => setForm({ ...form, message: event.target.value })} placeholder="Size, material, pressure, temperature, medium and application..." rows={4} /></label>
          {verificationSent && <label className="email-code-field">Email verification code *<input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={emailCode} onChange={(event) => setEmailCode(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="6-digit code" /><small>Check your inbox and spam folder. The code expires according to your Supabase Auth settings.</small></label>}
          <button className="button-primary form-submit-v2" disabled={sending}>{sending ? (verificationSent ? "Verifying & submitting..." : "Sending code...") : (verificationSent ? "Verify email & submit enquiry" : "Send verification code") }<ArrowRight size={17} /></button>
          {verificationSent && <button type="button" className="email-code-resend" disabled={sending} onClick={async () => { setSending(true); setNotice(""); try { const { error } = await createSupabaseBrowserClient().auth.signInWithOtp({ email: form.email.trim().toLowerCase(), options: { shouldCreateUser: true, emailRedirectTo: `${getPublicSiteUrl()}/#contact`, data: { full_name: form.name.trim(), company: form.company.trim() || null, company_name: form.company.trim() || null } } }); if (error) throw error; setEmailCode(""); setNotice("A new verification code has been sent."); } catch (error) { setNotice(error instanceof Error ? error.message : "Unable to resend the code."); } finally { setSending(false); } }}>Resend code</button>}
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
            <button className="modal-back" type="button" onClick={() => setSelectedProduct(null)} aria-label="Back to product list"><ArrowLeft size={21} /><span>Back</span></button>
            <button className="modal-close" onClick={() => setSelectedProduct(null)} aria-label="Close product details"><X size={20} /></button>
            <ProductViewer product={selectedProduct} />
            <div className="modal-product-copy"><span className="product-family-label">{selectedProduct.family}</span><h2 id="product-modal-title">{selectedProduct.name}</h2><p>{selectedProduct.description}</p><h3>Selection considerations</h3><ul>{selectedProduct.specs.map((spec) => <li key={spec}><CheckCircle2 size={15} />{spec}</li>)}</ul><h3>Technical & commercial details</h3><div className="modal-spec-grid">{[["Pricing", "Request a quotation"], ["Minimum order quantity", "Confirm per enquiry"], ["Size (DN / NPS)", "Confirm from approved datasheet"], ["Material grade / brand", "Not yet verified for ValvTech"], ["End connection", "Confirm by configuration"], ["Pressure rating", "Engineering confirmation required"], ["Operation type", "Manual / actuated options; verify"], ["Seat material", "Application-dependent; verify"], ["Valve type / bore type", "Confirm exact model"], ["Application", "Review service conditions"]].map(([label, value]) => <div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div><button className="button-primary" onClick={() => chooseProduct(selectedProduct)}>Enquire about this product <ArrowRight size={16} /></button></div>
          </section>
        </div>
      )}
    </main>
  );
}
