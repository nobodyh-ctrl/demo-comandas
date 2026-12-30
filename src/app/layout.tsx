import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible, Barlow_Condensed, JetBrains_Mono } from "next/font/google";
import { RegistrarSW } from "@/components/RegistrarSW";
import { LOCAL } from "@/lib/local";
import "./globals.css";

const atkinson = Atkinson_Hyperlegible({
  variable: "--font-atkinson",
  subsets: ["latin"],
  weight: ["400", "700"],
  display: "swap",
});
const barlow = Barlow_Condensed({
  variable: "--font-barlow",
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  display: "swap",
});
const mono = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
  weight: ["500", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: `${LOCAL.nombre} · Comandas`, template: `%s · ${LOCAL.nombre}` },
  description: "Comandas del salón: mozos, cocina y plano en tiempo real.",
  applicationName: "Comandas",
  appleWebApp: { capable: true, title: "Comandas", statusBarStyle: "default" },
  formatDetection: { telephone: false },
  icons: {
    icon: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f6f1e7",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es-AR" className={`${atkinson.variable} ${barlow.variable} ${mono.variable}`}>
      <body className="min-h-dvh antialiased">
        {children}
        <RegistrarSW />
      </body>
    </html>
  );
}
