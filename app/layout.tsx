import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Phantom — Operating system para sua vida",
    template: "%s · Phantom",
  },
  description:
    "Phantom é uma equipe de IA pessoal que orquestra trabalho, faculdade, vida pessoal e financeiro.",
  applicationName: "Phantom",
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#04050a",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body className="relative min-h-screen bg-void-950 text-[color:var(--color-fg)] antialiased">
        {children}
      </body>
    </html>
  );
}
