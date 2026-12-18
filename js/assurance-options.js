export const vehicles = {
  voiture: 'Voiture', utilitaire: 'Utilitaire', moto: 'Moto ou scooter'
};
export const uses = {
  prive: 'Usage privé', professionnel: 'Usage professionnel',
  personnes: 'Transport de personnes', marchandises: 'Transport de marchandises'
};
export const formulas = {
  responsabilite: 'Responsabilité civile', tiers_etendu: 'Tiers étendu', tous_risques: 'Tous risques'
};
export const durations = [1, 3, 6, 12];
export const amountFormat = new Intl.NumberFormat('fr-FR');

export function fillOptions(form) {
  for (const [name, values] of Object.entries({
    vehicle_type: vehicles, vehicle_use: uses, formula: formulas,
    duration_months: Object.fromEntries(durations.map(months => [months, months + ' mois']))
  })) {
    form.elements[name].replaceChildren(...Object.entries(values).map(([value, label]) => new Option(label, value)));
  }
}

export function ratingUnit(vehicle) {
  return vehicle === 'moto' ? 'Cylindrée (cm³)' : 'Puissance fiscale (CV)';
}

export function ratingLimit(vehicle) {
  return vehicle === 'moto' ? 2000 : 100;
}
