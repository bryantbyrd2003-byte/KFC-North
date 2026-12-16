import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "KFC North | Fantasy Football",
  description: "The official KFC North fantasy football league archive and record book."
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
