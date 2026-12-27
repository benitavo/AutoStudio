// Where to go after signing in: the page the middleware sent the visitor away from
// (?callbackUrl=/app/...), only when it is a path of this site, else the dashboard.
// Browsers drop tabs and newlines and read "\" as "/" while parsing a URL, so "/\t/evil.com"
// would become "//evil.com", another site: those characters are refused outright. The value is
// then parsed against a placeholder origin, which also resolves dot segments ("/.//evil.com",
// "/%2e%2e//evil.com" become "//evil.com"), and the result is kept only if it stays on that
// origin and still starts with a single "/".
export function safeCallback(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith('/') || /[\u0000-\u001f\u007f\\]/.test(raw)) return '/app'
  const base = 'https://virtuauto.invalid'
  try {
    const url = new URL(raw, base)
    const path = url.pathname + url.search + url.hash
    if (url.origin === base && path.startsWith('/') && !path.startsWith('//')) return path
  } catch {
    // Unparseable: fall through to the dashboard.
  }
  return '/app'
}
