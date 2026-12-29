// The makes, models and years offered wherever a car is chosen (three drop-down lists): the cars and
// vans sold since 1990. Here, those found on European forecourts, with the years they were sold new in
// Europe; the rest of the world is in vehicle-catalog-world.ts, and both are merged below. An open
// range ("2019-") is still on sale. A plain table rather than a service: nothing to pay, nothing to
// fail, and a missing car is added on one line. The form also takes a make or a model typed by hand
// (OTHER). Pure data, checked offline by scripts/check-vehicle-catalog.ts.

import { WORLD } from './vehicle-catalog-world'

const FIRST_YEAR = 1990

/** The last entry of the make and model lists: typed by hand. */
export const OTHER = 'other'

const CATALOG: Record<string, string> = {
  'Abarth': '500:2008-2024;500e:2023-;595:2012-2024;600e:2024-;695:2012-2024;124 Spider:2016-2020;Grande Punto:2007-2010;Punto Evo:2010-2012',
  'Alfa Romeo': '147:2000-2010;156:1997-2007;159:2005-2011;166:1998-2007;4C:2013-2020;Brera:2005-2010;Giulia:2016-;Giulietta:2010-2020;GT:2003-2010;Junior:2024-;MiTo:2008-2018;Spider:2006-2010;Stelvio:2017-;Tonale:2022-',
  'Alpine': 'A110:2017-;A290:2024-;A390:2025-',
  'Aston Martin': 'DB9:2004-2016;DB11:2016-2023;DB12:2023-;DBS:2007-2024;DBX:2020-;Rapide:2010-2020;V8 Vantage:2005-2018;Vanquish:2001-;Vantage:2018-',
  'Audi': '80:1990-1996;100:1990-1994;A1:2010-;A2:1999-2005;A3:1996-;A4:1994-2025;A5:2007-;A6:1994-;A6 e-tron:2024-;A7:2010-;A8:1994-;Cabriolet:1991-2000;e-tron:2018-2022;e-tron GT:2021-;Q2:2016-;Q3:2011-;Q4 e-tron:2021-;Q5:2008-;Q6 e-tron:2024-;Q7:2005-;Q8:2018-;Q8 e-tron:2022-2025;R8:2007-2024;RS 3:2011-;RS 4:2000-2025;RS 5:2010-;RS 6:2002-;RS 7:2013-;RS Q3:2013-;RS Q8:2019-;S1:2014-2018;S3:1999-;S4:1997-2025;S5:2007-;TT:1998-2023',
  'Bentley': 'Bentayga:2015-;Continental GT:2003-;Flying Spur:2005-;Mulsanne:2010-2020',
  'BMW': 'i3:2013-2022;i4:2021-;i5:2023-;i7:2022-;i8:2014-2020;iX:2021-;iX1:2022-;iX2:2024-;iX3:2020-;M2:2015-;M3:1992-;M4:2014-;M5:1990-;M8:2019-;Série 1:2004-;Série 2:2014-;Série 2 Active Tourer:2014-;Série 2 Gran Coupé:2020-;Série 2 Gran Tourer:2015-2021;Série 3:1990-;Série 3 Gran Turismo:2013-2020;Série 4:2013-;Série 5:1990-;Série 5 Gran Turismo:2009-2017;Série 6:2003-2018;Série 6 Gran Turismo:2017-2023;Série 7:1990-;Série 8:1990-;X1:2009-;X2:2018-;X3:2003-;X4:2014-2025;X5:1999-;X6:2008-;X7:2019-;XM:2022-;Z3:1995-2002;Z4:2002-2025',
  'BYD': 'Atto 2:2025-;Atto 3:2022-;Dolphin:2023-;Dolphin Surf:2025-;Han:2022-;Seal:2023-;Seal U:2023-;Sealion 7:2024-;Tang:2021-',
  'Cadillac': 'CTS:2003-2019;Escalade:2003-;Lyriq:2024-;SRX:2004-2016',
  'Chevrolet': 'Aveo:2005-2014;Camaro:2011-2019;Captiva:2006-2015;Corvette:1990-;Cruze:2009-2015;Epica:2006-2011;Kalos:2004-2008;Lacetti:2004-2010;Matiz:2005-2010;Orlando:2011-2015;Spark:2010-2015;Trax:2013-2015;Volt:2011-2015',
  'Chrysler': '300C:2004-2012;Crossfire:2003-2008;Grand Voyager:1995-2011;Neon:1994-2005;PT Cruiser:2000-2010;Sebring:2001-2010;Voyager:1990-2008',
  'Citroën': 'Ami:2020-;AX:1990-1998;Berlingo:1996-;BX:1990-1994;C-Crosser:2007-2012;C-Elysée:2012-2021;C-Zero:2010-2020;C1:2005-2022;C2:2003-2009;C3:2002-;C3 Aircross:2017-;C3 Picasso:2009-2017;C3 Pluriel:2003-2010;C4:2004-;C4 Aircross:2012-2017;C4 Cactus:2014-2020;C4 Picasso:2006-2018;C4 SpaceTourer:2018-2022;C4 X:2022-;C5:2001-2017;C5 Aircross:2018-;C5 X:2021-;C6:2005-2012;C8:2002-2014;DS3:2010-2015;DS4:2011-2015;DS5:2011-2015;ë-C3:2024-;ë-C4:2020-;Jumper:1994-;Jumpy:1995-;Nemo:2008-2017;Saxo:1996-2003;SpaceTourer:2016-;Xantia:1993-2002;XM:1990-2000;Xsara:1997-2005;Xsara Picasso:1999-2010;ZX:1991-1998',
  'Cupra': 'Ateca:2018-;Born:2021-;Formentor:2020-;Leon:2020-;Tavascan:2024-;Terramar:2024-',
  'Dacia': 'Bigster:2025-;Dokker:2012-2021;Duster:2010-;Jogger:2021-;Lodgy:2012-2022;Logan:2004-;Logan MCV:2007-2020;Sandero:2008-;Sandero Stepway:2009-;Spring:2021-',
  'Daewoo': 'Kalos:2002-2004;Lacetti:2002-2004;Lanos:1997-2003;Matiz:1998-2005;Nubira:1997-2004',
  'Daihatsu': 'Cuore:1990-2012;Materia:2006-2012;Sirion:1998-2012;Terios:1997-2012',
  'Dodge': 'Caliber:2006-2011;Challenger:2008-2023;Charger:2006-2023;Durango:1998-;Journey:2008-2011;Nitro:2007-2011;RAM:1994-;Viper:1992-2017',
  'DS': 'DS 3:2015-2019;DS 3 Crossback:2019-2022;DS 3 (SUV):2022-;DS 4:2015-;DS 5:2015-2018;DS 7:2022-;DS 7 Crossback:2017-2022;DS 9:2020-2025;N°4:2025-;N°8:2025-',
  'Ferrari': '296:2021-;360:1999-2005;458:2009-2015;488:2015-2020;550:1996-2001;599:2006-2012;612 Scaglietti:2004-2011;812:2017-2024;California:2008-2017;F12:2012-2017;F355:1994-1999;F430:2004-2009;F8:2019-2023;FF:2011-2016;GTC4 Lusso:2016-2020;Portofino:2017-2023;Purosangue:2023-;Roma:2020-;SF90:2019-',
  'Fiat': '124 Spider:2016-2020;500:2007-;500C:2009-;500e:2020-;500L:2012-2022;500X:2014-2024;600:2023-;Barchetta:1995-2005;Brava:1995-2001;Bravo:1995-2014;Coupé:1993-2000;Croma:2005-2010;Doblo:2000-;Ducato:1990-;Fiorino:2007-2024;Freemont:2011-2016;Grande Panda:2024-;Grande Punto:2005-2012;Idea:2003-2012;Multipla:1998-2010;Panda:1990-;Punto:1993-2018;Punto Evo:2009-2012;Qubo:2008-2019;Scudo:1995-;Sedici:2006-2014;Seicento:1998-2010;Stilo:2001-2007;Talento:2016-2020;Tipo:1990-;Topolino:2023-;Ulysse:1994-',
  'Ford': 'B-Max:2012-2017;Bronco:2023-2025;C-Max:2003-2019;Capri:2024-;Cougar:1998-2002;EcoSport:2014-2022;Edge:2016-2021;Escort:1990-2000;Explorer:1993-;Fiesta:1990-2023;Focus:1998-2025;Fusion:2002-2012;Galaxy:1995-2023;Grand C-Max:2010-2019;Ka:1996-2016;Ka+:2016-2020;Kuga:2008-;Maverick:1993-2007;Mondeo:1993-2022;Mustang:1990-;Mustang Mach-E:2020-;Puma:1997-;Ranger:1999-;S-Max:2006-2023;Tourneo Connect:2002-;Tourneo Courier:2014-;Tourneo Custom:2012-;Transit:1990-;Transit Connect:2002-;Transit Courier:2014-;Transit Custom:2012-',
  'Honda': 'Accord:1990-2015;Civic:1990-;CR-V:1997-;CR-Z:2010-2016;e:2020-2024;e:Ny1:2023-;FR-V:2004-2009;HR-V:1999-;Insight:2000-2014;Jazz:2002-;Legend:1990-2012;NSX:1990-2022;Prelude:1990-2001;S2000:1999-2009;ZR-V:2023-',
  'Hyundai': 'Accent:1994-2011;Atos:1998-2008;Bayon:2021-;Coupé:1996-2009;Elantra:1990-2016;Getz:2002-2009;i10:2008-;i20:2008-;i30:2007-;i40:2011-2019;Inster:2024-;Ioniq:2016-2022;Ioniq 5:2021-;Ioniq 6:2022-;Ioniq 9:2025-;ix20:2010-2019;ix35:2010-2015;ix55:2008-2012;Kona:2017-;Matrix:2001-2010;Nexo:2018-;Santa Fe:2001-;Sonata:1990-2010;Staria:2021-;Terracan:2001-2006;Tucson:2004-;Veloster:2011-2017',
  'Infiniti': 'EX:2008-2013;FX:2008-2013;G:2008-2013;Q30:2015-2019;Q50:2013-2019;Q60:2016-2019;Q70:2013-2019;QX30:2016-2019;QX70:2013-2017',
  'Isuzu': 'D-Max:2002-;Trooper:1990-2003',
  'Iveco': 'Daily:1990-',
  'Jaguar': 'E-Pace:2017-2024;F-Pace:2016-2025;F-Type:2013-2024;I-Pace:2018-2024;S-Type:1999-2007;X-Type:2001-2009;XE:2015-2024;XF:2008-2024;XJ:1990-2019;XK:1996-2014',
  'Jeep': 'Avenger:2023-;Cherokee:1990-2019;Commander:2006-2010;Compass:2006-;Gladiator:2021-2024;Grand Cherokee:1993-;Patriot:2007-2016;Renegade:2014-;Wrangler:1990-',
  'Kia': 'Carens:2000-2019;Carnival:1999-2014;Ceed:2006-;Cerato:2004-2009;EV2:2026-;EV3:2024-;EV4:2025-;EV5:2025-;EV6:2021-;EV9:2023-;Magentis:2001-2010;Niro:2016-;Optima:2012-2020;Picanto:2004-;ProCeed:2008-;Rio:2000-2023;Sorento:2002-;Soul:2009-2025;Sportage:1994-;Stinger:2017-2023;Stonic:2017-;Venga:2010-2019;XCeed:2019-',
  'Lamborghini': 'Aventador:2011-2022;Gallardo:2003-2013;Huracán:2014-2024;Murciélago:2001-2010;Revuelto:2023-;Temerario:2025-;Urus:2018-',
  'Lancia': 'Delta:1990-2014;Musa:2004-2012;Phedra:2002-2010;Thema:1990-2014;Voyager:2011-2015;Ypsilon:1996-',
  'Land Rover': 'Defender:1990-;Discovery:1990-;Discovery Sport:2014-;Freelander:1997-2014;Range Rover:1990-;Range Rover Evoque:2011-;Range Rover Sport:2005-;Range Rover Velar:2017-',
  'Leapmotor': 'B10:2025-;C10:2024-;T03:2024-',
  'Lexus': 'CT:2011-2020;ES:2018-;GS:1993-2018;IS:1999-2020;LBX:2024-;LC:2017-;LM:2023-;LS:1990-;NX:2014-;RC:2015-2024;RX:2000-;RZ:2023-;UX:2019-',
  'Lotus': 'Eletre:2023-;Elise:1996-2021;Emeya:2024-;Emira:2022-;Europa S:2006-2010;Evora:2009-2021;Exige:2000-2021',
  'Lynk & Co': '01:2021-;02:2025-;08:2025-',
  'Maserati': 'Coupé:2002-2007;Ghibli:2013-2024;GranCabrio:2010-;GranTurismo:2007-;Grecale:2022-;Levante:2016-2024;MC20:2020-;Quattroporte:1994-2024',
  'Mazda': '2:2003-;2 Hybrid:2022-;3:2003-;323:1990-2003;5:2005-2015;6:2002-2024;626:1990-2002;6e:2025-;BT-50:2006-2015;CX-3:2015-2021;CX-30:2019-;CX-5:2012-;CX-60:2022-;CX-7:2007-2012;CX-80:2024-;MPV:1996-2006;MX-30:2020-2025;MX-5:1990-;Premacy:1999-2005;RX-8:2003-2010',
  'McLaren': '540C:2015-2021;570S:2015-2021;600LT:2018-2021;650S:2014-2017;720S:2017-2022;750S:2023-;Artura:2022-;GT:2019-2023;GTS:2024-;MP4-12C:2011-2014',
  'Mercedes-Benz': '190:1990-1993;AMG GT:2014-;Citan:2012-;CLA:2013-;Classe A:1997-;Classe B:2005-;Classe C:1993-;Classe E:1993-;Classe G:1990-;Classe GLC:2015-;Classe M:1997-2015;Classe R:2006-2013;Classe S:1990-;Classe T:2022-;Classe V:1996-;Classe X:2017-2020;CLE:2023-;CLK:1997-2010;CLS:2004-2023;EQA:2021-;EQB:2021-;EQC:2019-2023;EQE:2022-;EQE SUV:2022-;EQS:2021-;EQS SUV:2022-;EQT:2023-;EQV:2020-;GL:2006-2015;GLA:2014-;GLB:2019-;GLE:2015-;GLK:2008-2015;GLS:2015-;SL:1990-;SLC:2016-2020;SLK:1996-2016;Sprinter:1995-;Viano:2003-2014;Vito:1996-',
  'MG': 'Cyberster:2024-;EHS:2020-;HS:2024-;Marvel R:2021-2024;MG3:2024-;MG4:2022-;MG5:2021-;MGF:1995-2002;MGS5:2025-;TF:2002-2011;ZR:2001-2005;ZS:2001-;ZT:2001-2005',
  'Mini': 'Aceman:2024-;Cabrio:2004-;Clubman:2007-2024;Cooper:2001-;Countryman:2010-;Coupé:2011-2015;One:2001-2024;Paceman:2012-2016;Roadster:2012-2015',
  'Mitsubishi': 'ASX:2010-;Carisma:1995-2004;Colt:1990-;Eclipse Cross:2017-;Grandis:2004-;i-MiEV:2010-2021;L200:1990-2023;Lancer:1990-2017;Outlander:2003-;Pajero:1990-2019;Space Star:1998-;Space Wagon:1990-2004',
  'Nissan': '100 NX:1990-1996;350Z:2003-2009;370Z:2009-2020;Almera:1995-2006;Ariya:2022-;Cube:2009-2011;GT-R:2008-2022;Interstar:2002-;Juke:2010-;Leaf:2010-;Micra:1990-;Murano:2004-2014;Navara:1997-2022;Note:2006-2017;NV200:2009-2021;NV300:2016-2021;NV400:2010-2021;Pathfinder:1997-2014;Patrol:1990-2009;Pixo:2009-2013;Primastar:2002-;Primera:1990-2007;Pulsar:2014-2018;Qashqai:2007-;Qashqai+2:2008-2014;Serena:1992-2001;Terrano:1993-2007;Townstar:2021-;X-Trail:2001-',
  'Omoda': '5:2024-;9:2025-',
  'Opel': 'Adam:2012-2019;Agila:2000-2014;Ampera:2011-2015;Ampera-e:2017-2020;Antara:2006-2015;Astra:1991-;Calibra:1990-1997;Cascada:2013-2019;Combo:1994-;Corsa:1990-;Crossland:2017-2024;Frontera:1991-;Grandland:2017-;GT:2007-2009;Insignia:2008-2022;Karl:2015-2019;Meriva:2003-2017;Mokka:2012-;Movano:1998-;Omega:1990-2003;Signum:2003-2008;Speedster:2000-2005;Tigra:1994-2009;Vectra:1990-2008;Vivaro:2001-;Zafira:1999-2019;Zafira Life:2019-',
  'Peugeot': '1007:2005-2009;104:1990-1990;106:1991-2003;107:2005-2014;108:2014-2021;2008:2013-;205:1990-1998;206:1998-2012;207:2006-2014;208:2012-;3008:2009-;301:2012-2021;306:1993-2002;307:2001-2008;308:2007-;4007:2007-2012;4008:2012-2017;405:1990-1997;406:1995-2004;407:2004-2011;408:2022-;5008:2009-;508:2011-2025;605:1990-1999;607:2000-2010;806:1994-2002;807:2002-2014;Bipper:2008-2017;Boxer:1994-;Expert:1995-;iOn:2010-2020;Partner:1996-;RCZ:2010-2015;Rifter:2018-;Traveller:2016-',
  'Polestar': '1:2019-2021;2:2020-;3:2023-;4:2024-',
  'Porsche': '718 Boxster:2016-2025;718 Cayman:2016-2025;911:1990-;928:1990-1995;Boxster:1996-2016;Carrera GT:2003-2006;Cayenne:2002-;Cayman:2005-2016;Macan:2014-;Panamera:2009-;Taycan:2019-',
  'Renault': '19:1990-1996;21:1990-1994;25:1990-1992;4 E-Tech:2025-;5 E-Tech:2024-;Arkana:2021-;Austral:2022-;Avantime:2001-2003;Captur:2013-;Clio:1990-;Espace:1990-;Express:1990-;Fluence:2010-2016;Grand Scénic:2003-2022;Kadjar:2015-2022;Kangoo:1997-;Koleos:2008-2023;Laguna:1994-2015;Latitude:2011-2015;Master:1990-;Mégane:1995-2024;Mégane E-Tech:2022-;Modus:2004-2012;Rafale:2024-;Safrane:1992-2000;Scénic:1996-2022;Scénic E-Tech:2024-;Symbioz:2024-;Talisman:2015-2022;Trafic:1990-;Twingo:1993-;Twizy:2012-2023;Vel Satis:2002-2009;Wind:2010-2013;Zoé:2012-2024',
  'Rolls-Royce': 'Cullinan:2018-;Dawn:2015-2023;Ghost:2010-;Phantom:2003-;Spectre:2023-;Wraith:2013-2023',
  'Rover': '200:1990-1999;25:1999-2005;400:1990-1999;45:1999-2005;600:1993-1999;75:1998-2005;Streetwise:2003-2005',
  'Saab': '9-3:1998-2012;9-5:1997-2012;900:1990-1998;9000:1990-1998',
  'Seat': 'Alhambra:1996-2020;Altea:2004-2015;Arona:2017-;Arosa:1997-2004;Ateca:2016-;Cordoba:1993-2009;Exeo:2009-2013;Ibiza:1990-;Leon:1999-;Mii:2011-2021;Tarraco:2018-2024;Toledo:1991-2019',
  'Skoda': 'Citigo:2011-2020;Elroq:2025-;Enyaq:2021-;Fabia:1999-;Felicia:1994-2001;Kamiq:2019-;Karoq:2017-;Kodiaq:2016-;Octavia:1996-;Rapid:2012-2019;Roomster:2006-2015;Scala:2019-;Superb:2001-;Yeti:2009-2017',
  'Smart': '#1:2022-;#3:2023-;#5:2025-;Crossblade:2002-2003;ForFour:2004-2021;ForTwo:1998-2024;Roadster:2003-2006',
  'SsangYong': 'Actyon:2006-;Korando:1996-;Kyron:2005-2011;Musso:1993-;Rexton:2001-;Rodius:2004-2019;Tivoli:2015-;Torres:2022-;XLV:2016-2020',
  'Subaru': 'BRZ:2012-2020;Crosstrek:2023-;Forester:1997-;Impreza:1992-2023;Justy:1990-2011;Legacy:1990-2014;Levorg:2015-2021;Outback:1999-2025;Solterra:2022-;Trezia:2011-2014;Tribeca:2006-2014;WRX STI:2014-2018;XV:2012-2023',
  'Suzuki': 'Across:2020-;Alto:1990-2014;Baleno:1995-2019;Celerio:2014-2021;e Vitara:2025-;Grand Vitara:1998-2015;Ignis:2000-;Jimny:1998-;Kizashi:2010-2015;Liana:2001-2007;S-Cross:2013-;Samurai:1990-2004;Splash:2008-2014;Swace:2020-;Swift:1990-;SX4:2006-2014;Vitara:1990-;Wagon R+:1997-2008',
  'Tesla': 'Cybertruck:2023-;Model 3:2019-;Model S:2013-2025;Model X:2016-2025;Model Y:2021-;Roadster:2009-2012',
  'Toyota': 'Auris:2007-2018;Avensis:1997-2018;Aygo:2005-2021;Aygo X:2022-;bZ4X:2022-;C-HR:2016-;Camry:1990-2024;Carina:1990-1997;Celica:1990-2005;Corolla:1990-;Corolla Cross:2022-;Corolla Verso:2001-2009;GR Yaris:2020-;GR86:2022-2024;GT86:2012-2020;Hilux:1990-;iQ:2009-2014;Land Cruiser:1990-;Mirai:2015-;MR2:1990-2005;Picnic:1996-2001;Previa:1990-2005;Prius:2000-;Prius+:2012-2020;Proace:2013-;Proace City:2020-;RAV4:1994-;Starlet:1990-1999;Supra:1990-;Urban Cruiser:2009-;Verso:2009-2018;Verso-S:2011-2016;Yaris:1999-;Yaris Cross:2021-',
  'Volkswagen': 'Amarok:2010-;Arteon:2017-2024;Beetle:2011-2019;Bora:1998-2005;Caddy:1995-;California:1990-;Caravelle:1990-;CC:2008-2017;Corrado:1990-1995;Crafter:2006-;Eos:2006-2015;Fox:2005-2011;Golf:1990-;Golf Plus:2005-2014;Golf Sportsvan:2014-2020;ID. Buzz:2022-;ID.3:2020-;ID.4:2021-;ID.5:2022-;ID.7:2023-;Jetta:1990-2018;Lupo:1998-2005;Multivan:1990-;New Beetle:1998-2010;Passat:1990-;Phaeton:2002-2016;Polo:1990-;Scirocco:1990-2017;Sharan:1995-2022;T-Cross:2019-;T-Roc:2017-;Taigo:2021-;Tayron:2025-;Tiguan:2007-;Tiguan Allspace:2017-2024;Touareg:2002-;Touran:2003-;Transporter:1990-;up!:2011-2023;Vento:1992-1998',
  'Volvo': '240:1990-1993;850:1991-1997;C30:2006-2013;C40:2021-2025;C70:1997-2013;EC40:2024-;EX30:2023-;EX40:2024-;EX90:2024-;S40:1995-2012;S60:2000-2024;S70:1996-2000;S80:1998-2016;S90:1996-;V40:1995-2019;V50:2004-2012;V60:2010-;V70:1996-2016;V90:1996-;XC40:2017-;XC60:2008-;XC70:2000-2016;XC90:2002-',
  'Xpeng': 'G6:2024-;G9:2023-;P7:2023-',
}

