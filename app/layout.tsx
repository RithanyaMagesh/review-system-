import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

// Fonts ship with the app (latin subset, OFL licensed), so pages look right even
// when the machine running it can't reach Google Fonts.
const cormorant = localFont({
  src: [
    { path: "./fonts/cormorant-garamond.woff2", weight: "500 700", style: "normal" },
    { path: "./fonts/cormorant-garamond-italic.woff2", weight: "500", style: "italic" },
  ],
  variable: "--font-cormorant",
  display: "swap",
});
const franklin = localFont({ src: "./fonts/libre-franklin.woff2", weight: "400 600", variable: "--font-franklin", display: "swap" });
const marcellus = localFont({ src: "./fonts/marcellus.woff2", weight: "400", variable: "--font-marcellus", display: "swap" });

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
