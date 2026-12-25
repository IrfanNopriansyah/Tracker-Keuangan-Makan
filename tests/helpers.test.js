'use strict';

const assert = require('assert');
const {
  formatRupiah,
  isValidDateString,
  shiftDateString,
  calculateEqualShares,
  computeExpenseShares,
  validateExpenseInput,
  validateMenuInput
} = require('../api/_lib/helpers');

let passed = 0;

function test(name, fn) {
  fn();
  passed++;
  console.log('✓ ' + name);
}

// 1. Format Rupiah
test('formatRupiah memformat bilangan bulat ke format Rp15.000', function () {
  assert.strictEqual(formatRupiah(0), 'Rp0');
  assert.strictEqual(formatRupiah(500), 'Rp500');
  assert.strictEqual(formatRupiah(15000), 'Rp15.000');
  assert.strictEqual(formatRupiah(1250000), 'Rp1.250.000');
});

// 2. Validasi & geser tanggal
test('isValidDateString menerima tanggal valid dan menolak tanggal salah', function () {
  assert.strictEqual(isValidDateString('2026-12-25'), true);
  assert.strictEqual(isValidDateString('2026-02-30'), false);
  assert.strictEqual(isValidDateString('25-12-2026'), false);
  assert.strictEqual(shiftDateString('2026-12-25', -1), '2026-12-24');
  assert.strictEqual(shiftDateString('2026-01-01', -1), '2025-12-31');
});

// 3. Pembagian rata bertiga (kriteria selesai: Rp10.000 / 3 === Rp10.000)
test('calculateEqualShares Rp10.000 dibagi 3 membebankan sisa ke peserta pertama', function () {
  const shares = calculateEqualShares(10000, [1, 2, 3]);
  assert.deepStrictEqual(shares, [
    { person_id: 1, nominal: 3334 },
    { person_id: 2, nominal: 3333 },
    { person_id: 3, nominal: 3333 }
  ]);
  const sum = shares.reduce(function (acc, s) { return acc + s.nominal; }, 0);
  assert.strictEqual(sum, 10000);
});

test('calculateEqualShares Rp20.000 dibagi 3 membebankan sisa 2 ke peserta pertama', function () {
  const shares = calculateEqualShares(20000, [2, 3, 1]);
  assert.deepStrictEqual(shares, [
    { person_id: 2, nominal: 6668 },
    { person_id: 3, nominal: 6666 },
    { person_id: 1, nominal: 6666 }
  ]);
  const sum = shares.reduce(function (acc, s) { return acc + s.nominal; }, 0);
  assert.strictEqual(sum, 20000);
});

test('calculateEqualShares Rp15.000 dibagi 3 merata tanpa sisa', function () {
  const shares = calculateEqualShares(15000, [1, 2, 3]);
  assert.deepStrictEqual(shares, [
    { person_id: 1, nominal: 5000 },
    { person_id: 2, nominal: 5000 },
    { person_id: 3, nominal: 5000 }
  ]);
});

// 4. computeExpenseShares untuk sendiri, bertiga, fleksibel
test('computeExpenseShares mode sendiri', function () {
  const res = computeExpenseShares(18000, 'sendiri', {
    allPeopleIds: [1, 2, 3],
    personId: 2
  });
  assert.deepStrictEqual(res.shares, [{ person_id: 2, nominal: 18000 }]);
});

test('computeExpenseShares mode semua (3 orang)', function () {
  const res = computeExpenseShares(10000, 'semua', {
    allPeopleIds: [1, 2, 3]
  });
  assert.deepStrictEqual(res.shares, [
    { person_id: 1, nominal: 3334 },
    { person_id: 2, nominal: 3333 },
    { person_id: 3, nominal: 3333 }
  ]);
});

test('computeExpenseShares mode semua (2 dan 4 orang)', function () {
  const two = computeExpenseShares(15001, 'semua', {
    allPeopleIds: [1, 2]
  });
  assert.deepStrictEqual(two.shares, [
    { person_id: 1, nominal: 7501 },
    { person_id: 2, nominal: 7500 }
  ]);

  const four = computeExpenseShares(10000, 'semua', {
    allPeopleIds: [1, 2, 3, 4]
  });
  assert.deepStrictEqual(four.shares, [
    { person_id: 1, nominal: 2500 },
    { person_id: 2, nominal: 2500 },
    { person_id: 3, nominal: 2500 },
    { person_id: 4, nominal: 2500 }
  ]);
});

test('computeExpenseShares alias lama bertiga dinormalisasi ke semua', function () {
  const res = computeExpenseShares(10000, 'bertiga', {
    allPeopleIds: [1, 2, 3, 4]
  });
  assert.deepStrictEqual(res.shares, [
    { person_id: 1, nominal: 2500 },
    { person_id: 2, nominal: 2500 },
    { person_id: 3, nominal: 2500 },
    { person_id: 4, nominal: 2500 }
  ]);
});

test('computeExpenseShares mode fleksibel bagi rata 2 orang', function () {
  const res = computeExpenseShares(15001, 'fleksibel', {
    allPeopleIds: [1, 2, 3],
    flexibleType: 'equal',
    personIds: [2, 3]
  });
  assert.deepStrictEqual(res.shares, [
    { person_id: 2, nominal: 7501 },
    { person_id: 3, nominal: 7500 }
  ]);
});

test('computeExpenseShares mode fleksibel custom menolak jumlah tidak cocok', function () {
  const res = computeExpenseShares(36000, 'fleksibel', {
    allPeopleIds: [1, 2, 3],
    flexibleType: 'custom',
    shares: [
      { person_id: 1, nominal: 20000 },
      { person_id: 2, nominal: 10000 }
    ]
  });
  assert.ok(res.error && res.error.indexOf('harus sama') !== -1);
});

test('computeExpenseShares mode fleksibel custom menerima jumlah cocok', function () {
  const res = computeExpenseShares(36000, 'fleksibel', {
    allPeopleIds: [1, 2, 3],
    flexibleType: 'custom',
    shares: [
      { person_id: 2, nominal: 20000 },
      { person_id: 3, nominal: 16000 }
    ]
  });
  assert.deepStrictEqual(res.shares, [
    { person_id: 2, nominal: 20000 },
    { person_id: 3, nominal: 16000 }
  ]);
});

// 5. Validasi expense
test('validateExpenseInput menolak harga negatif dan jumlah < 1', function () {
  const negPrice = validateExpenseInput({
    tanggal: '2026-12-25',
    kategori: 'Sarapan',
    nama_item: 'Bubur',
    harga_satuan: -5000,
    jumlah: 1,
    split_mode: 'sendiri',
    person_id: 1
  }, [1, 2, 3]);
  assert.ok(negPrice.error);

  const zeroQty = validateExpenseInput({
    tanggal: '2026-12-25',
    kategori: 'Sarapan',
    nama_item: 'Bubur',
    harga_satuan: 12000,
    jumlah: 0,
    split_mode: 'sendiri',
    person_id: 1
  }, [1, 2, 3]);
  assert.ok(zeroQty.error);
});

test('validateMenuInput memvalidasi nama, harga, kategori opsional', function () {
  const ok = validateMenuInput({ nama: 'Es Teh', harga: 5000, kategori: '', warung: 'Pojok' });
  assert.strictEqual(ok.error, undefined);
  assert.strictEqual(ok.data.kategori, null);
  assert.strictEqual(ok.data.warung, 'Pojok');

  const bad = validateMenuInput({ nama: 'Es Teh', harga: -100 });
  assert.ok(bad.error);
});

console.log('\nSemua ' + passed + ' unit test lulus!');
