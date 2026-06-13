import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "UV-Skin Twin",
  description: "자외선 기반 피부 노화 디지털 트윈 교육용 시뮬레이터"
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
