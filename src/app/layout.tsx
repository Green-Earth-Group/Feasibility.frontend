import type { Metadata, Viewport } from "next";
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

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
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
      <body>{children}</body>
    </html>
  );
}
