'use strict';

const CATEGORIES = ['Sarapan', 'Makan Siang', 'Makan Malam', 'Cemilan'];
const SPLIT_MODES = ['sendiri', 'semua', 'fleksibel'];

/**
 * Format angka bulat Rupiah ke string, contoh: 15000 -> "Rp15.000"
 */
function formatRupiah(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 'Rp0';
  const rounded = Math.round(num);
  const sign = rounded < 0 ? '-' : '';
  const absStr = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return sign + 'Rp' + absStr;
}

/**
 * Ambil tanggal hari ini (YYYY-MM-DD) berdasarkan zona waktu Asia/Jakarta (UTC+7).
 */
function getJakartaDateString(dateInput) {
  const date = dateInput ? new Date(dateInput) : new Date();
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  return formatter.format(date);
}

/**
 * Geser string tanggal YYYY-MM-DD sejumlah hari (aman tanpa bug timezone).
 */
function shiftDateString(dateStr, days) {
  if (!isValidDateString(dateStr)) {
    throw new Error('Format tanggal tidak valid. Gunakan YYYY-MM-DD.');
  }
  const parts = dateStr.split('-').map(Number);
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  d.setUTCDate(d.getUTCDate() + Number(days || 0));
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Validasi format YYYY-MM-DD dan pastikan tanggal benar-benar valid (mis. tolak 2026-02-30).
 */
function isValidDateString(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const parts = value.split('-').map(Number);
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return (
    d.getUTCFullYear() === parts[0] &&
    d.getUTCMonth() === parts[1] - 1 &&
    d.getUTCDate() === parts[2]
  );
}

function isNonNegativeInteger(value) {
  if (typeof value === 'string' && value.trim() !== '') {
    if (!/^\d+$/.test(value.trim())) return false;
    value = Number(value.trim());
  }
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function toInt(value) {
  if (typeof value === 'number') return value;
  if (typeof value === 'string' && value.trim() !== '' && /^-?\d+$/.test(value.trim())) {
    return Number(value.trim());
  }
  return NaN;
}

/**
 * Bagi rata total (bilangan bulat Rupiah) ke daftar person_id.
 * Sisa pembagian dibebankan ke peserta pertama sehingga jumlah bagian === total.
 * Contoh: calculateEqualShares(10000, [1, 2, 3]) =>
 * [{ person_id: 1, nominal: 3334 }, { person_id: 2, nominal: 3333 }, { person_id: 3, nominal: 3333 }]
 */
function calculateEqualShares(total, personIds) {
  if (!Number.isInteger(total) || total < 0) {
    throw new Error('Total harus berupa bilangan bulat non-negatif.');
  }
  if (!Array.isArray(personIds) || personIds.length === 0) {
    throw new Error('Pilih minimal satu orang untuk pembagian.');
  }

  // Hilangkan duplikat dengan tetap menjaga urutan peserta pertama
  const uniqueIds = [];
  const seen = new Set();
  for (let i = 0; i < personIds.length; i++) {
    const id = Number(personIds[i]);
    if (!Number.isInteger(id) || id <= 0) {
      throw new Error('ID orang tidak valid.');
    }
    if (!seen.has(id)) {
      seen.add(id);
      uniqueIds.push(id);
    }
  }

  const count = uniqueIds.length;
  const base = Math.floor(total / count);
  const remainder = total - base * count;

  return uniqueIds.map(function (personId, index) {
    return {
      person_id: personId,
      nominal: index === 0 ? base + remainder : base
    };
  });
}

/**
 * Validasi dan hitung pembagian biaya untuk sebuah expense.
 * Mendukung mode:
 * - 'sendiri': 1 peserta
 * - 'semua': semua orang yang terdaftar dibagi rata (sisa ke peserta pertama)
 * - 'fleksibel': bagi rata ke peserta terpilih ATAU nominal custom yang jumlahnya harus === total
 */
function computeExpenseShares(total, splitMode, options) {
  options = options || {};
  if (!Number.isInteger(total) || total < 0) {
    return { error: 'Total item harus berupa bilangan bulat non-negatif.' };
  }
  // Normalisasi alias lama 'bertiga' menjadi 'semua'
  if (splitMode === 'bertiga') {
    splitMode = 'semua';
  }
  if (SPLIT_MODES.indexOf(splitMode) === -1) {
    return { error: 'Mode pembagian tidak valid.' };
  }

  const allPeopleIds = Array.isArray(options.allPeopleIds)
    ? options.allPeopleIds.map(Number)
    : [];

  if (splitMode === 'sendiri') {
    const pid = toInt(options.personId);
    if (!Number.isInteger(pid) || pid <= 0) {
      return { error: 'Pilih 1 orang untuk mode Sendiri.' };
    }
    if (allPeopleIds.length > 0 && allPeopleIds.indexOf(pid) === -1) {
      return { error: 'Orang yang dipilih tidak ditemukan.' };
    }
    return { shares: [{ person_id: pid, nominal: total }] };
  }

  if (splitMode === 'semua') {
    const ids = allPeopleIds.length > 0 ? allPeopleIds : (options.personIds || []).map(Number);
    if (ids.length === 0) {
      return { error: 'Data orang belum tersedia untuk pembagian ke semua.' };
    }
    return { shares: calculateEqualShares(total, ids) };
  }

  // fleksibel
  const flexibleType = options.flexibleType === 'custom' ? 'custom' : 'equal';
  if (flexibleType === 'equal') {
    const selectedIds = Array.isArray(options.personIds) ? options.personIds.map(Number) : [];
    if (selectedIds.length === 0) {
      return { error: 'Pilih minimal satu orang untuk pembagian fleksibel.' };
    }
    if (allPeopleIds.length > 0) {
      for (let i = 0; i < selectedIds.length; i++) {
        if (allPeopleIds.indexOf(selectedIds[i]) === -1) {
          return { error: 'Ada peserta pembagian yang tidak ditemukan.' };
        }
      }
    }
    try {
      return { shares: calculateEqualShares(total, selectedIds) };
    } catch (err) {
      return { error: err.message };
    }
  }

  // fleksibel + custom nominal
  const customShares = Array.isArray(options.shares) ? options.shares : [];
  if (customShares.length === 0) {
    return { error: 'Isi nominal pembagian untuk minimal satu orang.' };
  }

  const normalized = [];
  const seen = new Set();
  let sum = 0;

  for (let i = 0; i < customShares.length; i++) {
    const entry = customShares[i] || {};
    const pid = toInt(entry.person_id);
    const nominal = toInt(entry.nominal);

    if (!Number.isInteger(pid) || pid <= 0) {
      return { error: 'ID peserta pada pembagian custom tidak valid.' };
    }
    if (allPeopleIds.length > 0 && allPeopleIds.indexOf(pid) === -1) {
      return { error: 'Ada peserta pembagian custom yang tidak ditemukan.' };
    }
    if (seen.has(pid)) {
      return { error: 'Peserta tidak boleh duplikat pada pembagian custom.' };
    }
    if (!Number.isInteger(nominal) || nominal < 0) {
      return { error: 'Nominal masing-masing harus bilangan bulat tidak negatif.' };
    }

    seen.add(pid);
    sum += nominal;
    if (nominal > 0 || customShares.length === 1) {
      normalized.push({ person_id: pid, nominal: nominal });
    }
  }

  if (sum !== total) {
    return {
      error: `Jumlah nominal custom (${formatRupiah(sum)}) harus sama dengan total item (${formatRupiah(total)}).`
    };
  }

  if (normalized.length === 0) {
    // Kasus total === 0 dengan semua peserta nominal 0
    normalized.push({ person_id: toInt(customShares[0].person_id), nominal: 0 });
  }

  return { shares: normalized };
}

/**
 * Validasi payload tambah/edit expense.
 */
function validateExpenseInput(body, allPeopleIds) {
  body = body || {};
  const tanggal = typeof body.tanggal === 'string' && body.tanggal.trim()
    ? body.tanggal.trim()
    : getJakartaDateString();

  if (!isValidDateString(tanggal)) {
    return { error: 'Tanggal tidak valid. Gunakan format YYYY-MM-DD.' };
  }

  const kategori = typeof body.kategori === 'string' ? body.kategori.trim() : '';
  if (CATEGORIES.indexOf(kategori) === -1) {
    return { error: 'Kategori tidak valid. Pilih: ' + CATEGORIES.join(', ') + '.' };
  }

  const namaItem = typeof body.nama_item === 'string' ? body.nama_item.trim() : '';
  if (!namaItem) {
    return { error: 'Nama makanan wajib diisi.' };
  }
  if (namaItem.length > 150) {
    return { error: 'Nama makanan maksimal 150 karakter.' };
  }

  const hargaSatuan = toInt(body.harga_satuan);
  if (!Number.isInteger(hargaSatuan) || hargaSatuan < 0) {
    return { error: 'Harga satuan harus bilangan bulat dan tidak boleh negatif.' };
  }

  const jumlah = toInt(body.jumlah);
  if (!Number.isInteger(jumlah) || jumlah < 1) {
    return { error: 'Jumlah minimal 1 dan harus bilangan bulat.' };
  }

  const total = hargaSatuan * jumlah;
  const menuIdRaw = body.menu_id;
  let menuId = null;
  if (menuIdRaw !== null && menuIdRaw !== undefined && menuIdRaw !== '') {
    const parsedMenuId = toInt(menuIdRaw);
    if (!Number.isInteger(parsedMenuId) || parsedMenuId <= 0) {
      return { error: 'ID menu tidak valid.' };
    }
    menuId = parsedMenuId;
  }

  let splitMode = typeof body.split_mode === 'string' ? body.split_mode.trim() : 'sendiri';
  if (splitMode === 'bertiga') {
    splitMode = 'semua';
  }
  const shareResult = computeExpenseShares(total, splitMode, {
    allPeopleIds: allPeopleIds,
    personId: body.person_id,
    personIds: body.person_ids,
    flexibleType: body.flexible_type,
    shares: body.shares
  });

  if (shareResult.error) {
    return { error: shareResult.error };
  }

  const saveAsMenu = Boolean(body.save_as_menu);
  const warung = typeof body.warung === 'string' ? body.warung.trim() : '';

  return {
    data: {
      tanggal: tanggal,
      kategori: kategori,
      menu_id: menuId,
      nama_item: namaItem,
      harga_satuan: hargaSatuan,
      jumlah: jumlah,
      subtotal: total,
      split_mode: splitMode,
      shares: shareResult.shares,
      save_as_menu: saveAsMenu,
      warung: warung ? warung.slice(0, 150) : null
    }
  };
}

/**
 * Validasi payload tambah/edit menu (Set Price).
 */
function validateMenuInput(body) {
  body = body || {};
  const nama = typeof body.nama === 'string' ? body.nama.trim() : '';
  if (!nama) {
    return { error: 'Nama menu wajib diisi.' };
  }
  if (nama.length > 150) {
    return { error: 'Nama menu maksimal 150 karakter.' };
  }

  const harga = toInt(body.harga);
  if (!Number.isInteger(harga) || harga < 0) {
    return { error: 'Harga menu harus bilangan bulat dan tidak boleh negatif.' };
  }

  let kategori = null;
  if (typeof body.kategori === 'string' && body.kategori.trim() !== '') {
    const trimmed = body.kategori.trim();
    if (CATEGORIES.indexOf(trimmed) === -1) {
      return { error: 'Kategori menu tidak valid.' };
    }
    kategori = trimmed;
  }

  let warung = null;
  if (typeof body.warung === 'string' && body.warung.trim() !== '') {
    warung = body.warung.trim().slice(0, 150);
  }

  const aktif = typeof body.aktif === 'boolean' ? body.aktif : true;

  return {
    data: { nama: nama, harga: harga, kategori: kategori, warung: warung, aktif: aktif }
  };
}

module.exports = {
  CATEGORIES,
  SPLIT_MODES,
  formatRupiah,
  getJakartaDateString,
  shiftDateString,
  isValidDateString,
  isNonNegativeInteger,
  toInt,
  calculateEqualShares,
  computeExpenseShares,
  validateExpenseInput,
  validateMenuInput
};
