// Vérifications nécessitant le disque (Node uniquement ; js/data.mjs reste compatible navigateur).
import { statSync } from 'node:fs';

export const LABELS = ['Sous-sol', 'RDC', '1er', '2e', '3e', 'Toit', 'Extérieur'];
export const MAX_PLAN_BYTES = 250 * 1024;

/** Erreurs sur les plans d'étage : au moins un étage, label valide, image existante et < 250 Ko. */
export function validatePlans(maps, root) {
  const errors = [];
  for (const m of maps) {
    const where = `map « ${m.slug} »`;
    if (!Array.isArray(m.etages) || !m.etages.length) { errors.push(`${where} : aucun étage`); continue; }
    for (const e of m.etages) {
      const w = `${where} étage « ${e.id} »`;
      if (!LABELS.includes(e.label)) errors.push(`${w} : label invalide « ${e.label} »`);
      if (typeof e.image !== 'string' || !e.image.endsWith('.webp')) { errors.push(`${w} : image .webp manquante`); continue; }
      try {
        const size = statSync(new URL(e.image, root)).size;
        if (size >= MAX_PLAN_BYTES) errors.push(`${w} : ${size} octets, ≥ 250 Ko`);
      } catch { errors.push(`${w} : fichier introuvable « ${e.image} »`); }
    }
  }
  return errors;
}
