import { NextRequest, NextResponse } from 'next/server';
import { LOCALE_COOKIE_MAX_AGE_SECONDS, LOCALE_COOKIE_NAME, resolveLocale, stripLocalePrefix } from '@scs/i18n';

/** Keep locale in the public URL while rewriting to the existing App Router tree. */
export function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const firstSegment = pathname.split('/')[1];
  const explicitLocale = firstSegment === 'ar' || firstSegment === 'en' ? firstSegment : null;
  const locale = resolveLocale({
    explicitLocale,
    savedLocale: request.cookies.get(LOCALE_COOKIE_NAME)?.value,
    acceptLanguage: request.headers.get('accept-language'),
  });

  if (explicitLocale) {
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set('x-scs-locale', locale);
    const destination = request.nextUrl.clone();
    destination.pathname = stripLocalePrefix(pathname);
    const response = NextResponse.rewrite(destination, { request: { headers: requestHeaders } });
    response.cookies.set(LOCALE_COOKIE_NAME, locale, { path: '/', maxAge: LOCALE_COOKIE_MAX_AGE_SECONDS, sameSite: 'lax', secure: request.nextUrl.protocol === 'https:' });
    return response;
  }

  const destination = request.nextUrl.clone();
  destination.pathname = '/' + locale + (pathname === '/' ? '' : pathname);
  const response = NextResponse.redirect(destination);
  response.cookies.set(LOCALE_COOKIE_NAME, locale, { path: '/', maxAge: LOCALE_COOKIE_MAX_AGE_SECONDS, sameSite: 'lax', secure: request.nextUrl.protocol === 'https:' });
  return response;
}

export const config = {
  matcher: ['/((?!api|_next|favicon.ico|robots.txt|sitemap.xml|manifest.webmanifest|.*\\..*).*)'],
}