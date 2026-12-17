import { serviceUrl } from './liens-services.js';
import { getPublicProfiles, hasPublicPosition } from './profils-publics.js';

const activitySymbols = new Map([
  ['concessionnaire', '🚘'],
  ['garage', '🔧'],
  ['pieces', '⚙️'],
  ['assurance', '🛡️'],
  ['location', '🔑'],
  ['transport', '🚚'],
  ['lavage', '💧'],
  ['depannage', '🛠️']
]);

function activitySymbol(symbol) {
  const icon = document.createElement('span');
  icon.className = 'mcs-map-activity-icon';
  icon.setAttribute('aria-hidden', 'true');
  icon.textContent = symbol;
  return icon;
}

(() => {
  const { specialties } = window.malicarshopProfessionnels;
  const input = document.getElementById('mapSearchInput');
  const search = document.getElementById('mapSearchButton');
  const locate = document.getElementById('mapLocateButton');
  const actorsStatus = document.getElementById('mapActorsStatus');
  const status = document.getElementById('mapStatus');
  const positionLegend = document.getElementById('mapLocationLegend');
  const mapElement = document.getElementById('malicarMap');
  const filters = [...document.querySelectorAll('[data-map-filter]')];
  let actorMarkers = [];
  let everyoneLoaded = false;
  let category = 'all';
  let request = 0;
  let openedActor = false;
  let positionMarker;
  let zooming = false;

  function showMapStatus(message) {
    status.textContent = message;
    status.hidden = !message;
  }

  if (!window.L) {
    mapElement.closest('.map-canvas-wrap').hidden = true;
    actorsStatus.hidden = true;
    document.getElementById('mapFallback').hidden = false;
    showMapStatus('La carte interactive est indisponible.');
    return;
  }

  const map = L.map(mapElement, {scrollWheelZoom: false}).setView([17, -3.5], 5);
  map.on('zoomstart', () => { zooming = true; });
  map.on('zoomend', () => { zooming = false; });

  // Leaflet ignores setView while a zoom transition is in progress.
  async function centerOn(point, level) {
    while (zooming) {
      await new Promise(resolve => map.once('zoomend', () => requestAnimationFrame(resolve)));
    }
    map.setView(point, level, {animate: false});
  }

  const positionIcon = L.divIcon({className: 'mcs-map-position', iconSize: [22, 22], iconAnchor: [11, 11], popupAnchor: [0, -16]});
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(map);
  const markers = L.layerGroup().addTo(map);
  const sharedPosition = new URL(location.href).searchParams;
  const latitude = sharedPosition.get('lat');
  const longitude = sharedPosition.get('lng');
  const requestedName = sharedPosition.get('acteur');
  const requestedCity = sharedPosition.get('ville');
  if (!requestedName && latitude && longitude && Math.abs(Number(latitude)) <= 90 && Math.abs(Number(longitude)) <= 180) {
    const point = [Number(latitude), Number(longitude)];
    L.marker(point, {title: 'Position partagée', alt: 'Position partagée'}).addTo(map).bindPopup('Position partagée').openPopup();
    centerOn(point, 16);
  }

  function applyFilter() {
    if (!everyoneLoaded) return;
    const visible = actorMarkers.filter(actor => category === 'all' || actor.type === category);
    markers.clearLayers();
    visible.forEach(actor => markers.addLayer(actor.marker));
    actorsStatus.textContent = visible.length
      ? visible.length + (visible.length === 1 ? ' établissement vérifié affiché.' : ' établissements vérifiés affichés.')
      : actorMarkers.length
        ? 'Aucun établissement validé dans cette catégorie.'
        : 'Aucun établissement validé pour le moment.';
  }

  function createActorMarker(actor) {
    const popup = document.createElement('div');
    popup.className = 'professional-popup';
    const title = document.createElement('strong');
    title.textContent = actor.business_name;
    const details = document.createElement('p');
    const activity = specialties[actor.specialty] || 'Établissement';
    details.textContent = activity + ' · ' + actor.city;
    const offers = document.createElement('a');
    offers.href = serviceUrl(actor.specialty, { business: actor.business_name });
    offers.textContent = 'Voir la fiche dans le service';
    popup.append(title, details);
    for (const [label, content] of [
      ['Adresse', actor.address_hint], ['Horaires', actor.opening_hours], ['Services', actor.public_description]
    ]) {
      if (!content) continue;
      const line = document.createElement('p');
      const heading = document.createElement('strong');
      heading.textContent = label + ' · ';
      line.append(heading, content);
      popup.append(line);
    }

    const actions = document.createElement('div');
    actions.className = 'professional-popup__actions';
    if (typeof actor.business_phone === 'string' && /^\+[1-9]\d{7,14}$/.test(actor.business_phone)) {
      const call = document.createElement('a');
      call.href = 'tel:' + actor.business_phone;
      call.textContent = 'Appeler ' + actor.business_phone;
      actions.append(call);
    }
    actions.append(offers);
    popup.append(actions);
    const icon = L.divIcon({
      className: 'mcs-map-pin',
      html: activitySymbol(activitySymbols.get(actor.specialty) || '•'),
      iconSize: [36, 42],
      iconAnchor: [18, 42],
      popupAnchor: [0, -42]
    });
    const marker = L.marker([actor.latitude, actor.longitude], {icon, title: actor.business_name})
      .bindPopup(popup, {maxWidth: 260, maxHeight: 300});
    marker.on('add', () => marker.getElement()?.setAttribute('aria-label', actor.business_name + ' · ' + activity));
    return {profile: actor, type: actor.specialty, marker};
  }

  async function loadProfiles() {
    const sequence = ++request;
    everyoneLoaded = false;
    try {
      const data = await getPublicProfiles();
      if (sequence !== request) return;
      actorMarkers = data.filter(hasPublicPosition).map(createActorMarker);
      everyoneLoaded = true;
      applyFilter();
      if (requestedName && !openedActor) {
        const requested = actorMarkers.find(({ profile }) =>
          profile.business_name === requestedName && String(profile.city || '') === requestedCity
          && profile.specialty === sharedPosition.get('specialite')
          && profile.latitude === Number(latitude) && profile.longitude === Number(longitude)
        );
        if (requested) {
          openedActor = true;
          await centerOn(requested.marker.getLatLng(), 16);
          requested.marker.openPopup();
        }
      }
    } catch {
      if (sequence === request) {
        markers.clearLayers();
        actorsStatus.textContent = 'L’annuaire des professionnels est momentanément indisponible.';
      }
    }
  }

  filters.forEach(button => {
    const symbol = activitySymbols.get(button.dataset.mapFilter);
    if (symbol) button.prepend(activitySymbol(symbol));
    button.addEventListener('click', () => {
      category = button.dataset.mapFilter;
      for (const item of filters) {
        const selected = item === button;
        item.classList.toggle('active', selected);
        item.setAttribute('aria-pressed', String(selected));
      }
      applyFilter();
    });
  });

  const initialFilter = sharedPosition.get('specialite');
  filters.find(button => button.dataset.mapFilter === initialFilter)?.click();

  input.disabled = false;
  search.disabled = false;
  locate.disabled = !navigator.geolocation;

  async function searchPlace() {
    if (search.disabled) return;
    const query = input.value.trim();
    if (!query) {
      showMapStatus('Saisissez une ville ou une adresse à rechercher.');
      return;
    }
    search.disabled = true;
    locate.disabled = true;
    showMapStatus('Recherche de « ' + query + ' »…');
    try {
      const url = new URL('https://nominatim.openstreetmap.org/search');
      url.search = new URLSearchParams({format: 'json', limit: '1', countrycodes: 'ml', q: query, 'accept-language': 'fr'});
      const response = await fetch(url, {signal: AbortSignal.timeout(10000)});
      if (!response.ok) throw new Error('Recherche indisponible');
      const [place] = await response.json();
      if (!place) {
        showMapStatus('Aucun lieu trouvé au Mali pour cette recherche.');
        return;
      }
      await centerOn([Number(place.lat), Number(place.lon)], 13);
      showMapStatus('Carte centrée sur ' + place.display_name + '.');
    } catch {
      showMapStatus('La recherche de lieu est indisponible. Tu peux déplacer la carte manuellement.');
    } finally {
      search.disabled = false;
      locate.disabled = !navigator.geolocation;
    }
  }

  search.addEventListener('click', searchPlace);
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter') searchPlace();
  });
  locate.addEventListener('click', () => {
    if (!navigator.geolocation) return;
    locate.disabled = true;
    search.disabled = true;
    showMapStatus('Localisation en cours…');
    const finish = message => {
      showMapStatus(message);
      locate.disabled = false;
      search.disabled = false;
    };
    navigator.geolocation.getCurrentPosition(async position => {
      const point = [position.coords.latitude, position.coords.longitude];
      await centerOn(point, 14);
      map.closePopup();
      if (positionMarker) {
        positionMarker.setLatLng(point);
      } else {
        positionMarker = L.marker(point, {
          icon: positionIcon, title: 'Votre position', zIndexOffset: 500
        }).addTo(map).bindPopup('Votre position');
        positionMarker.getElement()?.setAttribute('aria-label', 'Votre position');
      }
      positionLegend.hidden = false;
      finish('Votre position est indiquée par le point bleu.');
    }, () => finish('Position inaccessible. Vérifiez l’autorisation de géolocalisation.'), {timeout: 10000});
  });

  loadProfiles();
  window.addEventListener('professional-application-saved', loadProfiles);
})();
