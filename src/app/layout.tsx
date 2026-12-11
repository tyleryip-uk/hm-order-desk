import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Order Desk · Hollins & Marsh",
  description: "Turn customer conversations into confirmed order specs.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-GB">
      <body>
        <a className="skip-link" href="#main">
          Skip to main content
        </a>
        <div className="sample-banner" role="note">
          <strong>Sample data: fictional customers</strong>
        </div>
        <header className="site-header">
          <Link href="/" className="site-name">
            Hollins &amp; Marsh · Order Desk
          </Link>
        </header>
        <main id="main" tabIndex={-1}>
          {children}
        </main>
      </body>
    </html>
  );
}
