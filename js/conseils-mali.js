const destinations = {
  vehicules: {
    href: '#vehicules', label: 'Voir les véhicules', image: 'service-location.webp', width: 508, height: 412
  },
  garages: {
    href: 'garages.html#garage-recherche', label: 'Trouver un garage', image: 'service-garage.webp', width: 506, height: 412
  },
  pieces: {
    href: 'pieces-detachees.html#part-query', label: 'Rechercher une pièce', image: 'service-pieces.webp', width: 508, height: 412
  },
  assurance: {
    href: 'assurance-auto-formulaire-modernise.html#devis', label: 'Simuler une assurance', image: 'service-assurance.webp', width: 765, height: 350
  },
  location: {
    href: 'location-recherche-unique.html#searchForm', label: 'Trouver une location', image: 'service-location.webp', width: 508, height: 412
  },
  depannage: {
    href: 'depannage-carte-compacte-1.html#depanneurs', label: 'Voir les dépanneurs', image: 'depannage-remorquage.jpg', width: 508, height: 248
  },
  transport: {
    href: 'transport.html#transport-search', label: 'Préparer un transport', image: 'service-transport.webp', width: 764, height: 350
  },
  lavage: {
    href: 'lavage.html#lavage-search', label: 'Trouver une station de lavage', image: 'lavage-automobile.jpg', width: 504, height: 248
  }
};

const achats = [
  {
    title: 'Occasion importée au Mali',
    copy: 'Rapprochez le numéro de châssis du véhicule de ses documents. Demandez les justificatifs de dédouanement et le coût total en FCFA avant de verser un acompte.',
    service: 'vehicules'
  },
  {
    title: 'Comparer des offres entre Bamako et les régions',
    copy: 'Comparez des véhicules de même année et d’état proche. Ajoutez au prix annoncé le déplacement pour l’essai, le transport éventuel et les travaux signalés par le garage.',
    service: 'vehicules'
  },
  {
    title: 'Vérifier un véhicule avant de payer',
    copy: 'Demandez à voir les documents originaux et vérifiez l’identité du vendeur. Pour un paiement par mobile money, confirmez le nom du bénéficiaire et conservez un reçu.',
    service: 'vehicules'
  },
  {
    title: 'Faire un essai sur ses trajets habituels',
    copy: 'Pour une occasion, faites un démarrage moteur froid puis un essai représentatif de vos trajets. Testez la climatisation, le freinage et la boîte avant de décider.',
    service: 'garages'
  },
  {
    title: 'Choisir un modèle facile à faire entretenir',
    copy: 'Avant l’achat, demandez à un garage de votre ville s’il intervient sur ce modèle. Vérifiez aussi le prix et le délai des filtres, plaquettes et autres pièces d’usure.',
    service: 'pieces'
  },
  {
    title: 'Vendre avec une fiche claire',
    copy: 'Indiquez la ville, le kilométrage, les réparations connues et le prix en FCFA. Photographiez le véhicule à la lumière du jour et organisez la visite dans un lieu fréquenté.',
    service: 'vehicules'
  },
  {
    title: 'Prévoir le budget après l’achat',
    copy: 'En plus du prix du véhicule, chiffrez l’entretien à faire, les pneus et l’assurance. Si le véhicule est dans une autre ville, chiffrez aussi son acheminement.',
    service: 'transport'
  }
];

const entretien = [
  {
    title: 'Entretenir son véhicule en période de poussière',
    copy: 'Après des trajets fréquents sur piste ou en période d’harmattan, faites contrôler le filtre à air. Suivez les préconisations du constructeur pour son remplacement.',
    service: 'garages'
  },
  {
    title: 'Contrôler le refroidissement avant les fortes chaleurs',
    copy: 'Moteur froid, vérifiez le niveau de liquide de refroidissement. Une baisse répétée mérite un contrôle des fuites, du radiateur et du ventilateur au garage.',
    service: 'garages'
  },
  {
    title: 'Commander une pièce avec sa référence',
    copy: 'Relevez la référence constructeur sur l’ancienne pièce ou faites-la confirmer avec le numéro de châssis. Demandez le prix livré en FCFA et les conditions de retour.',
    service: 'pieces'
  },
  {
    title: 'Préparer ses pneus avant l’hivernage',
    copy: 'Vérifiez l’état et la pression des pneus à froid, roue de secours comprise. Si vos trajets passent par des routes dégradées, examinez aussi les flancs après un choc.',
    service: 'garages'
  },
  {
    title: 'Comparer deux devis d’atelier',
    copy: 'Faites préciser le prix des pièces, de la main-d’œuvre et le délai en jours. Vérifiez l’état annoncé des pièces et la prise en charge si le défaut revient.',
    service: 'garages'
  },
  {
    title: 'Acheter une pièce d’occasion dans une autre ville',
    copy: 'Demandez une photo de la référence et des connecteurs ou fixations. Faites préciser le coût d’envoi et la reprise éventuelle si la pièce reçue est incompatible.',
    service: 'pieces'
  },
  {
    title: 'Préparer un départ en région',
    copy: 'Avant le trajet, contrôlez les niveaux, la roue de secours, le cric et les feux. En cas de panne, donnez au dépanneur votre position GPS ou le dernier repère traversé.',
    service: 'depannage'
  },
  {
    title: 'Faire nettoyer le véhicule après des trajets boueux',
    copy: 'Demandez ce que couvre le prix du lavage et signalez les passages de roues encrassés. Retirez vos documents et objets de valeur avant de confier le véhicule.',
    service: 'lavage'
  }
];

