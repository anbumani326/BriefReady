import type { Metadata, Viewport } from "next";
import "./globals.css";

const title = "BriefReady: turn a vague request into a brief you can trust";
const description =
  "Paste a client's project request. BriefReady separates what is Confirmed, Unclear and Missing, quotes the client's own words, and drafts the brief and the questions to ask.";

// Link previews need full web addresses. Vercel provides the site's address by itself.
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;

// The icons and the preview image are found by their file names in this folder.
export const metadata: Metadata = {
  metadataBase: new URL(host ? `https://${host}` : "http://localhost:3000"),
  title,
  description,
  applicationName: "BriefReady",
  authors: [{ name: "Anbumani M" }],
  openGraph: { type: "website", siteName: "BriefReady", url: "/", title, description },
  twitter: { card: "summary_large_image", title, description },
};

export const viewport: Viewport = { themeColor: "#4f39f6" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
