import type { Metadata, Viewport } from "next";
import "./globals.css";
import { TopLoader } from "@/components/TopLoader";

export const metadata: Metadata = { title: "Dev Sales Agency Admin", description: "Orders, stock, payments and sales tracking" };
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <TopLoader />
        {children}
      </body>
    </html>
  );
}