const services = [
  {
    title: 'Comparer les assurances sur une même durée',
    copy: 'Relevez l’usage du véhicule et sa puissance fiscale ou sa cylindrée. Pour comparer les tarifs des assureurs partenaires, gardez la même formule et la même durée.',
    service: 'assurance'
  },
  {
    title: 'Louer pour un trajet hors de Bamako',
    copy: 'Communiquez le trajet à l’agence et faites préciser les zones autorisées, le kilométrage inclus, la caution et le coût des kilomètres supplémentaires en FCFA.',
    service: 'location'
  },
  {
    title: 'Se faire dépanner avec un repère précis',
    copy: 'Donnez votre position, le sens de circulation ou le village le plus proche. Confirmez le délai d’arrivée et le tarif du déplacement avec le dépanneur.',
    service: 'depannage'
  },
  {
    title: 'Renouveler son assurance avant l’échéance',
    copy: 'Relevez la date de fin du contrat sur votre attestation. Demandez à l’assureur la date de prise d’effet du renouvellement et le montant total en FCFA.',
    service: 'assurance'
  },
  {
    title: 'Faire transporter un véhicule entre deux villes',
    copy: 'Indiquez les adresses de départ et d’arrivée et si le véhicule roule. Faites préciser par écrit le prix total, le délai et les conditions de prise en charge des dégâts.',
    service: 'transport'
  },
  {
    title: 'Vérifier une location avec chauffeur',
    copy: 'Demandez si le carburant, les heures supplémentaires et les frais du chauffeur figurent dans le devis. Précisez l’heure de retour et les arrêts prévus.',
    service: 'location'
  },
  {
    title: 'Vérifier sa couverture avant un trajet transfrontalier',
    copy: 'Donnez à votre assureur les pays traversés et les dates du voyage. Faites confirmer la couverture et les justificatifs à emporter avant de prendre la route.',
    service: 'assurance'
  },
  {
    title: 'Faire l’état des lieux d’une location',
    copy: 'Au départ, notez le kilométrage et le niveau de carburant avec l’agence. Photographiez les impacts visibles et demandez que les anomalies figurent sur l’état des lieux.',
    service: 'location'
  },
  {
    title: 'Vérifier la livraison d’un véhicule',
    copy: 'Photographiez son état au départ et fixez le point de remise avec le transporteur. À l’arrivée, comparez l’état et les accessoires remis avant de signer le reçu.',
    service: 'transport'
  }
];

const selections = [achats, entretien, services];
// Bamako est à UTC+0. Le même créneau est utilisé quel que soit le fuseau du visiteur.
const origin = Date.UTC(2026, 11, 18);
const period = 48 * 60 * 60 * 1000;
const dateLabel = new Intl.DateTimeFormat('fr-ML', {
  weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Bamako'
});
const cards = Array.from(document.querySelectorAll('#conseils .home-guide'), card => ({
  title: card.querySelector('h3'),
  copy: card.querySelector('p'),
  image: card.querySelector('img'),
  link: card.querySelector('a')
}));
const nextDate = document.getElementById('next-advice-date');
let displayedSlot;
let timer;

function refreshAdvice() {
  const now = Date.now();
  const slot = Math.floor((now - origin) / period);
  const next = new Date(origin + (slot + 1) * period);

  if (slot !== displayedSlot) {
    displayedSlot = slot;
    cards.forEach((card, index) => {
      const pool = selections[index];
      const advice = pool[((slot % pool.length) + pool.length) % pool.length];
      const destination = destinations[advice.service];
      card.title.textContent = advice.title;
      card.copy.textContent = advice.copy;
      card.link.href = destination.href;
      card.link.firstChild.nodeValue = destination.label + ' ';
      card.image.width = destination.width;
      card.image.height = destination.height;
      card.image.src = destination.image;
    });
    nextDate.dateTime = next.toISOString();
    nextDate.textContent = dateLabel.format(next) + ' à minuit';
    nextDate.parentElement.hidden = false;
  }

  clearTimeout(timer);
  timer = setTimeout(refreshAdvice, Math.max(1, next.getTime() - Date.now()));
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refreshAdvice();
});
window.addEventListener('pageshow', refreshAdvice);
refreshAdvice();
