import { LEGAL_ENTITY } from '@/lib/site-config'

// LEGAL_VAT holds the invoices' wording, in Portuguese: the exemption reads in German here. A real
// VAT number, or any other wording, shows as it is.
export const VAT_DE = /^isento.*\b53\b/i.test(LEGAL_ENTITY.vat)
  ? 'Umsatzsteuerbefreit nach Artikel 53 des portugiesischen Umsatzsteuergesetzes (CIVA)'
  : LEGAL_ENTITY.vat
