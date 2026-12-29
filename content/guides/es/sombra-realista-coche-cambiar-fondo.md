---
title: "Sombra realista al cambiar el fondo de un coche"
meta_title: "Sombra realista al cambiar el fondo de una foto de coche"
slug: sombra-realista-coche-cambiar-fondo
ref: realistic-shadows
description: "Por qué un coche recortado parece flotar, qué sombras y reflejos necesita para ser creíble y cómo conseguirlos al cambiar el fondo de la foto."
keyword: sombra realista coche cambiar fondo
keywords_secondaires: [coche recortado flota, sombra coche fotomontaje, reflejos coche cambiar fondo, cambiar fondo foto coche]
categorie: Outils et IA
date: 2026-12-17
temps_lecture: 6
auteur: Antoine R.
image: /guides/images/grille-citadine.webp
image_alt: "Cuadrícula de cuatro imágenes de un compacto gris: la foto de partida en una campa, y los renders en showroom luminoso, estudio blanco y showroom nocturno"
image_legende: "El mismo compacto gris: la foto de partida (un ejemplo generado, tomado como lo haría un vendedor en la campa) y tres renders reales de VirtuAuto en Showroom luminoso, Estudio blanco y Showroom nocturno."
---

Todo el que ha recortado un coche y lo ha pegado sobre un fondo de estudio conoce el resultado: el coche parece flotar. No sabes exactamente qué falla, pero se nota que es un montaje. Casi siempre, lo que falta es la sombra. Conseguir una **sombra realista al cambiar el fondo de un coche**, junto con reflejos coherentes, es lo que separa un montaje de una foto creíble.

## Por qué un coche recortado flota

Un coche real, en cualquier lugar, interactúa con su entorno:

- **Proyecta sombra** sobre el suelo.
- **Refleja** el entorno en la carrocería y los cristales.
- **Recibe la luz** del lugar: su dirección, su color, su intensidad.
- **Se ve a través de los cristales** lo que hay detrás.

Al recortar un coche, todo eso se queda con el fondo antiguo o desaparece. El coche llega al nuevo fondo sin sombra, con los reflejos de la campa y con la luz de otro lugar. El cerebro lo detecta al instante.

## Las sombras que necesita un coche

### La sombra de contacto

Justo bajo los neumáticos, donde tocan el suelo, hay una zona muy oscura y estrecha. Es la sombra más importante: sin ella, el coche no "pisa". Es la primera que hay que mirar.

### La sombra bajo el coche

Entre las ruedas, bajo la carrocería, el suelo está en sombra. Su densidad depende de la luz: en un estudio con luz de techo, es una mancha oscura y suave bajo todo el coche.

### La sombra proyectada

Con una luz direccional (sol, foco lateral), el coche proyecta una sombra hacia un lado. Debe ir en la dirección coherente con la luz del fondo. Una sombra hacia la derecha en un fondo iluminado desde la derecha es un error evidente.

## Los reflejos

### En la carrocería

Las puertas, el capó y el techo reflejan lo que hay alrededor. En un estudio, se reflejan las fuentes de luz y las paredes; en un showroom, los ventanales. Si el coche refleja una fila de coches o un cielo gris, el montaje se delata.

### En el suelo

En un suelo brillante (showroom, estudio pulido), el coche se refleja. Un coche sin reflejo sobre un suelo que debería reflejarlo parece pegado.

### En los cristales

A través de las ventanillas debe verse el nuevo fondo, no la campa.

## Cómo resolverlo

### A mano, en un programa de retoque

Es posible: se dibuja la sombra de contacto, la sombra bajo el coche, se ajustan los reflejos, se sustituye lo que se ve a través de los cristales. Pide tiempo y práctica para cada foto, y el resultado depende mucho de quién lo haga. Para un stock que rota, rara vez es viable.

### Con un recorte automático

Los recortes automáticos separan el coche del fondo, a veces añaden una sombra genérica, pero no recalculan reflejos ni luz. Funcionan para un fondo blanco liso; en un entorno con suelo y luz, el montaje se nota.

### Con un render generativo

En lugar de recortar y pegar, la herramienta redibuja el entorno alrededor del coche y calcula la sombra, los reflejos y la luz para el nuevo lugar. Es lo que hace VirtuAuto: el coche se mantiene idéntico (carrocería, pintura, llantas, cristales, matrícula) y el entorno se genera con una sombra en el suelo y reflejos coherentes.

La imagen de arriba muestra el mismo compacto gris en su foto de partida, en una campa mojada, y en tres fondos de VirtuAuto. En cada render, el coche tiene su sombra en el suelo y la luz corresponde al nuevo entorno.

> **Desde el terreno** Para juzgar un render, mira primero los neumáticos donde tocan el suelo. Si ahí hay una sombra oscura y fina, el coche pisa; si no, el resto no convencerá aunque esté perfecto.

![A la izquierda, un Nissan X-Trail de perfil delante de una tienda, a la derecha el mismo en el fondo Estudio negro](/examples/x-trail/avant-apres-3.webp "A la izquierda, la foto: a través de las ventanillas se ve la tienda de detrás (personas difuminadas). A la derecha, la imagen de VirtuAuto en el fondo Estudio negro: por las ventanillas solo se ve el estudio, y la sombra cae bajo los neumáticos. Foto: Tokumeigakarinoaoshima, Wikimedia Commons, CC0.")

## Lo que ayuda desde la foto de partida

- **Coche entero**, con las cuatro ruedas visibles en las vistas laterales y de tres cuartos.
- **Espacio libre alrededor**: un coche pegado a otro deja menos información clara del contorno.
- **Suelo despejado** bajo el coche: sin charcos profundos ni objetos.
- **Luz uniforme**: con sol duro, la sombra original es muy marcada y puede interferir.
- **Altura de los faros**: la perspectiva del coche debe corresponder a la del fondo.

Ver la guía de [el lugar para hacer fotos de coche en exterior](/es/guides/lugar-fotos-coche-exterior).

## Revisar antes de publicar

En cada render, comprueba:

- Sombra de contacto bajo los cuatro neumáticos.
- Sombra coherente con la dirección de la luz del fondo.
- Reflejos que corresponden al nuevo entorno.
- Cristales: el nuevo fondo a través de ellos.
- El coche: idéntico a la foto original.

Si algo falla, repite el render o pide un retoque en una frase (por ejemplo, "reduce los reflejos en el parabrisas"). Una petición que cambiaría el coche no se aplica. La lista completa está en [revisar una foto de coche editada con IA](/es/guides/revisar-foto-coche-ia), y los criterios de un buen fondo en [fondos de concesionario virtual](/es/guides/fondo-concesionario-virtual-fotos-coche).

## Preguntas frecuentes

**¿Por qué un coche recortado parece flotar?**
Porque le falta la sombra en el suelo, sobre todo la sombra de contacto bajo los neumáticos, y sus reflejos y su luz no corresponden al nuevo fondo.

**¿Se puede añadir una sombra realista a mano?**
Sí, en un programa de retoque, pero lleva tiempo por foto y requiere práctica. Para un stock que rota, rara vez compensa.

**¿Un recorte automático añade sombra?**
A veces una genérica, pero no recalcula reflejos ni luz. Funciona sobre fondo blanco liso; en un entorno con suelo, se nota.

**¿VirtuAuto cambia el coche al generar la sombra?**
No debe: está configurado para mantener el coche idéntico y cambiar solo el entorno. Revisa siempre cada render.

---

*Sube la foto de un coche hecha en tu campa a VirtuAuto y mira la sombra bajo sus ruedas. Los primeros renders son gratis, sin tarjeta.*
