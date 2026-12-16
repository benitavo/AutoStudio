import { getRequestConfig } from 'next-intl/server'
import { hasLocale } from 'next-intl'
import { cookies, headers } from 'next/headers'
import { routing } from './routing'
import { COUNTRY_HEADER, LOCALE_COOKIE, REGION_HEADER, localeFromCountry, parseLocale } from './detect'

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale
  // The cookie is only read where the URL carries no language (sign-in, /app, API routes):
  // reading it on a marketing page would stop that page from being prerendered.
  let locale = hasLocale(routing.locales, requested) ? requested : null
  if (!locale) {
    const h = await headers()
    locale = parseLocale((await cookies()).get(LOCALE_COOKIE)?.value)
      ?? localeFromCountry(h.get(COUNTRY_HEADER), h.get(REGION_HEADER))
  }

  return {
    locale,
    messages: (await import(`../../messages/${locale}.json`)).default,
  }
})
