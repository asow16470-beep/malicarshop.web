'use strict';

(() => {
  const form = document.getElementById('vehicleSearch');
  const sellForm = document.getElementById('sellForm');
  const typeButtons = [...document.querySelectorAll('[data-type]')];
  const filters = document.getElementById('filters');
  const grid = document.getElementById('carsGrid');
  const count = document.getElementById('vehicleCount');
  const feedback = document.getElementById('vehicleFeedback');
  const card = document.getElementById('vehicleCard');
  const sellDialog = document.getElementById('sellModal');
  const profileDialog = document.getElementById('profileModal');
  const detailDialog = document.getElementById('detailModal');
  const removeButton = document.getElementById('deleteVehicle');
  const categories = {
    Voitures: ['SUV', '4x4', 'Luxe', 'Berline'],
    Utilitaires: ['Fourgon', 'Camion', 'Pick-up'],
    Motos: ['Sportive', 'Tout-terrain', 'Scooter', 'Électrique']
  };
  const examples = [
    {id:'exemple-c3', brand:'Citroën', model:'C3', year:2018, price:4500000, type:'Voitures', category:'Berline', city:'Bamako'},
    {id:'exemple-corolla', brand:'Toyota', model:'Corolla', year:2022, price:7800000, type:'Voitures', category:'Berline', city:'Sikasso'},
    {id:'exemple-rav4', brand:'Toyota', model:'RAV4', year:2020, price:11500000, type:'Voitures', category:'SUV', city:'Ségou'},
    {id:'exemple-transit', brand:'Ford', model:'Transit', year:2019, price:9200000, type:'Utilitaires', category:'Fourgon', city:'Kati'},
    {id:'exemple-nmax', brand:'Yamaha', model:'NMAX', year:2023, price:1350000, type:'Motos', category:'Scooter', city:'Bamako'}
  ];
  const formatPrice = new Intl.NumberFormat('fr-FR');
  let selectedType = 'Voitures';
  let selectedCategory = '';
  let search = new FormData(form);
  let openVehicle = null;

  const navigation = [...document.querySelectorAll('.navlinks a')];
  function highlightNavigation() {
    const destination = location.hash.startsWith('#carte-') ? '#carte-acteurs' : location.hash || '#accueil';
    for (const link of navigation) {
      if (link.hash === destination) {
        link.setAttribute('aria-current', 'location');
      } else {
        link.removeAttribute('aria-current');
      }
    }
  }
  window.addEventListener('hashchange', highlightNavigation);
  highlightNavigation();

  const title = vehicle => vehicle.brand + ' ' + vehicle.model;
  const locationAndYear = vehicle => [vehicle.year, vehicle.city, vehicle.category].join(' · ');
  const price = vehicle => formatPrice.format(vehicle.price) + ' FCFA';
  const favoriteKey = vehicle => 'favori:' + vehicle.id;
  const isFavorite = vehicle => localData.read(favoriteKey(vehicle)) === true;
  const allVehicles = () => [
    ...localData.entries('vehicule')
      .filter(vehicle => vehicle?.local && typeof vehicle.brand === 'string' && typeof vehicle.model === 'string')
      .sort((a, b) => b.created - a.created),
    ...examples
  ];

  function announce(message) {
    feedback.textContent = message;
    feedback.hidden = !message;
  }

  function selectType(type) {
    selectedType = type;
    selectedCategory = '';
    typeButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.type === type)));
    filters.replaceChildren(...['', ...categories[type]].map(category => {
      const button = document.createElement('button');
      button.className = 'chip';
      button.type = 'button';
      button.textContent = category || 'Toutes les catégories';
      button.dataset.category = category;
      button.setAttribute('aria-pressed', String(!category));
      return button;
    }));
  }

  function updateFavoriteButton(button, vehicle) {
    const saved = isFavorite(vehicle);
    button.textContent = saved ? '♥' : '♡';
    button.setAttribute('aria-pressed', String(saved));
    button.setAttribute('aria-label', 'Favori : ' + title(vehicle));
  }

  function showDetails(vehicle) {
    openVehicle = vehicle;
    document.getElementById('detailTitle').textContent = title(vehicle);
    document.getElementById('detailMeta').textContent = locationAndYear(vehicle);
    document.getElementById('detailPrice').textContent = price(vehicle);
    document.getElementById('detailDescription').textContent = vehicle.local
      ? 'Annonce d’essai enregistrée dans ce navigateur.'
      : 'Exemple fictif de démonstration.';
    removeButton.hidden = !vehicle.local;
    document.getElementById('detailError').hidden = true;
    detailDialog.showModal();
  }

  function renderCard(vehicle) {
    const node = card.content.cloneNode(true);
    node.querySelector('.badge').textContent = vehicle.local ? 'Mon annonce d’essai' : 'Exemple fictif';
    node.querySelector('.car-name').textContent = title(vehicle);
    node.querySelector('.meta').textContent = locationAndYear(vehicle);
    node.querySelector('.price').textContent = price(vehicle);
    const favorite = node.querySelector('.heart');
    updateFavoriteButton(favorite, vehicle);
    favorite.addEventListener('click', () => {
      if (localData.save(favoriteKey(vehicle), isFavorite(vehicle) ? null : true)) {
        updateFavoriteButton(favorite, vehicle);
        announce('');
      } else {
        announce('Les favoris ne peuvent pas être enregistrés dans ce navigateur.');
      }
    });
    node.querySelector('.details').addEventListener('click', () => showDetails(vehicle));
    return node;
  }

  function renderVehicles() {
    const brand = normalizeSearch(search.get('marque'));
    const model = normalizeSearch(search.get('modele'));
    const year = search.get('annee');
    const maxPrice = search.get('prix');
    const city = search.get('ville');
    const matches = allVehicles().filter(vehicle =>
      vehicle.type === selectedType &&
      (!selectedCategory || vehicle.category === selectedCategory) &&
      normalizeSearch(vehicle.brand).includes(brand) &&
      normalizeSearch(vehicle.model).includes(model) &&
      (!year || vehicle.year === Number(year)) &&
      (!maxPrice || vehicle.price <= Number(maxPrice)) &&
      (!city || vehicle.city === city)
    );
    grid.replaceChildren(...matches.map(renderCard));
    count.textContent = matches.length
      ? matches.length + (matches.length === 1 ? ' annonce affichée.' : ' annonces affichées.')
      : 'Aucune annonce correspondant à ces filtres.';
  }

  function renderFavorites() {
    const container = document.getElementById('savedVehicles');
    const favorites = allVehicles().filter(isFavorite);
    if (!favorites.length) {
      container.textContent = 'Vous n’avez pas encore de favori.';
      return;
    }
    const list = document.createElement('ul');
    for (const vehicle of favorites) {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.className = 'btn light';
      button.type = 'button';
      button.textContent = title(vehicle);
      button.addEventListener('click', () => showDetails(vehicle));
      item.append(button);
      list.append(item);
    }
    container.replaceChildren(list);
  }

  typeButtons.forEach(button => button.addEventListener('click', () => {
    selectType(button.dataset.type);
    announce('');
    renderVehicles();
  }));

  filters.addEventListener('click', event => {
    const button = event.target.closest('[data-category]');
    if (!button) return;
    selectedCategory = button.dataset.category;
    for (const item of filters.children) {
      item.setAttribute('aria-pressed', String(item === button));
    }
    announce('');
    renderVehicles();
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    search = new FormData(form);
    announce('');
    renderVehicles();
    document.getElementById('vehicleHeading').focus();
  });

  document.getElementById('resetSearch').addEventListener('click', () => {
    form.reset();
    search = new FormData(form);
    selectType(selectedType);
    announce('');
    renderVehicles();
  });

  const typeField = sellForm.elements.type;
  const categoryField = sellForm.elements.categorie;
  const sellError = document.getElementById('sellError');

  function updateCategories() {
    categoryField.replaceChildren(...categories[typeField.value].map(category => new Option(category)));
  }

  typeField.addEventListener('change', updateCategories);
  document.getElementById('sellMid').addEventListener('click', () => {
    sellError.hidden = true;
    sellDialog.showModal();
  });

  for (const field of [sellForm.elements.marque, sellForm.elements.modele]) {
    field.addEventListener('input', () => field.setCustomValidity(''));
  }

  sellForm.addEventListener('submit', event => {
    event.preventDefault();
    const details = new FormData(sellForm);
    for (const name of ['marque', 'modele']) {
      if (!details.get(name).trim()) {
        sellForm.elements[name].setCustomValidity('Renseignez ce champ.');
        sellForm.elements[name].reportValidity();
        return;
      }
    }

    const vehicle = {
      id: crypto.randomUUID(),
      created: Date.now(),
      local: true,
      brand: details.get('marque').trim(),
      model: details.get('modele').trim(),
      year: Number(details.get('annee')),
      price: Number(details.get('prix')),
      type: details.get('type'),
      category: details.get('categorie'),
      city: details.get('ville')
    };
    if (!localData.save('vehicule:' + vehicle.id, vehicle)) {
      sellError.textContent = 'Votre annonce ne peut pas être enregistrée dans ce navigateur.';
      sellError.hidden = false;
      return;
    }
    form.reset();
    search = new FormData(form);
    selectType(vehicle.type);
    renderVehicles();
    announce('Annonce d’essai enregistrée dans ce navigateur.');
    sellForm.reset();
    updateCategories();
    sellDialog.close();
  });

  document.getElementById('profileOpen').addEventListener('click', () => {
    renderFavorites();
    profileDialog.showModal();
  });

  removeButton.addEventListener('click', () => {
    if (!openVehicle?.local) return;
    if (!localData.save('vehicule:' + openVehicle.id, null)) {
      const error = document.getElementById('detailError');
      error.textContent = 'Votre annonce ne peut pas être supprimée dans ce navigateur.';
      error.hidden = false;
      return;
    }
    localData.save(favoriteKey(openVehicle), null);
    detailDialog.close();
    renderVehicles();
    if (profileDialog.open) {
      renderFavorites();
      profileDialog.querySelector('[data-close]').focus();
    } else {
      announce('Annonce d’essai supprimée.');
      document.getElementById('vehicleHeading').focus();
    }
  });

  for (const dialog of [sellDialog, profileDialog, detailDialog]) {
    dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const bounds = dialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right ||
          event.clientY < bounds.top || event.clientY > bounds.bottom) {
        dialog.close();
      }
    });
  }

  window.addEventListener('storage', event => {
    if (event.key && !event.key.startsWith(localData.prefix)) return;
    renderVehicles();
    if (profileDialog.open) renderFavorites();
    if (detailDialog.open && openVehicle.local && !localData.read('vehicule:' + openVehicle.id)) {
      detailDialog.close();
    }
  });

  selectType(selectedType);
  updateCategories();
  renderVehicles();
})();
