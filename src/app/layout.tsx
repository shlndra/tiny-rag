import type { Metadata } from "next";
import { JetBrains_Mono, Space_Grotesk } from "next/font/google";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
  weight: ["400", "500", "600", "700"],
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "tiny-rag — Retrieval-Augmented Generation Built from Scratch",
  description:
    "Interactive RAG engine built from scratch in pure TypeScript: chunking strategies, Okapi BM25, TF-IDF + SVD dense embeddings, HNSW vector search, RRF + MMR fusion, grounded citations, abstention guardrails, and IR benchmarks.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${spaceGrotesk.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen antialiased selection:bg-[#38bdf8]/30 selection:text-[#f2efe9]">
        {children}
      </body>
    </html>
  );
}
