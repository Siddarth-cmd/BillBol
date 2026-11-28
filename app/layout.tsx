import type { Metadata, Viewport } from "next";
import Pwa from "../components/Pwa";
import { ThemeRuntime } from "../components/Theme";
import "./globals.css";
import "./design-system.css";

export const metadata: Metadata = {
  title: "BillBol · Speak. Service. Bill.",
  description: "Voice-first repair records and verified bills for Indian two-wheeler garages.",
  manifest: "/manifest.webmanifest",
  icons: "/icon.svg",
};
export const viewport: Viewport = { themeColor: "#141619", viewportFit: "cover" };
export default function Layout({children}: { children: React.ReactNode }) {
  return <html lang="en" suppressHydrationWarning>
    <body><ThemeRuntime/>{children}<Pwa/></body></html>;
}


