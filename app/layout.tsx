import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Libre_Franklin, Marcellus } from "next/font/google";
import "./globals.css";

const cormorant = Cormorant_Garamond({ subsets: ["latin"], weight: ["500", "600"], variable: "--font-cormorant", display: "swap" });
const franklin = Libre_Franklin({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-franklin", display: "swap" });
const marcellus = Marcellus({ subsets: ["latin"], weight: "400", variable: "--font-marcellus", display: "swap" });

export const metadata: Metadata = {
  title: process.env.RESTAURANT_NAME ?? "Reviews",
  robots: { index: false },
  icons: { icon: "/logo.png" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#5a0f13" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${cormorant.variable} ${franklin.variable} ${marcellus.variable}`}>
      <body>{children}</body>
    </html>
  );
}
