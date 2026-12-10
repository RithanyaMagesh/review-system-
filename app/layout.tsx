import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = { title: process.env.RESTAURANT_NAME ?? "Reviews", robots: { index: false } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0f766e" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
