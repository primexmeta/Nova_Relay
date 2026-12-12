import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import { Toaster } from '@/components/ui/sonner'
import { ThemeProvider } from '@/components/theme-provider'
import { ModeProvider } from '@/components/mode-provider'
import { getSystemSettings } from '@/app/actions'

const inter = Inter({ 
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter'
})

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSystemSettings()
  
  return {
    title: settings.company_name ? `${settings.company_name} - Marketing AI` : 'Marketing AI',
    description: settings.tagline || 'Import contacts and manage campaigns',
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
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <body className={`${inter.className} min-h-screen`}>
        {/* class-based dark mode; the stored choice is applied before first paint by next-themes */}
        <ModeProvider attribute="class" defaultTheme="system" enableSystem storageKey="web-theme" disableTransitionOnChange>
          <ThemeProvider>
            {children}
            <Toaster richColors />
          </ThemeProvider>
        </ModeProvider>
      </body>
    </html>
  )
}
