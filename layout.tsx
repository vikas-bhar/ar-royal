import type { Metadata, Viewport } from "next";
import "@fontsource/anton/latin-400.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "@fontsource/barlow/latin-700.css";
import "./globals.css";
export const metadata: Metadata = {
  title: "Vector Strike | Gyro FPS",
  description: "Mobile camera laser tag and 360° drone training.",
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#100f0e",
  viewportFit: "cover",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
