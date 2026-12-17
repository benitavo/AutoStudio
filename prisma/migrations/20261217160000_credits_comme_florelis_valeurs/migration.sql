-- Same credits as Florelis (Benoit, 2026-12-17), prices unchanged: Mini 15 a month (180 a year),
-- Essentiel 50, Pro 150, Business 350; packs 20 / 55 / 115. No subscriber yet, so no one keeps
-- the former allotments. The settings row is the one /api/pricing and the grants read.
UPDATE "PricingConfig" SET
  "miniCredits" = 15,
  "essentialCredits" = 50,
  "proCredits" = 150,
  "businessCredits" = 350,
  "pack1Credits" = 20,
  "pack2Credits" = 55,
  "pack3Credits" = 115;
