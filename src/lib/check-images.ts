// Whether the articles and guides check that their pictures exist: while the site is built, in
// development and in the offline checks. Online, the pictures are served by the CDN and are not in the
// functions: the check would refuse every article, and /sitemap.xml, rebuilt every hour, would fail.
export const CHECK_IMAGES = process.env.NODE_ENV !== 'production' || process.env.NEXT_PHASE === 'phase-production-build'
