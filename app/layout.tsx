import { NOVA_URL } from "@/lib/brand"
import type { Metadata, Viewport } from 'next'
// Geist, the Nova family's typeface, ships inside the `geist` package: the build needs no network.
import { GeistSans } from 'geist/font/sans'
import { GeistMono } from 'geist/font/mono'
import './globals.css'
import { Toaster } from '@/components/ui/sonner'
import { ConfirmHost } from '@/components/confirm-dialog'
import { ThemeProvider } from '@/components/theme-provider'
import { getBranding } from '@/lib/system-settings'
import { APPEARANCE_SCRIPT } from '@/lib/ui/appearance'

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#FFFFFF' },
    { media: '(prefers-color-scheme: dark)', color: '#09090B' },
  ],
}

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getBranding()
  
  return {
    title: settings.company_name && settings.company_name !== 'Nova Relay' ? `${settings.company_name} - Nova Relay` : 'Nova Relay',
    description: settings.tagline || 'Self-hosted WhatsApp marketing and automation. Part of Nova.',
    applicationName: 'Nova Relay',
    authors: [{ name: 'Nova by PrimeX Meta', url: NOVA_URL }],
    icons: {
      icon: settings.favicon_url || '/favicon.ico',
    },
  }
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    // the appearance script sets class="dark" and data-sidebar before React loads: expected, not a mismatch
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: APPEARANCE_SCRIPT }} />
      </head>
      <body className={`${GeistSans.className} min-h-screen`}>
        <ThemeProvider>
          {children}
          <Toaster richColors />
          <ConfirmHost />
        </ThemeProvider>
      </body>
    </html>
  )
}
