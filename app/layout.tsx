import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const jetbrains = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"] });
const display = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"] });

export const viewport: Viewport = { themeColor: "#050608", colorScheme: "dark" };

export const metadata: Metadata = {
  metadataBase: new URL("https://gen-ai-five-sigma.vercel.app"),
  openGraph: { type: "website", siteName: "ReturnSignal", title: "ReturnSignal: know what every order really earns", description: "Sales, costs, stock and returns for online shops in the UK, the US and beyond, and a clear list of what to fix first." },
  twitter: { card: "summary_large_image", title: "ReturnSignal: know what every order really earns", description: "Sales, costs, stock and returns for online shops in the UK, the US and beyond, and a clear list of what to fix first." },
  title: { default: "ReturnSignal: know what every order really earns", template: "%s · ReturnSignal" },
  description: "Sales, costs, stock and returns for online shops: true profit per product, COD refusal risk, cash owed by couriers, and stock to order before the next peak.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrains.variable} ${display.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
