import type { Locale } from '@/i18n/routing-config'

// What the voice says in the demonstration video of the public pages. The car does not exist, nor do
// its figures. Written in each language, not translated: it is spoken.
export const DEMO_COMMENTARY: Record<Locale, readonly string[]> = {
  fr: [
    'Regardez bien cette compacte rouge.',
    'Sous le capot, 150 chevaux et une boîte automatique.',
    'Dehors, jantes noires et étriers rouges.',
    'Derrière, 380 litres de coffre : prête pour le week-end.',
    '42 000 kilomètres, première main, carnet à jour.',
    'Et elle vous attend au garage.',
  ],
  en: [
    'Take a good look at this red hatchback.',
    'Under the bonnet, 150 horsepower and an automatic gearbox.',
    'Outside, black wheels and red brake calipers.',
    'In the back, a 380-litre boot: ready for the weekend.',
    '26,000 miles, one owner, full service history.',
    'And it is waiting for you at the garage.',
  ],
  es: [
    'Fíjese bien en este compacto rojo.',
    'Bajo el capó, 150 caballos y cambio automático.',
    'Por fuera, llantas negras y pinzas de freno rojas.',
    'Detrás, 380 litros de maletero: listo para el fin de semana.',
    '42.000 kilómetros, un solo dueño, revisiones al día.',
    'Y le está esperando en el concesionario.',
  ],
  pt: [
    'Repare bem neste compacto vermelho.',
    'Debaixo do capô, 150 cavalos e caixa automática.',
    'Por fora, jantes pretas e pinças de travão vermelhas.',
    'Atrás, 380 litros de bagageira: pronto para o fim de semana.',
    '42 000 quilómetros, um só dono, revisões em dia.',
    'E está à sua espera no stand.',
  ],
  it: [
    'Guardate bene questa compatta rossa.',
    'Sotto il cofano, 150 cavalli e cambio automatico.',
    'Fuori, cerchi neri e pinze dei freni rosse.',
    'Dietro, 380 litri di bagagliaio: pronta per il weekend.',
    '42.000 chilometri, unico proprietario, tagliandi in regola.',
    'E vi aspetta in concessionaria.',
  ],
}
