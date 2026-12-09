const serviceRoutes = {
  concessionnaire: ['index.html', 'vehicules-professionnels'],
  garage: ['garages.html', 'professionnels-inscrits'],
  pieces: ['pieces-detachees.html', 'annonces'],
  assurance: ['assurance-auto-formulaire-modernise.html', 'professionnels-inscrits'],
  location: ['location-recherche-unique.html', 'professionnels-inscrits'],
  depannage: ['depannage-carte-compacte-1.html', 'depanneurs'],
  transport: ['index.html', 'prestations-carte'],
  lavage: ['index.html', 'prestations-carte']
};

export function serviceUrl(specialty, { query, business } = {}) {
  const [file, anchor] = Object.hasOwn(serviceRoutes, specialty)
    ? serviceRoutes[specialty]
    : ['index.html', 'services'];
  const url = new URL(file, location.href);
  url.hash = anchor;
  if (anchor === 'prestations-carte') url.searchParams.set('specialite', specialty);
  if (anchor !== 'services' && specialty !== 'pieces') {
    if (query) url.searchParams.set('q', query.slice(0, 100));
    if (business) url.searchParams.set('etablissement', business);
  }
  return url;
}
