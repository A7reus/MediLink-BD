import type { Metadata, Viewport } from "next";
import { ServiceWorker } from "@/components/pwa/ServiceWorker";
import { SkipLink } from "@/components/shell/SkipLink";
import { LocaleSync } from "@/i18n/LocaleSync";
import { DemoProvider } from "@/store/DemoProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "MediLink BD", template: "%s · MediLink BD" },
  description:
    "Find medicine in stock near you and request blood through verified facilities. Demo prototype.",
  applicationName: "MediLink BD",
  appleWebApp: { capable: true, title: "MediLink BD", statusBarStyle: "default" },
  icons: {
    icon: [{ url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#087f78",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // `lang` is updated on the client from the persisted locale (LocaleSync).
    <html lang="en">
      <body>
        <DemoProvider>
          <LocaleSync />
          <SkipLink />
          <ServiceWorker />
          {children}
        </DemoProvider>
      </body>
    </html>
  );
}
