'use strict';

(() => {
  const {configured, specialties, client: connect} = window.malicarshopProfessionnels;
  const dialog = document.getElementById('profileModal');
  const auth = document.getElementById('professionalAuth');
  const form = document.getElementById('professionalForm');
  const save = document.getElementById('professionalSave');
  const logout = document.getElementById('professionalLogout');
  const locate = document.getElementById('professionalLocate');
  const placeAtCenter = document.getElementById('professionalMapCenter');
  const mapElement = document.getElementById('professionalPinMap');
  const locationStatus = document.getElementById('professionalLocation');
  const status = document.getElementById('professionalStatus');
  let api;
  let opener;
  let account;
  let accountKnown = false;
  let accountChange = 0;
  let map;
  let marker;
  let point;
  let draftReady = false;

  for (const [value, name] of Object.entries(specialties)) {
    form.elements.specialty.add(new Option(name, value));
  }

  function showStatus(message) {
    status.textContent = message;
    status.hidden = !message;
  }

  function setPoint(latitude, longitude, zoom) {
    const wrappedLongitude = ((longitude + 180) % 360 + 360) % 360 - 180;
    point = [Number(latitude.toFixed(6)), Number(wrappedLongitude.toFixed(6))];
    locationStatus.textContent = 'Position sélectionnée : ' + point.join(', ') + '.';
    if (map) {
      if (!marker) {
        marker = L.marker(point, {draggable: true, title: 'Position de l’établissement'}).addTo(map);
        marker.on('dragend', () => {
          const {lat, lng} = marker.getLatLng();
          setPoint(lat, lng);
        });
      } else {
        marker.setLatLng(point);
      }
      if (zoom) map.setView(point, zoom);
    }
  }

  function showEditorMap() {
    if (!dialog.open || form.hidden) return;
    if (!window.L) {
      if (!point) locationStatus.textContent = 'La carte de placement est indisponible. Tu peux utiliser ta géolocalisation.';
      return;
    }

    mapElement.hidden = false;
    placeAtCenter.disabled = false;
    if (!map) {
      map = L.map(mapElement, {scrollWheelZoom: false}).setView([17, -3.5], 5);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      }).addTo(map);
      map.on('click', event => setPoint(event.latlng.lat, event.latlng.lng));
      if (point) setPoint(point[0], point[1], 15);
    }
    requestAnimationFrame(() => map.invalidateSize());
  }

  function statusText(state) {
    if (state === 'approved') return 'Ton profil est validé et visible sur la carte.';
    if (state === 'rejected') return 'Ton profil n’a pas été validé. Tu peux corriger les informations et le renvoyer.';
    return 'Ton profil est en attente de validation. Il apparaîtra ensuite sur la carte.';
  }

  async function showAccount(user) {
    const nextAccount = user?.id ?? null;
    if (accountKnown && account === nextAccount) return;
    accountKnown = true;
    account = nextAccount;
    const change = ++accountChange;
    draftReady = false;
    point = null;
    if (marker) {
      marker.remove();
      marker = null;
    }
    if (map) map.setView([17, -3.5], 5);
    locationStatus.textContent = 'Aucune position sélectionnée.';
    locate.disabled = !navigator.geolocation;
    form.reset();
    showStatus('');
    auth.hidden = Boolean(account);
    form.hidden = true;
    logout.hidden = !account;
    save.disabled = true;
    if (!account) return;

    showStatus('Chargement de ton profil…');
    try {
      const {data, error} = await api.rpc('get_my_professional_application');
      if (change !== accountChange) return;
      if (error) throw error;
      const [application] = data;
      form.hidden = false;
      showEditorMap();
      if (application) {
        form.elements.business_name.value = application.business_name;
        form.elements.specialty.value = application.specialty;
        form.elements.city.value = application.city;
        setPoint(application.latitude, application.longitude, 15);
      }
      draftReady = true;
      save.disabled = false;
      showStatus(application ? statusText(application.status) : '');
    } catch {
      if (change !== accountChange) return;
      form.hidden = false;
      showStatus('Impossible de charger ton profil. Recharge la page pour réessayer.');
    }
  }

  document.querySelectorAll('[data-professional-open]').forEach(button => {
    button.addEventListener('click', () => {
      opener = button;
      dialog.showModal();
      showEditorMap();
    });
  });
  document.getElementById('closeProfile').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => opener?.focus());

  locate.disabled = !navigator.geolocation;
  locate.addEventListener('click', () => {
    const change = accountChange;
    locate.disabled = true;
    locationStatus.textContent = 'Localisation de ton établissement en cours…';
    navigator.geolocation.getCurrentPosition(position => {
      if (change !== accountChange) return;
      setPoint(position.coords.latitude, position.coords.longitude, 16);
      locate.disabled = false;
    }, () => {
      if (change !== accountChange) return;
      locationStatus.textContent = 'Localisation indisponible. Place le repère manuellement ou vérifie l’autorisation du navigateur.';
      locate.disabled = false;
    }, {enableHighAccuracy: true, timeout: 10000, maximumAge: 0});
  });
  placeAtCenter.addEventListener('click', () => {
    const {lat, lng} = map.getCenter();
    setPoint(lat, lng);
  });

  auth.addEventListener('submit', async event => {
    event.preventDefault();
    if (!api) return;
    const button = auth.querySelector('button');
    button.disabled = true;
    showStatus('Envoi du lien de connexion…');
    try {
      const {error} = await api.auth.signInWithOtp({
        email: auth.elements.email.value.trim(),
        options: {emailRedirectTo: new URL('index.html', location.href).href}
      });
      if (error) throw error;
      showStatus('Consulte ta messagerie pour ouvrir le lien de connexion.');
    } catch {
      showStatus('Le lien n’a pas pu être envoyé. Réessaie dans quelques instants.');
    } finally {
      button.disabled = false;
    }
  });

  for (const field of [form.elements.business_name, form.elements.city]) {
    field.addEventListener('input', () => field.setCustomValidity(''));
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!api || !account || !draftReady) return;
    const data = new FormData(form);
    const name = data.get('business_name').trim();
    const city = data.get('city').trim();
    for (const [value, field] of [[name, form.elements.business_name], [city, form.elements.city]]) {
      if (value.length < 2) {
        field.setCustomValidity('Saisis au moins deux caractères.');
        field.reportValidity();
        return;
      }
    }
    if (!point) {
      locationStatus.textContent = 'Sélectionne la position de ton établissement avant l’envoi.';
      (locate.disabled ? placeAtCenter : locate).focus();
      return;
    }

    const change = accountChange;
    save.disabled = true;
    logout.disabled = true;
    showStatus('Enregistrement de ton profil…');
    try {
      const {data: savedStatus, error} = await api.rpc('save_professional_application', {
        p_business_name: name,
        p_specialty: data.get('specialty'),
        p_city: city,
        p_latitude: point[0],
        p_longitude: point[1],
        p_consent: data.has('consent')
      });
      if (error) throw error;
      if (change !== accountChange) return;
      showStatus(statusText(savedStatus));
      window.dispatchEvent(new Event('professional-application-saved'));
    } catch {
      if (change === accountChange) showStatus('Profil non enregistré. Tu peux réessayer.');
    } finally {
      if (change === accountChange) {
        save.disabled = false;
        logout.disabled = false;
      }
    }
  });

  logout.addEventListener('click', async () => {
    const {error} = await api.auth.signOut({scope: 'local'});
    if (error) showStatus('Déconnexion impossible. Réessaie.');
  });

  if (!configured) {
    form.hidden = false;
    document.getElementById('professionalPreviewNote').hidden = false;
    save.textContent = 'Envoi indisponible';
  } else {
    showStatus('Connexion au service professionnel…');
    connect().then(connection => {
      api = connection;
      api.auth.onAuthStateChange((_event, session) => {
        setTimeout(() => showAccount(session?.user), 0);
      });
    }).catch(() => showStatus('Le service professionnel est momentanément indisponible.'));
  }
})();
