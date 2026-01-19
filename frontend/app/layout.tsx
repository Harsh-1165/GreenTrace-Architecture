import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "next-themes";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "GreenTrace - Agricultural Marketplace",
  description: "Connect farmers, experts, and buyers in a transparent agricultural marketplace.",
  metadataBase: new URL("https://greentrace.example.com"),
  openGraph: {
    title: "GreenTrace - Agricultural Marketplace",
    description: "Real-time mandi prices, crop advisory, and trusted farm-to-fork commerce.",
    url: "https://greentrace.example.com",
    siteName: "GreenTrace",
    type: "website"
  }
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={inter.className}>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}

