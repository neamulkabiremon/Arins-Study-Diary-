import type { Metadata, Viewport } from "next";
import { Libre_Baskerville, Source_Sans_3 } from "next/font/google";
import { AppShell } from "@/components/layout/AppShell";
import { Providers } from "@/components/Providers";
import { isDemoMode } from "@/lib/mode";
import { DEMO_BANNER } from "@/lib/demo-data";
import "./globals.css";

const display = Libre_Baskerville({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-libre",
  style: ["normal", "italic"],
});

const body = Source_Sans_3({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  variable: "--font-source",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://arins-study-diary.vercel.app"),
  title: "Study Diary · Arin & Emon",
  description:
    "A private study diary for Arin and Emon — plans, points, notes, and rewards.",
  applicationName: "Study Diary",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Study Diary",
    statusBarStyle: "default",
  },
  formatDetection: {
    telephone: false,
  },
  openGraph: {
    title: "Study Diary · Arin & Emon",
    description:
      "Private study diary — plans, points, notes, and rewards for two.",
    url: "/",
    siteName: "Study Diary",
    locale: "en_BD",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "Study Diary · Arin & Emon",
    description:
      "Private study diary — plans, points, notes, and rewards for two.",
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
        className={`${display.variable} ${body.variable} antialiased`}
        suppressHydrationWarning
      >
        <Providers demoMode={demo}>
          <AppShell demoBanner={demo ? DEMO_BANNER : null}>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
