const byId = id => document.getElementById(id);

for (const form of document.querySelectorAll('form[data-directory]')) {
  const directory = byId(form.dataset.directory);
  const listings = byId('annonces');
  const preview = byId('service-route-preview');
  const fields = form.elements;

  function filter(criteria) {
    for (const section of [directory, listings].filter(Boolean)) {
      section.dispatchEvent(new CustomEvent('service:recherche', { detail: criteria }));
    }
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    const city = fields.city.value.trim();
    const service = fields.service?.value || '';
    filter({ city, service });
    if (preview) {
      preview.hidden = false;
      byId('service-route-text').value = ['Bonjour, je cherche à faire transporter un véhicule.',
        'Départ · ' + city, 'Destination · ' + fields.destination.value.trim(),
        'Véhicule · ' + fields.vehicle.value,
        fields.plan.value && 'Date souhaitée · ' + new Date(fields.plan.value + 'T12:00:00').toLocaleDateString('fr-FR'),
        'Pouvez-vous me confirmer vos disponibilités, votre délai et votre tarif ?'].filter(Boolean).join('\n');
      byId('service-route-status').textContent = '';
      preview.focus();
    } else {
      directory.focus();
    }
  });

  form.addEventListener('reset', () => {
    filter(null);
    if (preview) preview.hidden = true;
  });
}

byId('service-route-copy')?.addEventListener('click', async () => {
  const message = byId('service-route-text');
  const status = byId('service-route-status');
  try {
    await navigator.clipboard.writeText(message.value);
    status.textContent = 'Demande copiée.';
  } catch {
    message.focus();
    message.select();
    status.textContent = 'Message sélectionné. Utilisez la commande Copier de votre appareil.';
  }
});
