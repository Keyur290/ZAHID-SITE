import type { Metadata, Viewport } from "next";
import "./globals.css";
import PwaRegister from "./pwa-register";
import ValsonAssistant from "../components/valson-assistant";

export const metadata: Metadata = {
  title: "ValvTech | Industrial Valves & Flow Control",
  description: "ValvTech — industrial valve manufacturing, flow-control equipment, engineering and intelligent operations.",
  applicationName: "ValvTech",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/brand/valvtech-wordmark.svg", apple: "/apple-touch-icon.png" },
  openGraph: { title: "ValvTech | Industrial Valves & Flow Control", description: "Precision flow control. Engineered with purpose.", type: "website" },
};
export const viewport: Viewport = { themeColor: "#ffffff", width: "device-width", initialScale: 1 };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" data-theme="light"><body>{children}<ValsonAssistant /><PwaRegister /></body></html>;
}
