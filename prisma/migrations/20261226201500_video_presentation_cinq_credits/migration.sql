-- La vidéo de présentation passe de 3 à 5 crédits. Le coût vit dans cette table (page admin) :
-- changer la valeur par défaut du code ne touche pas la ligne déjà créée. Un coût choisi entre-temps
-- par un administrateur est laissé tel quel.
UPDATE "AiFeature" SET "creditCost" = 5, "updatedAt" = NOW() WHERE "key" = 'presentationVideo' AND "creditCost" = 3;
