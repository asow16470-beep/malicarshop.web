const batches = new Map();
const pageSize = 500;

async function readProfiles(specialty) {
  const { supabaseUrl, supabasePublishableKey } = window.malicarshopProfessionalConfig;
  const endpoint = new URL('/rest/v1/rpc/get_professional_map_profiles', supabaseUrl);
  endpoint.searchParams.set('limit', String(pageSize));
  if (specialty) endpoint.searchParams.set('specialty', 'eq.' + specialty);

  const profiles = [];
  for (;;) {
    endpoint.searchParams.set('offset', String(profiles.length));
    const response = await fetch(endpoint, {
      headers: { apikey: supabasePublishableKey, Prefer: 'count=exact' }
    });
    if (!response.ok) throw new Error('Profils indisponibles');
    const rows = await response.json();
    if (!Array.isArray(rows)) throw new Error('Format des profils invalide');
    profiles.push(...rows);
    const total = Number(response.headers.get('Content-Range')?.split('/').at(-1));
    if (!rows.length || (Number.isFinite(total) ? profiles.length >= total : rows.length < pageSize)) {
      return profiles;
    }
  }
}

export function getPublicProfiles(specialty = '') {
  if (!batches.has(specialty)) {
    batches.set(specialty, readProfiles(specialty).catch(error => {
      batches.delete(specialty);
      throw error;
    }));
  }
  return batches.get(specialty);
}

export function hasPublicPosition(profile) {
  return Number.isFinite(profile.latitude) && Math.abs(profile.latitude) <= 90
    && Number.isFinite(profile.longitude) && Math.abs(profile.longitude) <= 180;
}
