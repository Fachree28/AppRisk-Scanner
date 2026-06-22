import type { Metadata } from 'next'
import { Analytics } from '@vercel/analytics/next'
import { AuthProvider } from '@/lib/auth'
import { ScanProvider } from '@/lib/scan'
import { ModalProvider } from '@/lib/modal'
import { TopNav } from '@/components/TopNav'
import { LoginModal } from '@/components/LoginModal'
import './globals.css'

export const metadata: Metadata = {
  title: 'AppRisk Scanner',
  description: 'Static malware analysis for suspicious files',
  icons: {
    icon: [
      {
        url: '/icon-light-32x32.png',
        media: '(prefers-color-scheme: light)',
      },
      {
        url: '/icon-dark-32x32.png',
        media: '(prefers-color-scheme: dark)',
      },
      {
        url: '/icon.svg',
        type: 'image/svg+xml',
      },
    ],
    apple: '/apple-icon.png',
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="id" className="bg-slate-950">
      <body className="bg-slate-950 font-sans text-slate-200 antialiased">
        <AuthProvider>
          <ScanProvider>
            <ModalProvider>
              <TopNav />
              <LoginModal />
              {children}
              {process.env.NODE_ENV === 'production' && <Analytics />}
            </ModalProvider>
          </ScanProvider>
        </AuthProvider>
      </body>
    </html>
  )
}
