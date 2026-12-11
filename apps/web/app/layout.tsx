import type { Metadata } from "next";
import "./globals.css";
import { AuthWrapper } from "@/components/AuthWrapper";

export const metadata: Metadata = {
  title: "TEMUBALIK – Temukan dan Kembalikan Barang Hilang",
  description:
    "Platform komunitas untuk melaporkan dan menemukan barang hilang atau ditemukan. Temukan barang hilang Anda bersama TEMUBALIK.",
};

export default function RootLayout({
  children,
}: LayoutProps<"/">) {
  return (
    <html lang="id" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-[#F7F9FC] text-[#111827] font-sans">
        <AuthWrapper>{children}</AuthWrapper>
      </body>
    </html>
  );
}
