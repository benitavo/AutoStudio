---
title: "Ombre et reflets d'une voiture en photomontage : pourquoi elle flotte"
meta_title: "Ombre de voiture en photomontage : éviter l'effet voiture collée"
slug: ombre-voiture-photomontage
ref: realistic-shadows
description: "Pourquoi une voiture détourée semble flotter sur son nouveau fond, et comment obtenir une ombre et des reflets réalistes quand on change le décor d'une photo."
keyword: ombre voiture photomontage
keywords_secondaires: [ombre réaliste voiture fond, voiture détourée flotte, reflet sol photo voiture, ombre portée voiture photoshop]
categorie: Outils et IA
date: 2026-12-17
temps_lecture: 6
auteur: Antoine R.
image: /guides/images/grille-citadine.webp
image_alt: "Grille de quatre images d'une citadine grise : la photo de départ sur un parc, puis la même citadine dans un showroom lumineux, en studio blanc et dans un showroom du soir"
image_legende: "La même citadine : la photo de départ sur un parc (un exemple généré) et trois vrais rendus VirtuAuto. Dans chaque décor, l'ombre et les reflets au sol suivent la lumière du lieu."
---

On a tous vu ces photos d'annonces où la voiture a été détourée et posée sur un fond blanc ou un décor de showroom, et où quelque chose cloche sans qu'on sache dire quoi. Le plus souvent, c'est l'ombre. Sans **ombre réaliste, une voiture en photomontage** semble flotter quelques centimètres au-dessus du sol, ou paraît collée sur l'image comme un autocollant.

Ce guide explique ce qui fait qu'une voiture paraît posée, pourquoi les montages simples échouent, et comment obtenir une ombre et des reflets crédibles.

## Ce que l'œil attend sous une voiture

Une voiture réelle posée sur un sol produit plusieurs effets lumineux, que l'œil connaît sans y penser :

### L'ombre de contact

Juste sous les pneus, là où le caoutchouc touche le sol, l'ombre est très dense, presque noire, et très nette. C'est elle qui « pose » la voiture. Sans elle, les roues semblent flotter.

### L'ombre sous la caisse

Sous le plancher, une zone d'ombre plus large et plus douce, plus sombre au centre, qui s'éclaircit vers les bords. Sa forme dépend de la garde au sol et de la lumière.

### L'ombre portée

Si la lumière principale vient d'un côté, la voiture projette une ombre dans la direction opposée. En studio, avec un grand éclairage au plafond, cette ombre est courte et diffuse ; en plein soleil, elle est longue et nette.

### Le reflet au sol

Sur un sol brillant (showroom, studio à sol laqué), la voiture se reflète, plus ou moins nettement selon la brillance du sol.

### Les reflets sur la carrosserie

La carrosserie reflète son environnement. Dans un showroom, elle reflète les baies, le plafond, les murs. Si elle reflète encore le parking où elle a été photographiée, l'image se contredit.

## Pourquoi les montages simples échouent

Le détourage, manuel ou automatique, découpe la voiture et supprime tout le reste, y compris son ombre d'origine. On la pose sur le nouveau fond, et il manque :

- **l'ombre de contact** : les roues ne touchent rien ;
- **l'ombre sous la caisse** : la voiture paraît légère ;
- **la cohérence de la lumière** : la voiture est éclairée comme sur le parc, pas comme dans le nouveau décor ;
- **les reflets** : la carrosserie reflète l'ancien lieu, le sol ne reflète pas la voiture.

Notre article sur [les limites du détourage IA gratuit](/blog/detourage-ia-gratuit-voiture-limites) détaille ces défauts, et notre guide pour [enlever l'arrière-plan d'une photo de voiture](/guides/enlever-arriere-plan-photo-voiture) explique les étapes manuelles.

## Recréer l'ombre à la main

Dans un logiciel de retouche, on peut reconstruire ces effets :

1. **l'ombre de contact** : un trait sombre et flou très court sous chaque pneu, au point de contact ;
2. **l'ombre sous la caisse** : une forme sombre et très floue sous le plancher, opacité modérée ;
3. **l'ombre portée** : une copie déformée et floutée de la silhouette, dans la direction opposée à la lumière du décor ;
4. **le reflet au sol** : une copie retournée de la voiture, atténuée et dégradée, si le sol est brillant.

