import "./globals.css";
import type { Metadata } from "next";
export const metadata: Metadata = { title: "Viral Analyzer AI", description: "Analysez vos vidéos courtes et améliorez leur impact." };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="fr"><body>{children}</body></html>;
}