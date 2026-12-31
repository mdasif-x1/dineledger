import type { ReactNode } from "react";
import "./globals.css";

export const metadata = {
  title: "Restaurant Portal",
  description: "Menu, billing, and guest rewards portal.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