C'est faisable, mais long, et le résultat dépend beaucoup de l'expérience du retoucheur. Sur un stock entier, cela devient vite impraticable. Et cela ne règle pas les reflets de l'ancien décor sur la carrosserie.

## L'approche générative : redessiner le décor, pas découper la voiture

Un modèle d'IA générative peut produire une image où le nouveau décor est dessiné autour de la voiture, avec les ombres et les reflets correspondant à ce décor. C'est l'approche de VirtuAuto : la voiture est conservée, le décor est redessiné, et l'ombre au sol, l'ombre de contact et les reflets suivent la lumière du nouveau lieu.

L'image en tête de ce guide montre une citadine photographiée sur un parc, puis rendue dans trois décors : le Showroom lumière, le Studio blanc et le Showroom du soir. Dans chacun, l'ombre et les reflets au sol correspondent à la lumière du décor, et non à celle du parc d'origine.

![À gauche, un Nissan X-Trail de profil devant un magasin, à droite le même dans le décor Studio noir](/examples/x-trail/avant-apres-3.webp "À gauche, la photo : on voit le magasin derrière à travers les vitres (personnes floutées). À droite, le rendu VirtuAuto dans le décor Studio noir : à travers les vitres, on ne voit plus que le studio, et l'ombre se pose sous les pneus. Photo : Tokumeigakarinoaoshima, Wikimedia Commons, CC0.")

Deux précautions restent nécessaires :

- **la photo de départ compte** : une voiture photographiée en plein soleil avec des reflets durs sur la carrosserie reste plus difficile à intégrer qu'une voiture photographiée par ciel couvert. Notre guide pour [éviter les reflets](/guides/eviter-reflets-photo-voiture) aide à préparer la prise de vue ;
- **la relecture** : vérifiez la jonction entre les pneus et le sol, la présence de l'ombre sous la caisse, et l'absence de reflets de l'ancien décor. Si un effet ne convient pas, une retouche en une phrase (« ombre plus douce », « réduire les reflets au sol ») peut l'ajuster sans modifier la voiture.

## Comment juger un rendu en dix secondes

1. **Regardez les roues** : touchent-elles le sol, avec une ombre dense au contact ?
2. **Regardez sous la voiture** : y a-t-il une zone d'ombre cohérente ?
3. **Regardez la direction de la lumière** : la voiture est-elle éclairée du même côté que le décor ?
4. **Regardez les flancs** : reflètent-ils le nouveau décor, ou un parking ?
5. **Regardez le sol** : si le sol est brillant, reflète-t-il la voiture ?

Notre guide pour [vérifier une photo de voiture retouchée par IA](/guides/verifier-photo-voiture-ia) complète ce contrôle par les points qui concernent la voiture elle-même.

> **Retour de terrain** Pour savoir si une voiture flotte, masquez avec votre main tout ce qui est au-dessus des roues, et ne regardez que la bande du sol. Une voiture mal posée se voit immédiatement.

## Questions fréquentes

**Pourquoi une voiture détourée semble-t-elle flotter ?**
Parce que le détourage supprime son ombre de contact et son ombre sous la caisse. Sans elles, les roues ne semblent rien toucher.

**Peut-on ajouter une ombre automatiquement ?**
Certains outils ajoutent une ombre générique sous la voiture. C'est mieux que rien, mais elle correspond rarement à la lumière du décor. Un rendu qui redessine le décor autour de la voiture donne une ombre plus cohérente.

**Les reflets de l'ancien décor sur la carrosserie sont-ils un problème ?**
Oui, c'est l'un des signes les plus fréquents de montage. Un bon rendu doit les remplacer par des reflets cohérents avec le nouveau décor, sans modifier la carrosserie elle-même.

---

*Comparez par vous-même : importez une photo prise sur votre parc dans VirtuAuto et regardez l'ombre sous les roues. Les premiers rendus sont offerts, sans carte bancaire.*
