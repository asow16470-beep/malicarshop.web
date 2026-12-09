'use strict';

(() => {
  const {supabaseUrl, supabasePublishableKey} = window.malicarshopProfessionalConfig;
  const configured = Boolean(supabaseUrl && supabasePublishableKey);
  const specialties = {
    concessionnaire: 'Vente de véhicules',
    garage: 'Garage et mécanique',
    pieces: 'Pièces détachées',
    assurance: 'Assurance automobile',
    location: 'Location de véhicules',
    transport: 'Transport automobile',
    lavage: 'Lavage automobile',
    depannage: 'Dépannage et remorquage'
  };
  let connection;

  function client() {
    if (!configured) return Promise.resolve(null);
    if (!connection) {
      connection = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://unpkg.com/@supabase/supabase-js@2.120.0/dist/umd/supabase.js';
        script.integrity = 'sha384-52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV';
        script.crossOrigin = 'anonymous';
        script.addEventListener('load', () => {
          try {
            resolve(window.supabase.createClient(supabaseUrl, supabasePublishableKey));
          } catch (error) {
            reject(error);
          }
        });
        script.addEventListener('error', () => reject(new Error('Service professionnel indisponible.')));
        document.head.append(script);
      });
    }
    return connection;
  }

  window.malicarshopProfessionnels = {configured, specialties, client};
})();
