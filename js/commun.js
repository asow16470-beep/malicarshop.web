'use strict';

const normalizeSearch = value => value.normalize('NFD')
  .replace(/\p{Diacritic}/gu, '')
  .toLowerCase()
  .trim()
  .replace(/\s+/g, ' ');

const localData = {
  prefix: 'malicarshop.web:',

  read(key) {
    try {
      return JSON.parse(localStorage.getItem(this.prefix + key));
    } catch {
      return null;
    }
  },

  entries(group) {
    const prefix = this.prefix + group + ':';
    try {
      return Object.keys(localStorage)
        .filter(key => key.startsWith(prefix))
        .map(key => this.read(key.slice(this.prefix.length)));
    } catch {
      return [];
    }
  },

  save(key, value) {
    try {
      if (value === null) {
        localStorage.removeItem(this.prefix + key);
      } else {
        localStorage.setItem(this.prefix + key, JSON.stringify(value));
      }
      return true;
    } catch {
      return false;
    }
  }
};
