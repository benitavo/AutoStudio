'use client'

import { Printer } from 'lucide-react'
import { useTr } from '@/i18n/tr'

export function PrintButton() {
  const tr = useTr()
  return <button onClick={() => window.print()} className="inline-flex min-h-11 items-center gap-2 rounded-card bg-as-action px-5 text-sm font-semibold hover:bg-as-action-hover"><Printer className="h-4 w-4" />{tr('Imprimer')}</button>
}
