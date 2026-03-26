import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ThinkTree",
  description: "Phase 1 MVP for structured project knowledge trees."
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
