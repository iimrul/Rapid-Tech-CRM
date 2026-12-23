import type { Metadata } from "next";
import { Outfit } from "next/font/google";
import { InlineScript } from "@/components/shell/inline-script";
import { ThemeKeeper } from "@/components/shell/theme";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "Rapid Tech CRM", template: "%s · Rapid Tech CRM" },
  description: "Clients, projects and everyday tasks in one place.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // data-theme is the look, day or night. The script in the head sets it
    // while the browser reads the page, so a page that should be dark is never
    // drawn light first; React is told not to mind that it then differs from
    // the "light" written here.
    <html
      lang="en"
      data-theme="light"
      suppressHydrationWarning
      className={`${outfit.variable} h-full antialiased`}
    >
      <head>
        <InlineScript html={THEME_SCRIPT} />
      </head>
      <body className="flex min-h-full flex-col font-sans">
        <ThemeKeeper />
        {children}
      </body>
    </html>
  );
}
