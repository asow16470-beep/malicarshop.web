export const categoryLabels = {
  moteur: 'Moteur',
  transmission: 'Transmission',
  freinage: 'Freinage',
  suspension: 'Suspension et direction',
  electricite: 'Électricité et électronique',
  carrosserie: 'Carrosserie',
  eclairage: 'Éclairage',
  pneus: 'Pneus et jantes',
  climatisation: 'Climatisation',
  echappement: 'Échappement',
  accessoires: 'Accessoires',
  entretien: 'Entretien et consommables'
};
export const conditions = { neuf: 'Neuf', occasion: 'Occasion', reconditionne: 'Reconditionné' };
export const availability = { en_stock: 'En stock', sur_commande: 'Sur commande', indisponible: 'Indisponible' };

export function categoriesForVehicle(type) {
  return Object.entries(categoryLabels).filter(([key]) => type !== 'moto' || key !== 'climatisation');
}
