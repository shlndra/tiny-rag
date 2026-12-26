import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import "./globals.css";

const ibmPlexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  variable: "--font-ibm-plex-sans",
  weight: ["400", "500", "600"],
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  variable: "--font-ibm-plex-mono",
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "tiny-rag — Hybrid Retrieval & Grounding Workbench",
  description:
    "Client-side RAG workbench in TypeScript: recursive chunking, Okapi BM25, TF-IDF + randomized SVD embeddings, HNSW graph indexing, RRF + MMR fusion, citation grounding, and IR evaluation.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${ibmPlexSans.variable} ${ibmPlexMono.variable}`}>
      <body className="min-h-screen antialiased selection:bg-[#0f766e]/15 selection:text-[#171717]">
        {children}
      </body>
    </html>
  );
}
