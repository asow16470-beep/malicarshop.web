const serviceRoutes = {
  concessionnaire: ['index.html', 'specialistes-vehicules'],
  garage: ['garages.html', 'professionnels'],
  pieces: ['pieces-detachees.html', 'specialistes'],
  assurance: ['assurance-auto-formulaire-modernise.html', 'specialistes'],
  location: ['location-recherche-unique.html', 'specialistes'],
  depannage: ['depannage-carte-compacte-1.html', 'depanneurs'],
  transport: ['transport.html', 'specialistes'],
  lavage: ['lavage.html', 'specialistes']
};

export function serviceUrl(specialty, { query, business } = {}) {
  const [file, anchor] = Object.hasOwn(serviceRoutes, specialty)
    ? serviceRoutes[specialty]
    : ['index.html', 'services'];
  const url = new URL(file, location.href);
  url.hash = anchor;
  if (anchor !== 'services') {
    if (query) url.searchParams.set('q', query.slice(0, 100));
    if (business) url.searchParams.set('etablissement', business);
  }
  return url;
}
