---
title: "Realistic car shadows and reflections when swapping a background"
meta_title: "Realistic car shadow after a background swap: why cars float"
slug: realistic-car-shadow-background-swap
ref: realistic-shadows
description: "Why cut-out cars look like they float, and how to get realistic shadows and reflections when you change the background of a car photo."
keyword: realistic car shadow background swap
keywords_secondaires: [car cut out shadow, car floating background removal, add shadow car photo, car reflections new background]
categorie: Outils et IA
date: 2026-12-17
temps_lecture: 6
auteur: Antoine R.
image: /guides/images/grille-citadine.webp
image_alt: "Four pictures of a grey small hatchback: on an outdoor car lot, in a bright showroom, in a white studio and in an evening showroom"
image_legende: "A grey hatchback: the starting photo on a lot (a generated example, shot the way a dealer would) and three real VirtuAuto renders of it in the bright showroom, white studio and evening showroom."
---

Most people cannot say exactly why a pasted car looks fake, but they see it immediately. The car seems to hover above the floor, its paint reflects a world that is not there, and the light on it does not match the room. The cause is almost always the same: the shadow and the reflections. Getting a **realistic car shadow after a background swap** is what separates a photo that looks taken in a studio from one that looks assembled.

This guide explains why cut-out cars float and what makes shadows and reflections believable.

## Why cut-out cars float

When a car is cut out of its photo and placed on a new background, it loses its connection to the ground. In the original photo, the car was standing on tarmac, lit by the sky, and the tarmac under it was darker. All that disappears with the old background.

The eye uses several clues to understand that an object is resting on a surface:

- **a contact shadow**: a thin, very dark line where each tyre touches the ground;
- **an ambient shadow**: a soft darker area under the whole car, where the body blocks light from above;
- **a cast shadow**: a longer shadow in the direction away from the main light source, if there is one;
- **a reflection on the floor**, on glossy surfaces;
- **reflections in the paint** that match the surroundings.

A cut-out removes all five. Even a well-cut car on a perfect background then looks pasted.

## The shadow under the car

### Contact shadows

The darkest point of any car photo is where the tyres meet the ground. Without that dark line, the car hovers. It must be sharp and very dark right at the contact point, fading quickly outwards.

### The ambient shadow

Under the car, the floor receives less light. The result is a soft, diffuse shadow, darkest under the middle of the car and between the wheels, fading towards the edges. In a studio with overhead lights, it is the main shadow.

### The direction of light

If the setting has a clear light source, such as large windows on one side, the shadow should extend away from it. A shadow falling towards the window looks wrong even to someone who does not know why.

## Reflections

### On the floor

On a glossy studio or showroom floor, the car is reflected below itself, faintly and blurred. A car on a glossy floor without any reflection looks pasted. On a matt floor, there is no reflection, only the shadow.

### In the paint and glass

This is the harder part. The car's paint and windows reflect the place where the photo was taken: sky, buildings, other cars. Placed in a white studio, the car should reflect white walls and lights, not a car park. Simple cut-out tools cannot fix this, because the reflections are part of the car in the image.

A light-coloured car hides these mismatches more than a dark one. On a black or dark metallic car, old reflections are very visible. See [avoiding reflections in car photos](/en/guides/avoid-reflections-car-photos).

## Matching the light

The car was lit by one environment and is now in another. For the image to be believable:

- the **direction** of the light on the car should match the setting;
- the **softness** should match: a car in hard sunlight in a soft studio looks wrong;
- the **colour** should match: a car lit by warm evening light in a cool white studio looks tinted.

Shooting in soft, even light (an overcast day or open shade) gives the most flexible starting photo, because it suits most settings. Our guide on [virtual showroom backgrounds](/en/guides/virtual-showroom-car-background) covers the starting photo in more detail, and the one on [batch editing car photos](/en/guides/batch-edit-car-photos) explains how to keep the light consistent across a whole set.

## How to get it right

### Manually

In image-editing software, a skilled retoucher can paint contact and ambient shadows, add a floor reflection, adjust the light on the car and reduce mismatched reflections. It works, but it takes time per photo, and doing it consistently across a whole stock is hard.

### With generative rendering

A generative AI model does not paste the car; it produces a new image of the car in the setting, with the shadow, the floor reflection and the light computed together. That is why the result looks photographed rather than assembled.

This is what VirtuAuto does. The image at the top of this guide shows a grey hatchback: the starting photo on a wet lot (a generated example) and three real VirtuAuto renders of the same photo in the bright showroom, the white studio and the evening showroom. In each, the car keeps its shape, paint and wheels, and gets a shadow and light consistent with the new setting. If a render needs adjusting, you can retouch it in one sentence, for example to make the light warmer or reduce reflections on the windscreen; a request that would change the car is not applied.

The car must stay as photographed. A generative model can occasionally reinterpret a detail, so reread every render. See [checking an AI-edited car photo before publishing](/en/guides/check-ai-car-photo-before-publishing).

> **From the field** To judge a render quickly, look only at the bottom of the tyres. If they sit in a dark line on the floor, the car stands; if the floor colour reaches right up to the tyre, it floats, and buyers will feel it even if they cannot say why.

![Left, a Nissan X-Trail in profile in front of a shop, right, the same car in the Black studio backdrop](/examples/x-trail/avant-apres-3.webp "Left, the photo: the shop behind shows through the windows (people blurred). Right, the VirtuAuto picture in the Black studio backdrop: only the studio shows through the windows, and the shadow sits under the tyres. Photo: Tokumeigakarinoaoshima, Wikimedia Commons, CC0.")

## A quick checklist for any background swap

- Dark contact shadow under each tyre.
- Soft ambient shadow under the car.
- Shadow direction consistent with the setting's light.
- Floor reflection on glossy floors, none on matt.
- Paint and glass reflections that fit the new setting.
- Light on the car matching the setting's direction, softness and colour.
- Clean edges around mirrors, antennas, wheels and windows.

## Frequently asked questions

**Why does my car look like it is floating after removing the background?**
Because the cut-out removed the shadows under the car and the reflections that connected it to the ground. A contact shadow under each tyre and a soft shadow under the car fix most of it.

**Can I add a shadow to a cut-out car?**
Yes, in image-editing software, by painting a dark contact line and a soft ambient shadow. It takes time to do well and consistently.

**Do AI background tools add realistic shadows?**
Generative tools like VirtuAuto produce the shadow, floor reflection and light together with the new setting. Simple cut-out tools often do not.

**Why do the reflections look wrong on my edited car photo?**
The paint still reflects the original surroundings. Simple cut-outs cannot change that; a generative render can adjust reflections to the new setting.

---

*Want cars that stand on the floor instead of floating? Try VirtuAuto on one of your photos: your first renders are free, and no card is needed.*
