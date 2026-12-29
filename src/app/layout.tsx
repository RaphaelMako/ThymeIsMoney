import type { Metadata } from "next";
import { Zain } from "next/font/google";
import "./globals.css";
import ColorModeSync from "@/components/ColorModeSync";
import InsetShadowDefs from "@/components/InsetShadowDefs";
import { COLOR_MODE_SCRIPT } from "@/lib/colorMode";

const zain = Zain({
  variable: "--font-zain",
  subsets: ["latin"],
  weight: ["300", "400", "700", "800", "900"],
});

export const metadata: Metadata = {
  title: "Thyme",
  description: "Thyme is money — budgeting and money management",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${zain.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: COLOR_MODE_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">
        <ColorModeSync />
        <InsetShadowDefs />
        {children}
      </body>
    </html>
  );
}
