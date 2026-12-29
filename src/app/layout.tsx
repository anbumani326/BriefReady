import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BriefReady: turn a vague request into a brief you can trust",
  description:
    "Paste a client's project request. BriefReady separates what is Confirmed, Unclear and Missing, quotes the client's own words, and drafts the brief and the questions to ask.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
