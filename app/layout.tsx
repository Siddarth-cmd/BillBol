import type { Metadata, Viewport } from "next";
import Pwa from "../components/Pwa";
import { ThemeRuntime } from "../components/Theme";
import "./globals.css";
import "./garage-os.css";

export const metadata: Metadata = {
  title: "BillBol · Speak. Service. Bill.",
  description: "Voice-first repair records and verified bills for Indian two-wheeler garages.",
  manifest: "/manifest.webmanifest",
  icons: "/icon.svg",
};
export const viewport: Viewport = { themeColor: "#141619", viewportFit: "cover" };
const appearance = `try{let t=localStorage.getItem('billbol.appearance.v1');document.documentElement.dataset.theme=(t==='light'||t==='dark')?t:matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}catch(e){}`;
export default function Layout({children}: { children: React.ReactNode }) {
  return <html lang="en" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html: appearance}}/></head>
    <body><ThemeRuntime/>{children}<Pwa/></body></html>;
}
