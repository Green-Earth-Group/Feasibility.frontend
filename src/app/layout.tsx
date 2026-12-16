import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import type { ReactNode } from "react";

/** As components/favicon.html and the shared heads: the SVG favicon, a 32px PNG fallback, the home-screen icon. */
export const metadata: Metadata = {
  title: "Feasibility.Earth",
  referrer: "strict-origin-when-cross-origin",
  robots: { index: false, follow: false },
  icons: {
    icon: [
      { url: "/static/favicon-32.png", type: "image/png", sizes: "32x32" },
      { url: "/static/favicon.svg", type: "image/svg+xml" },
    ],
    apple: [{ url: "/static/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#E04020",
};

/**
 * Async on purpose: reading the request's nonce (src/middleware.ts) renders every page per request, so Next.js can
 * put that request's nonce on its scripts. A page prerendered at build time would carry none, and the CSP would
 * block all of its scripts.
 */
export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  await headers();
  return (
    <html lang="en">
      <head>
        <link
          rel="preload"
          href="/static/fonts/raleway/raleway-latin-wght-normal.woff2"
          as="font"
          type="font/woff2"
          crossOrigin=""
        />
      </head>
      {/* Browser extensions (Grammarly and others) add attributes to <body> before React loads. This ignores
          attribute differences on <body> itself only; anything inside it is still checked. */}
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
