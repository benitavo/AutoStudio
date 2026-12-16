import { createNavigation } from 'next-intl/navigation'
import { routing } from './routing-config'

export * from './routing-config'

// Locale-aware Link, useRouter, etc. — drop-in replacements for next/link & next/navigation
export const { Link, redirect, usePathname, useRouter, getPathname } = createNavigation(routing)
