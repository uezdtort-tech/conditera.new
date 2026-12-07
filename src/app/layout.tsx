import type { Metadata } from "next";
import { Manrope, Geist_Mono } from "next/font/google";
import localFont from "next/font/local";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { ThemeProvider } from "@/components/theme-provider";

// волна 8: фирменный шрифт заголовков — Brokgauz & Efron (локальный файл,
// без обращения к Google Fonts при сборке)
const displaySerif = localFont({
  src: "../fonts/BrokgauzEfron-Regular.ttf",
  variable: "--font-display-serif",
  display: "swap",
});

const uiSans = Manrope({
  variable: "--font-ui-sans",
  subsets: ["latin", "cyrillic"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Уездный кондитер — маркетплейс: всё сладкое для вашего праздника",
    template: "%s — Уездный кондитер",
  },
  description:
    "Маркетплейс праздничного рынка: торты на заказ, десерты, сладкие столы и праздничные услуги от проверенных кондитеров. Спроектируйте индивидуальное изделие, обсудите цену и сроки, утвердите дизайн и проследите изготовление.",
  keywords: [
    "торт на заказ",
    "кондитер",
    "маркетплейс десертов",
    "свадебный торт",
    "бенто-торт",
    "сладкий стол",
    "Уездный кондитер",
  ],
  openGraph: {
    title: "Уездный кондитер — всё сладкое для вашего праздника",
    description:
      "Торты, десерты и праздничные услуги от проверенных кондитеров. Индивидуальные проекты, прозрачные цены и реальные отзывы.",
    siteName: "Уездный кондитер",
    type: "website",
    locale: "ru_RU",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru" suppressHydrationWarning>
      <head>
        {/* палитра применяется до первой отрисовки — без вспышки дефолтной схемы */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var p=localStorage.getItem('conditera-palette');if(p)document.documentElement.dataset.palette=p}catch(e){}`,
          }}
        />
      </head>
      <body
        className={`${displaySerif.variable} ${uiSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        <ThemeProvider>{children}</ThemeProvider>
        <Toaster />
        {/* schema.org JSON-LD для поисковых сниппетов */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'WebSite',
              name: 'Уездный кондитер',
              description:
                'Маркетплейс праздничного рынка: торты на заказ, десерты, сладкие столы и праздничные услуги от проверенных кондитеров.',
              inLanguage: 'ru-RU',
            }),
          }}
        />
      </body>
    </html>
  );
}
