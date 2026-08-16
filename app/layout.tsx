import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin", "cyrillic"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin", "cyrillic"],
});

export const metadata: Metadata = {
  title: "MPC One Tutor",
  description: "Интерактивная карта Akai MPC One+ с уроками и JSON/YAML-сценариями.",
  applicationName: "MPC One Tutor",
  authors: [{ name: "MPC One Tutor contributors" }],
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
  openGraph: {
    title: "MPC One Tutor",
    description: "Смотрите на кнопку. Повторяйте на MPC.",
    type: "website",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "MPC One Tutor" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "MPC One Tutor",
    description: "Интерактивная карта Akai MPC One+ с уроками и JSON/YAML-сценариями.",
    images: ["/og.png"],
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ru">
      <body className={`${geistSans.variable} ${geistMono.variable}`}>{children}</body>
    </html>
  );
}
