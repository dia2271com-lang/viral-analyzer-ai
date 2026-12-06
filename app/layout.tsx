import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Business Manager AI",
  description: "Gérez vos clients, commandes, produits et stocks depuis un espace simple.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="fr"><body>{children}</body></html>;
}