export interface CatalogModel { name: string; from: number; to: number | null }

// Split on the last colon: "e:Ny1:2023-" is a Honda.
const parse = (entry: string): CatalogModel => {
  const cut = entry.lastIndexOf(':')
  const [from, to] = entry.slice(cut + 1).split('-')
  return { name: entry.slice(0, cut), from: Number(from), to: to ? Number(to) : null }
}

const entries = (list?: string) => (list ?? '').split(';').filter(Boolean).map(parse)

const byName = new Intl.Collator('fr', { numeric: true })
export const MAKES: readonly string[] = [...new Set([...Object.keys(CATALOG), ...Object.keys(WORLD)])].sort(byName.compare)

/** The makes seen on most European forecourts, offered first: the whole list is long on a phone. */
export const COMMON_MAKES: readonly string[] = ['Audi', 'BMW', 'Citroën', 'Dacia', 'Fiat', 'Ford', 'Hyundai', 'Kia', 'Mercedes-Benz', 'Mini', 'Nissan', 'Opel', 'Peugeot', 'Renault', 'Seat', 'Skoda', 'Tesla', 'Toyota', 'Volkswagen', 'Volvo']

/** Both lists in one, by name: a car sold longer elsewhere keeps its widest range. */
export function modelsOf(make: string): CatalogModel[] {
  if (!MAKES.includes(make)) return []
  const models = new Map<string, CatalogModel>()
  for (const m of [...entries(CATALOG[make]), ...entries(WORLD[make])]) {
    const known = models.get(m.name)
    models.set(m.name, !known ? m : { name: m.name, from: Math.min(known.from, m.from), to: known.to === null || m.to === null ? null : Math.max(known.to, m.to) })
  }
  return [...models.values()].sort((a, b) => byName.compare(a.name, b.name))
}

/** Every other year since 1990, most recent first: the ranges above are written by hand, and a wrong
 *  one must not keep a dealer from giving the true year of his car. */
export function otherYears(make: string, model: string, now = new Date().getFullYear()): number[] {
  const known = new Set(yearsOf(make, model, now))
  return Array.from({ length: now + 2 - FIRST_YEAR }, (_, i) => now + 1 - i).filter(y => !known.has(y))
}

/** The years to offer, most recent first. A car first registered the year after its last on sale is
 *  common, and next year's cars are sold from the autumn. Any year for a car typed by hand. */
export function yearsOf(make: string, model: string, now = new Date().getFullYear()): number[] {
  const known = modelsOf(make).find(m => m.name === model)
  const last = known?.to ? Math.min(known.to + 1, now + 1) : now + 1
  const first = known ? Math.min(known.from, last) : FIRST_YEAR
  return Array.from({ length: last - first + 1 }, (_, i) => last - i)
}
