import type { Metadata, Viewport } from "next";
import "@fontsource/libre-baskerville/latin-400.css";
import "@fontsource/libre-baskerville/latin-700.css";
import "@fontsource/libre-baskerville/latin-400-italic.css";
import "@fontsource/libre-baskerville/latin-700-italic.css";
import "@fontsource/source-sans-3/latin-400.css";
import "@fontsource/source-sans-3/latin-600.css";
import "@fontsource/source-sans-3/latin-700.css";
import { AppShell } from "@/components/layout/AppShell";
import { Providers } from "@/components/Providers";
import { isDemoMode } from "@/lib/mode";
import { DEMO_BANNER } from "@/lib/demo-data";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.frogoday.com"),
  title: "FrogoDay · One priority at a time",
  description:
    "Daily plans with Frogo — one Frog first, partner accountability, zero guilt spam.",
  applicationName: "Frogoday",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/brand/frogoday-app-icon.png", type: "image/png", sizes: "1024x1024" },
      { url: "/brand/frogoday-icon.jpg", type: "image/jpeg" },
    ],
    apple: [
      { url: "/brand/frogoday-app-icon.png", type: "image/png", sizes: "1024x1024" },
      { url: "/brand/pip-app-icon.jpg", type: "image/jpeg" },
    ],
  },
  appleWebApp: {
    capable: true,
    title: "Frogoday",
    statusBarStyle: "default",
  },
  formatDetection: {
    telephone: false,
  },
  openGraph: {
    title: "FrogoDay · One priority at a time",
    description:
      "Daily plans with Frogo — one Frog first, partner accountability.",
    url: "/",
    siteName: "Frogoday",
    locale: "en_BD",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "FrogoDay · One priority at a time",
    description:
      "Daily plans with Frogo — one Frog first, partner accountability.",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  minimumScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: "#faf7f3",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const demo = isDemoMode();
  return (
    <html lang="en">
      <body
        className="antialiased"
        suppressHydrationWarning
      >
        <Providers demoMode={demo}>
          <AppShell demoBanner={demo ? DEMO_BANNER : null}>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
