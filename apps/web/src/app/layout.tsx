import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { DEFAULT_LOCALE, getDirection, resolveLocale } from '@scs/i18n';
import { Inter } from 'next/font/google';
import { Navbar } from '../components/Navbar';
import { AuthProvider } from '../components/AuthProvider';
import { ToastProvider } from '@scs/ui-kit';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

export const metadata: Metadata = {
  title: 'Smart Commerce Platform',
  description: 'B2B-first marketplace — retailer & merchant portal',
  icons: { icon: 'data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><text y=%22.9em%22 font-size=%2290%22>🛒</text></svg>' },
};

function getRequestLocale() {
  try {
    return resolveLocale({ explicitLocale: headers().get('x-scs-locale') });
  } catch (error) {
    if (error instanceof Error && error.message.includes('outside a request scope')) {
      return DEFAULT_LOCALE;
    }
    throw error;
  }
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = getRequestLocale();
  const direction = getDirection(locale);

  return (
    <html lang={locale} dir={direction} className={inter.variable} suppressHydrationWarning>
      <body style={{ margin: 0, background: '#f2f5f6' }}>
        <ToastProvider>
          <AuthProvider>
            <a href="#main-content" style={{
              position: 'absolute',
              left: -9999,
              top: 'auto',
              width: 1,
              height: 1,
              overflow: 'hidden',
              zIndex: 10001,
            }}>Skip to main content</a>
            <Navbar />
            <main id="main-content">
              {children}
            </main>
          </AuthProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
