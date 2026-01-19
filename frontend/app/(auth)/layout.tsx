import type { Metadata } from "next";
import "../../app/globals.css";
import { Inter } from "next/font/google";
import { ThemeProvider } from "next-themes";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "GreenTrace Auth",
  description: "Login and signup for GreenTrace"
};

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={inter.className}>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <div className="min-h-screen bg-gradient-to-b from-emerald-50/60 to-white dark:from-slate-950 dark:to-slate-950 flex items-center justify-center p-4">
            {children}
          </div>
        </ThemeProvider>
      </body>
    </html>
  );
}

