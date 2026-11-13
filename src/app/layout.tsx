import type { Metadata, Viewport } from "next";
import { Cinzel, Jost } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

const cinzel = Cinzel({
  variable: "--font-cinzel",
  subsets: ["latin"],
  weight: ["600", "700"],
});

const jost = Jost({
  variable: "--font-jost",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
});

export const metadata: Metadata = {
  title: "NEGRET'S — Sistema & Licenciadora",
  description:
    "Sistema NEGRET'S de assistência técnica com licenciamento comercial: trial de 30 dias, ativação via Pix (Mercado Pago) e painel administrativo.",
  icons: {
    icon: "/icon-192.png",
    apple: "/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#080808",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body
        className={`${jost.variable} ${cinzel.variable} antialiased bg-[#080808] text-[#ece7dc]`}
        style={{ fontFamily: "var(--font-jost), 'Segoe UI', sans-serif" }}
      >
        {children}
        <Toaster />
      </body>
    </html>
  );
}
