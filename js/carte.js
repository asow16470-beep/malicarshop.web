'use strict';

(() => {
  const mapElement = document.getElementById('malicarMap');
  const status = document.getElementById('mapStatus');
  const actorStatus = document.getElementById('mapActorStatus');
  const form = document.getElementById('mapSearch');
  const input = document.getElementById('mapSearchInput');
  const search = document.getElementById('mapSearchButton');
  const locate = document.getElementById('mapLocateButton');
  const filters = [...document.querySelectorAll('[data-map-filter]')];

  function selectFilter(button) {
    for (const filter of filters) {
      filter.setAttribute('aria-pressed', String(filter === button));
    }
    actorStatus.textContent = button.dataset.mapFilter === 'all'
      ? 'Aucun professionnel vérifié référencé pour le moment.'
      : 'Aucun professionnel vérifié dans la catégorie « ' + button.textContent.trim() + ' » pour le moment.';
  }

  function filterFromHash() {
    const button = filters.find(item => item.id && location.hash === '#' + item.id);
    if (button) selectFilter(button);
  }

  filters.forEach(button => button.addEventListener('click', () => selectFilter(button)));
  document.querySelectorAll('.service[href^="#carte-"]').forEach(link => {
    link.addEventListener('click', () => selectFilter(document.getElementById(link.hash.slice(1))));
  });
  window.addEventListener('hashchange', filterFromHash);
  filterFromHash();

  if (!window.L) {
    status.textContent = 'La carte interactive est indisponible. Vous pouvez ouvrir la carte sur OpenStreetMap.';
    return;
  }

  mapElement.parentElement.hidden = false;
  const map = L.map(mapElement, {scrollWheelZoom: false}).setView([17, -3.5], 5);
  const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  });
  let tilesLoaded = false;
  let positionMarker = null;
  tiles.on('loading', () => { tilesLoaded = false; });
  tiles.on('tileload', () => { tilesLoaded = true; });
  tiles.on('load', () => {
    document.getElementById('mapTileError').hidden = tilesLoaded;
  });
  tiles.addTo(map);

  input.disabled = false;
  search.disabled = false;
  locate.disabled = !navigator.geolocation;
  const geocoded = new Map();

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (search.disabled) return;
    const query = input.value.trim();
    if (!query) {
      status.textContent = 'Saisissez une ville ou une adresse à rechercher.';
      return;
    }

    search.disabled = true;
    locate.disabled = true;
    status.textContent = 'Recherche de « ' + query + ' »…';
    try {
      const key = normalizeSearch(query);
      if (!geocoded.has(key)) {
        const url = new URL('https://nominatim.openstreetmap.org/search');
        url.search = new URLSearchParams({format:'json', limit:'1', countrycodes:'ml', q:query, 'accept-language':'fr'});
        const response = await fetch(url, {signal: AbortSignal.timeout(10000)});
        if (!response.ok) throw new Error('Recherche indisponible');
        const results = await response.json();
        geocoded.set(key, results[0] ?? null);
      }
      const place = geocoded.get(key);
      if (place) {
        map.setView([Number(place.lat), Number(place.lon)], 13);
        status.textContent = 'Carte centrée sur ' + place.display_name + '.';
      } else {
        status.textContent = 'Aucun lieu trouvé au Mali pour cette recherche.';
      }
    } catch {
      status.textContent = 'La recherche est indisponible. Vous pouvez déplacer la carte manuellement.';
    } finally {
      search.disabled = false;
      locate.disabled = !navigator.geolocation;
    }
  });

  locate.addEventListener('click', () => {
    const finish = message => {
      status.textContent = message;
      locate.disabled = false;
      search.disabled = false;
    };
    locate.disabled = true;
    search.disabled = true;
    status.textContent = 'Localisation en cours…';
    navigator.geolocation.getCurrentPosition(position => {
      const coordinates = [position.coords.latitude, position.coords.longitude];
      map.setView(coordinates, 14);
      if (positionMarker) {
        positionMarker.setLatLng(coordinates);
      } else {
        positionMarker = L.circleMarker(coordinates, {
          radius: 8, color: '#fff', weight: 2, fillColor: '#9a6411', fillOpacity: 1
        }).addTo(map).bindPopup('Votre position');
      }
      positionMarker.openPopup();
      finish('Carte centrée sur votre position.');
    }, () => finish('Position inaccessible. Vérifiez l’autorisation de localisation dans votre navigateur.'), {timeout: 10000});
  });
})();
