// app/layout.tsx — Layout racine
import type { Metadata } from 'next'
import { Geist, Geist_Mono, Cairo } from 'next/font/google'
import { LangSync } from '@/components/layout/lang-sync'
import './globals.css'

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin'] })
const geistMono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin'] })
const cairo = Cairo({ variable: '--font-arabic', subsets: ['arabic', 'latin'] })

export const metadata: Metadata = {
  title: 'PIXORA — Gestion de boutique',
  description: 'Plateforme SaaS de gestion de magasins — Ventes, Stock, Clients, Rapports',
  icons: { icon: '/favicon.ico' },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="fr" dir="ltr" suppressHydrationWarning>
      <body className={`${geistSans.variable} ${geistMono.variable} ${cairo.variable} antialiased`}>
        <LangSync />
        {children}
      </body>
    </html>
  )
}
