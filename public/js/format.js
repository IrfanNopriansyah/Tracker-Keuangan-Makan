(function (window) {
  'use strict';

  var CATEGORIES = ['Sarapan', 'Makan Siang', 'Makan Malam', 'Cemilan'];

  var CATEGORY_META = {
    'Sarapan': { icon: '🌅', badge: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
    'Makan Siang': { icon: '🍛', badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' },
    'Makan Malam': { icon: '🌙', badge: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300' },
    'Cemilan': { icon: '🍪', badge: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300' }
  };

  function formatRupiah(value) {
    var num = Number(value);
    if (!isFinite(num)) return 'Rp0';
    var rounded = Math.round(num);
    var sign = rounded < 0 ? '-' : '';
    var absStr = Math.abs(rounded)
      .toString()
      .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return sign + 'Rp' + absStr;
  }

  function getJakartaToday() {
    var formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
    return formatter.format(new Date());
  }

  function shiftDate(dateStr, days) {
    var parts = dateStr.split('-').map(Number);
    var d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    d.setUTCDate(d.getUTCDate() + days);
    var y = d.getUTCFullYear();
    var m = String(d.getUTCMonth() + 1).padStart(2, '0');
    var day = String(d.getUTCDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function formatDateIndonesian(dateStr) {
    if (!dateStr) return '';
    var parts = dateStr.split('-').map(Number);
    var d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    return new Intl.DateTimeFormat('id-ID', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC'
    }).format(d);
  }

  function calculateEqualShares(total, personIds) {
    var count = personIds.length;
    if (count === 0) return [];
    var base = Math.floor(total / count);
    var remainder = total - base * count;
    return personIds.map(function (id, index) {
      return {
        person_id: Number(id),
        nominal: index === 0 ? base + remainder : base
      };
    });
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  window.MakanFormat = {
    CATEGORIES: CATEGORIES,
    CATEGORY_META: CATEGORY_META,
    formatRupiah: formatRupiah,
    getJakartaToday: getJakartaToday,
    shiftDate: shiftDate,
    formatDateIndonesian: formatDateIndonesian,
    calculateEqualShares: calculateEqualShares,
    escapeHtml: escapeHtml
  };
})(window);
