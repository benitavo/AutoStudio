import type { Config } from 'tailwindcss'
import tailwindcssAnimate from 'tailwindcss-animate'

const config: Config = {
  darkMode: 'media',
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        // ── Dark surface (charcoal — primary background, unified across marketing + app) ─
        charcoal: {
          DEFAULT: '#15171A', // the chart's ink (as.ink), so the app's last charcoal classes match it
          50:  '#F4F5F6',
          100: '#E4E6E8',
          200: '#C7CBD0',
          300: '#9FA5AD',
          400: '#6D737C',
          500: '#4A4F57',
          600: '#33363C',
          700: '#24262B',
          800: '#1D2026',
          900: '#0B0C0F',
        },
        // ── Off-white text on dark surfaces ──────────────────────────────
        offwhite: {
          DEFAULT: '#F4F5F7',
          50:  '#FFFFFF',
          100: '#FDFDFE',
          200: '#F4F5F7',
          300: '#E4E6E9',
          400: '#CBCED3',
          500: '#AEB2B9',
          600: '#8B8F97',
          700: '#6A6E75',
          800: '#494C52',
          900: '#2C2E32',
        },
        // ── Tungsten amber (primary accent, the home page's studio light; 400 = #F2A93B there).
        //    500 and up stay dark enough for white text on buttons and for links on white. ──
        accent: {
          DEFAULT: '#B86A0A',
          50:  '#FFF8EC',
          100: '#FDEDD0',
          200: '#F9D9A1',
          300: '#F5C26A',
          400: '#F2A93B',
          500: '#B86A0A',
          600: '#9A5806',
          700: '#7A4505',
          800: '#5C3404',
          900: '#3F2403',
        },
        // ── Accent glow (kept as token name for shadow/gradient utilities) ─
        glow: {
          DEFAULT: '#B86A0A',
          50:  '#FFF8EC',
          100: '#FDEDD0',
          200: '#F9D9A1',
          300: '#F5C26A',
          400: '#F2A93B',
          500: '#B86A0A',
          600: '#9A5806',
          700: '#7A4505',
          800: '#5C3404',
          900: '#3F2403',
        },
        // ── The chart of 14/12/2026 (DESIGN.md), Florelis' "Croquis" in VirtuAuto's colours:
        //    cream paper, graphite ink, the logo's amber for the one action. Contrasts (WCAG AA,
        //    text): ink on cream 15.6, muted on cream 7.2, ink on action 9.0, amber on cream 6.8,
        //    sand on ink 11.5, cream on ink 15.6. Action and sand are never text on cream. ──
        as: {
          ink: '#15171A',
          night: '#0B0C0F', // the home's dark room (30/12/2026): the studio renders melt into it
          cream: '#F2EFE6',
          surface: '#FFFFFF',
          line: '#DEDAD0',
          muted: '#4A4F57',
          action: '#F2A93B',
          'action-hover': '#E0952A',
          sand: '#EBCB94',
          amber: '#7A4505',
        },
        // ── Older names still read by the app (Task 9 moves it onto `as`): ink is the chart's. ──
        ink:      '#15171A',
        atelier:  '#F2F3F5',
        showroom: { DEFAULT: '#17191D', 2: '#202329', line: '#2E3238' },
        // ── Shadcn/ui tokens ─────────────────────────────────────────────
        border:     'hsl(var(--border))',
        input:      'hsl(var(--input))',
        ring:       'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        primary:   { DEFAULT: 'hsl(var(--primary))',   foreground: 'hsl(var(--primary-foreground))'   },
        secondary: { DEFAULT: 'hsl(var(--secondary))', foreground: 'hsl(var(--secondary-foreground))' },
        muted:     { DEFAULT: 'hsl(var(--muted))',     foreground: 'hsl(var(--muted-foreground))'     },
        card:      { DEFAULT: 'hsl(var(--card))',      foreground: 'hsl(var(--card-foreground))'      },
      },
      // src/lib/fonts.ts: Inter for text, Archivo at 75 % for headings (`font-display`, and every
      // h1–h6 in globals.css), Inter's italic for notes and captions (`font-note`).
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        display: ['var(--font-archivo)', 'var(--font-sans)', 'system-ui', 'sans-serif'],
        note: ['var(--font-note)', 'var(--font-sans)', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        // The near-square corners of a sketch's labels (Florelis' chart B).
        img: '2px',
        card: '4px',
        lg:  'var(--radius)',
        md:  'calc(var(--radius) - 2px)',
        sm:  'calc(var(--radius) - 4px)',
        '2xl': '1rem',
        '3xl': '1.5rem',
        '4xl': '2rem',
      },
      boxShadow: {
        'accent-sm':  '0 1px 2px rgba(20,22,26,0.08), 0 4px 12px -4px rgba(184,106,10,0.35)',
        'accent-md':  '0 1px 2px rgba(20,22,26,0.08), 0 10px 24px -8px rgba(184,106,10,0.40)',
        'card':       '0 1px 3px rgba(20,22,26,0.05), 0 8px 24px -4px rgba(20,22,26,0.08)',
        'card-hover': '0 1px 3px rgba(20,22,26,0.06), 0 16px 40px -4px rgba(20,22,26,0.12)',
      },
    },
  },
  plugins: [tailwindcssAnimate],
}
export default config
