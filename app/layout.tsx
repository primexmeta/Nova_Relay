import type { Metadata, Viewport } from 'next'
// Geist, the Nova family's typeface, ships inside the `geist` package: the build needs no network.
import { GeistSans } from 'geist/font/sans'
import { GeistMono } from 'geist/font/mono'
import './globals.css'
import { Toaster } from '@/components/ui/sonner'
import { ThemeProvider } from '@/components/theme-provider'
import { getSystemSettings } from '@/app/actions'

export const viewport: Viewport = {
  themeColor: '#09090B',
}

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSystemSettings()
  
  return {
    title: settings.company_name && settings.company_name !== 'Nova Relay' ? `${settings.company_name} - Nova Relay` : 'Nova Relay',
    description: settings.tagline || 'Self-hosted WhatsApp marketing and automation',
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
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className={`${GeistSans.className} min-h-screen`}>
        <ThemeProvider>
          {children}
          <Toaster richColors />
        </ThemeProvider>
      </body>
    </html>
  )
}
