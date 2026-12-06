import type { Metadata } from "next";

// page.tsx is a client component and cannot export metadata. Keeps the canonical this page had before it was
// removed from the root layout (see app/sitemap.ts: /register canonicalises to "/"). Renders nothing of its own.
export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

export default function RegisterLayout({ children }: { children: React.ReactNode }) {
  return children;
}
