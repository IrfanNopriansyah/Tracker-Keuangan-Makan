(function () {
  'use strict';

  var F = window.MakanFormat;
  var API = window.MakanAPI;

  var state = {
    authenticated: false,
    currentView: 'today',
    todayJakarta: F.getJakartaToday(),
    selectedDate: F.getJakartaToday(),
    people: [],
    menus: [],
    dailyData: null,
    recapData: null,
    menuFilter: 'active',
    menuSearch: '',
    confirmCallback: null,
    // State modal expense
    expenseForm: {
      kategori: 'Makan Siang',
      splitMode: 'semua',
      personId: null,
      flexibleType: 'equal',
      flexSelectedIds: [],
      flexCustomValues: {}
    }
  };

  var toastTimer = null;

  function $(id) {
    return document.getElementById(id);
  }

  function showToast(message, isError) {
    var el = $('toast');
    el.textContent = message;
    el.className =
      'fixed top-16 left-1/2 -translate-x-1/2 z-[60] max-w-[90vw] px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold transition ' +
      (isError
        ? 'bg-rose-600 text-white'
        : 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.add('hidden');
    }, 2800);
  }

  function openModal(id) {
    $(id).classList.remove('hidden');
  }

  function closeModal(id) {
    $(id).classList.add('hidden');
  }

  // ===== THEME (DARK MODE) =====
  function updateThemeIcon() {
    var isDark = document.documentElement.classList.contains('dark');
    $('themeIcon').textContent = isDark ? '☀️' : '🌙';
  }

  function toggleTheme() {
    var isDark = document.documentElement.classList.toggle('dark');
    try {
      localStorage.setItem('makan_theme', isDark ? 'dark' : 'light');
    } catch (e) {}
    updateThemeIcon();
  }

  // ===== AUTH UI =====
  function updateAuthUI() {
    if (state.authenticated) {
      $('authBtnIcon').textContent = '🔓';
      $('authBtnText').textContent = 'Logout';
      $('authBtn').className =
        'h-9 px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition border border-brand-200 dark:border-brand-700/60 bg-brand-50 dark:bg-brand-600/20 text-brand-700 dark:text-brand-100';
      $('readonlyBanner').classList.add('hidden');
      $('copyYesterdayBtn').classList.remove('hidden');
      $('editPeopleBtn').classList.remove('hidden');
      $('addMenuBtn').classList.remove('hidden');
      if (state.currentView === 'today') {
        $('fabAddExpense').classList.remove('hidden');
      } else {
        $('fabAddExpense').classList.add('hidden');
      }
    } else {
      $('authBtnIcon').textContent = '🔒';
      $('authBtnText').textContent = 'Login';
      $('authBtn').className =
        'h-9 px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700';
      $('readonlyBanner').classList.remove('hidden');
      $('copyYesterdayBtn').classList.add('hidden');
      $('editPeopleBtn').classList.add('hidden');
      $('addMenuBtn').classList.add('hidden');
      $('fabAddExpense').classList.add('hidden');
    }
  }

  function handleUnauthorizedError(err) {
    if (err && err.status === 401) {
      state.authenticated = false;
      updateAuthUI();
      renderCurrentView();
      openLoginModal();
      return true;
    }
    return false;
  }

  function openLoginModal() {
    $('loginPasswordInput').value = '';
    $('loginError').classList.add('hidden');
    openModal('loginModal');
    setTimeout(function () {
      $('loginPasswordInput').focus();
    }, 100);
  }

  // ===== NAVIGATION =====
  function switchView(view) {
    state.currentView = view;
    ['today', 'menus', 'recap'].forEach(function (v) {
      $('view-' + v).classList.toggle('hidden', v !== view);
    });

    document.querySelectorAll('.nav-btn').forEach(function (btn) {
      var active = btn.getAttribute('data-nav') === view;
      btn.className =
        'nav-btn flex-1 py-2 rounded-lg text-sm font-semibold transition ' +
        (active
          ? 'bg-brand-50 text-brand-700 dark:bg-brand-600/20 dark:text-brand-100'
          : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800');
    });

    document.querySelectorAll('.nav-btn-mobile').forEach(function (btn) {
      var active = btn.getAttribute('data-nav') === view;
      btn.className =
        'nav-btn-mobile flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition ' +
        (active ? 'text-brand-600 dark:text-brand-400' : 'text-slate-500 dark:text-slate-400');
    });

    updateAuthUI();

    if (view === 'today') {
      loadDaily();
    } else if (view === 'menus') {
      loadMenus();
    } else if (view === 'recap') {
      loadRecap();
    }
  }

  function renderCurrentView() {
    if (state.currentView === 'today') renderDaily();
    else if (state.currentView === 'menus') renderMenus();
    else if (state.currentView === 'recap') renderRecap();
  }

  // ===== DATA LOADING =====
  async function loadMenus() {
    try {
      var res = await API.getMenus();
      state.menus = res.menus || [];
      renderFavoriteMenus();
      if (state.currentView === 'menus') renderMenus();
    } catch (err) {
      showToast(err.message, true);
    }
  }

  async function loadDaily() {
    try {
      var res = await API.getExpenses(state.selectedDate);
      state.dailyData = res;
      state.people = res.people || state.people;
      if (res.today_jakarta) state.todayJakarta = res.today_jakarta;
      renderDaily();
    } catch (err) {
      showToast(err.message, true);
    }
  }

  async function loadRecap() {
    try {
      var res = await API.getRecap();
      state.recapData = res;
      renderRecap();
    } catch (err) {
      showToast(err.message, true);
    }
  }

  // ===== RENDER: HARI INI =====
  function renderDateHeader() {
    $('datePicker').value = state.selectedDate;
    var yesterday = F.shiftDate(state.todayJakarta, -1);
    var label = F.formatDateIndonesian(state.selectedDate);
    if (state.selectedDate === state.todayJakarta) {
      label = 'Hari Ini • ' + label;
    } else if (state.selectedDate === yesterday) {
      label = 'Kemarin • ' + label;
    }
    $('dateLabel').textContent = label;
    $('goTodayBtn').classList.toggle('hidden', state.selectedDate === state.todayJakarta);
  }

  function renderFavoriteMenus() {
    var activeMenus = state.menus.filter(function (m) {
      return m.aktif;
    });
    // Ambil maksimal 8 menu yang paling sering dipesan (atau menu aktif pertama)
    var sorted = activeMenus.slice().sort(function (a, b) {
      return (b.order_count || 0) - (a.order_count || 0);
    }).slice(0, 8);

    if (sorted.length === 0 || !state.authenticated) {
      $('favoriteMenusSection').classList.add('hidden');
      return;
    }

    $('favoriteMenusSection').classList.remove('hidden');
    $('favoriteMenusList').innerHTML = sorted
      .map(function (m) {
        return (
          '<button type="button" data-quick-menu-id="' + m.id + '" ' +
          'class="shrink-0 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-brand-500 text-left shadow-sm transition">' +
          '<div class="text-xs font-semibold truncate max-w-[140px]">' + F.escapeHtml(m.nama) + '</div>' +
          '<div class="text-[11px] font-bold text-brand-600 dark:text-brand-400 tabular-nums">' +
          F.formatRupiah(m.harga) +
          (m.order_count > 0 ? ' <span class="font-normal text-slate-400">• ' + m.order_count + 'x</span>' : '') +
          '</div></button>'
        );
      })
      .join('');
  }

  function formatSplitBadge(exp) {
    if (exp.split_mode === 'sendiri') {
      var owner = exp.shares && exp.shares[0] ? exp.shares[0].person_nama : '-';
      return 'Sendiri • ' + owner;
    }
    if (exp.split_mode === 'semua' || exp.split_mode === 'bertiga') {
      return 'Semua (' + (exp.shares ? exp.shares.length : 0) + ' orang)';
    }
    var parts = (exp.shares || []).map(function (s) {
      return s.person_nama + ' ' + F.formatRupiah(s.nominal);
    });
    return 'Fleksibel • ' + parts.join(', ');
  }

  function renderDaily() {
    renderDateHeader();
    renderFavoriteMenus();
    if (!state.dailyData) return;

    var summary = state.dailyData.summary;
    $('dailyTotalAmount').textContent = F.formatRupiah(summary.daily_total);

    $('dailyPersonBreakdown').innerHTML = (summary.by_person || [])
      .map(function (p) {
        return (
          '<div class="rounded-xl bg-white/15 backdrop-blur px-2.5 py-2 min-w-0">' +
          '<div class="text-[11px] text-emerald-100 truncate">' + F.escapeHtml(p.nama) + '</div>' +
          '<div class="text-xs sm:text-sm font-bold tabular-nums truncate">' + F.formatRupiah(p.total) + '</div>' +
          '</div>'
        );
      })
      .join('');

    var expensesByCat = {};
    F.CATEGORIES.forEach(function (c) { expensesByCat[c] = []; });
    (state.dailyData.expenses || []).forEach(function (exp) {
      if (expensesByCat[exp.kategori]) expensesByCat[exp.kategori].push(exp);
    });

    $('categoriesContainer').innerHTML = F.CATEGORIES.map(function (cat) {
      var meta = F.CATEGORY_META[cat];
      var items = expensesByCat[cat] || [];
      var catTotal = summary.by_category[cat] || 0;

      var itemsHtml = '';
      if (items.length === 0) {
        itemsHtml =
          '<div class="px-4 py-4 text-xs text-slate-400 dark:text-slate-500 text-center">Belum ada catatan</div>';
      } else {
        itemsHtml =
          '<div class="divide-y divide-slate-100 dark:divide-slate-800">' +
          items
            .map(function (exp) {
              var actionsHtml = state.authenticated
                ? '<div class="flex items-center gap-1 mt-1.5 justify-end">' +
                  '<button type="button" data-edit-expense="' + exp.id + '" class="px-2 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700">Edit</button>' +
                  '<button type="button" data-delete-expense="' + exp.id + '" data-delete-name="' + F.escapeHtml(exp.nama_item) + '" class="px-2 py-1 rounded-lg text-[11px] font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/50">Hapus</button>' +
                  '</div>'
                : '';

              var shareDetails =
                exp.split_mode === 'semua' || exp.split_mode === 'bertiga'
                  ? '<div class="mt-1 flex flex-wrap gap-1">' +
                    (exp.shares || [])
                      .map(function (s) {
                        return (
                          '<span class="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] text-slate-600 dark:text-slate-300 tabular-nums">' +
                          F.escapeHtml(s.person_nama) + ': ' + F.formatRupiah(s.nominal) +
                          '</span>'
                        );
                      })
                      .join('') +
                    '</div>'
                  : '';

              return (
                '<div class="px-4 py-3 flex items-start justify-between gap-3">' +
                '<div class="min-w-0 flex-1">' +
                '<div class="text-sm font-semibold leading-snug">' + F.escapeHtml(exp.nama_item) + '</div>' +
                '<div class="text-xs text-slate-500 dark:text-slate-400 tabular-nums">' +
                exp.jumlah + ' × ' + F.formatRupiah(exp.harga_satuan) +
                '</div>' +
                '<div class="mt-1 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ' + meta.badge + '">' +
                F.escapeHtml(formatSplitBadge(exp)) +
                '</div>' +
                shareDetails +
                '</div>' +
                '<div class="text-right shrink-0">' +
                '<div class="text-sm font-bold tabular-nums">' + F.formatRupiah(exp.subtotal) + '</div>' +
                actionsHtml +
                '</div>' +
                '</div>'
              );
            })
            .join('') +
          '</div>';
      }

      var addBtnHtml = state.authenticated
        ? '<button type="button" data-add-cat="' + cat + '" class="px-2.5 py-1 rounded-lg bg-brand-50 dark:bg-brand-600/20 text-brand-700 dark:text-brand-100 text-xs font-bold hover:opacity-80">+ Tambah</button>'
        : '';

      return (
        '<div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">' +
        '<div class="px-4 py-3 bg-slate-50/70 dark:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">' +
        '<div class="flex items-center gap-2 min-w-0">' +
        '<span class="text-lg">' + meta.icon + '</span>' +
        '<div class="min-w-0">' +
        '<h3 class="text-sm font-bold leading-tight">' + cat + '</h3>' +
        '<p class="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">' + F.formatRupiah(catTotal) + '</p>' +
        '</div></div>' +
        addBtnHtml +
        '</div>' +
        itemsHtml +
        '</div>'
      );
    }).join('');
  }

  // ===== RENDER: DAFTAR MENU (SET PRICE) =====
  function renderMenus() {
    document.querySelectorAll('.menu-filter-btn').forEach(function (btn) {
      var active = btn.getAttribute('data-menu-filter') === state.menuFilter;
      btn.className =
        'menu-filter-btn px-3 py-1.5 rounded-lg text-xs font-semibold transition ' +
        (active
          ? 'bg-brand-600 text-white'
          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300');
    });

    var q = state.menuSearch.trim().toLowerCase();
    var filtered = state.menus.filter(function (m) {
      if (state.menuFilter === 'active' && !m.aktif) return false;
      if (state.menuFilter === 'inactive' && m.aktif) return false;
      if (q) {
        var matchName = m.nama.toLowerCase().indexOf(q) !== -1;
        var matchWarung = (m.warung || '').toLowerCase().indexOf(q) !== -1;
        if (!matchName && !matchWarung) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      $('menusListContainer').innerHTML =
        '<div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-400">Tidak ada menu yang cocok.</div>';
      return;
    }

    $('menusListContainer').innerHTML = filtered
      .map(function (m) {
        var badges = [];
        if (m.kategori) {
          var meta = F.CATEGORY_META[m.kategori] || { badge: 'bg-slate-100 text-slate-700' };
          badges.push('<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ' + meta.badge + '">' + F.escapeHtml(m.kategori) + '</span>');
        }
        if (m.warung) {
          badges.push('<span class="px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">🏪 ' + F.escapeHtml(m.warung) + '</span>');
        }
        if (m.order_count > 0) {
          badges.push('<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-brand-50 dark:bg-brand-600/20 text-brand-700 dark:text-brand-100">Dipakai ' + m.order_count + '×</span>');
        }
        if (!m.aktif) {
          badges.push('<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300">Nonaktif</span>');
        }

        var actionsHtml = state.authenticated
          ? '<div class="flex items-center gap-1.5 mt-2 justify-end">' +
            '<button type="button" data-edit-menu="' + m.id + '" class="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700">Edit</button>' +
            '<button type="button" data-toggle-menu="' + m.id + '" data-next-active="' + (!m.aktif) + '" class="px-2.5 py-1 rounded-lg text-[11px] font-semibold ' +
            (m.aktif
              ? 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50'
              : 'text-brand-700 dark:text-brand-100 bg-brand-50 dark:bg-brand-600/20') + '">' +
            (m.aktif ? 'Nonaktifkan' : 'Aktifkan') +
            '</button>' +
            '</div>'
          : '';

        return (
          '<div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 shadow-sm flex items-start justify-between gap-3 ' +
          (m.aktif ? '' : 'opacity-70') + '">' +
          '<div class="min-w-0 flex-1">' +
          '<div class="text-sm font-bold leading-snug">' + F.escapeHtml(m.nama) + '</div>' +
          (badges.length ? '<div class="mt-1.5 flex flex-wrap gap-1">' + badges.join('') + '</div>' : '') +
          '</div>' +
          '<div class="text-right shrink-0">' +
          '<div class="text-sm font-extrabold text-brand-600 dark:text-brand-400 tabular-nums">' + F.formatRupiah(m.harga) + '</div>' +
          actionsHtml +
          '</div>' +
          '</div>'
        );
      })
      .join('');
  }

  // ===== RENDER: REKAP =====
  function renderRecap() {
    if (!state.recapData) return;
    var r = state.recapData;
    var grandTotal = r.grand_total || 0;

    $('recapGrandTotal').textContent = F.formatRupiah(grandTotal);
    $('recapTotalItems').textContent = (r.total_items || 0) + ' item tercatat';

    $('recapPeopleContainer').innerHTML = (r.by_person || [])
      .map(function (p) {
        var pct = grandTotal > 0 ? Math.round((p.total / grandTotal) * 100) : 0;
        return (
          '<div>' +
          '<div class="flex justify-between text-xs font-semibold mb-1">' +
          '<span>' + F.escapeHtml(p.nama) + '</span>' +
          '<span class="tabular-nums">' + F.formatRupiah(p.total) + ' <span class="text-slate-400 font-normal">(' + pct + '%)</span></span>' +
          '</div>' +
          '<div class="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">' +
          '<div class="h-full rounded-full bg-brand-600 transition-all" style="width:' + pct + '%"></div>' +
          '</div></div>'
        );
      })
      .join('');

    $('recapCategoriesContainer').innerHTML = (r.by_category || [])
      .map(function (c) {
        var meta = F.CATEGORY_META[c.kategori] || { icon: '🍽️' };
        var pct = grandTotal > 0 ? Math.round((c.total / grandTotal) * 100) : 0;
        return (
          '<div>' +
          '<div class="flex justify-between text-xs font-semibold mb-1">' +
          '<span>' + meta.icon + ' ' + F.escapeHtml(c.kategori) + ' <span class="text-slate-400 font-normal">(' + c.count + ' item)</span></span>' +
          '<span class="tabular-nums">' + F.formatRupiah(c.total) + '</span>' +
          '</div>' +
          '<div class="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">' +
          '<div class="h-full rounded-full bg-emerald-500 transition-all" style="width:' + pct + '%"></div>' +
          '</div></div>'
        );
      })
      .join('');

    var daily = r.daily || [];
    if (daily.length === 0) {
      $('recapDailyContainer').innerHTML =
        '<div class="py-4 text-xs text-slate-400 text-center">Belum ada riwayat transaksi.</div>';
    } else {
      $('recapDailyContainer').innerHTML = daily
        .map(function (d) {
          return (
            '<button type="button" data-jump-date="' + d.tanggal + '" class="w-full py-3 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 rounded-lg px-1 -mx-1 transition">' +
            '<div>' +
            '<div class="text-sm font-semibold">' + F.formatDateIndonesian(d.tanggal) + '</div>' +
            '<div class="text-[11px] text-slate-400">' + d.count + ' item • Ketuk untuk lihat</div>' +
            '</div>' +
            '<div class="text-sm font-bold tabular-nums text-brand-600 dark:text-brand-400">' + F.formatRupiah(d.total) + ' ›</div>' +
            '</button>'
          );
        })
        .join('');
    }
  }

  // ===== EXPENSE MODAL & SPLIT LOGIC =====
  function getExpenseSubtotal() {
    var price = parseInt($('expensePriceInput').value, 10);
    var qty = parseInt($('expenseQtyInput').value, 10);
    if (isNaN(price) || price < 0) price = 0;
    if (isNaN(qty) || qty < 1) qty = 0;
    return price * qty;
  }

  function renderExpenseCategoryButtons() {
    $('expenseCategoryGroup').innerHTML = F.CATEGORIES.map(function (cat) {
      var active = state.expenseForm.kategori === cat;
      return (
        '<button type="button" data-exp-cat="' + cat + '" ' +
        'class="py-2 px-1 rounded-xl text-xs font-semibold border transition ' +
        (active
          ? 'bg-brand-600 text-white border-brand-600'
          : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700') + '">' +
        F.CATEGORY_META[cat].icon + ' ' + cat.replace('Makan ', '') +
        '</button>'
      );
    }).join('');
  }

  function updateSaveMenuVisibility() {
    var name = $('expenseNameInput').value.trim();
    var menuId = $('expenseMenuId').value;
    var existing = state.menus.some(function (m) {
      return m.nama.toLowerCase() === name.toLowerCase();
    });

    if (name && !menuId && !existing) {
      $('saveMenuOptionWrap').classList.remove('hidden');
    } else {
      $('saveMenuOptionWrap').classList.add('hidden');
      $('saveAsMenuCheckbox').checked = false;
      $('saveMenuWarungInput').classList.add('hidden');
    }
  }

  function renderSplitControls() {
    var ef = state.expenseForm;
    var total = getExpenseSubtotal();
    $('expenseSubtotalPreview').textContent = F.formatRupiah(total);

    document.querySelectorAll('.split-mode-btn').forEach(function (btn) {
      var active = btn.getAttribute('data-split') === ef.splitMode;
      btn.className =
        'split-mode-btn py-2 rounded-xl text-xs font-bold border transition ' +
        (active
          ? 'bg-brand-600 text-white border-brand-600'
          : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700');
    });

    $('splitSendiriPanel').classList.toggle('hidden', ef.splitMode !== 'sendiri');
    $('splitSemuaPanel').classList.toggle('hidden', ef.splitMode !== 'semua');
    $('splitFleksibelPanel').classList.toggle('hidden', ef.splitMode !== 'fleksibel');

    if (ef.splitMode === 'sendiri') {
      $('splitSendiriPanel').innerHTML = state.people
        .map(function (p) {
          var active = Number(ef.personId) === Number(p.id);
          return (
            '<button type="button" data-pick-person="' + p.id + '" ' +
            'class="py-2.5 px-2 rounded-xl text-xs font-bold border truncate transition ' +
            (active
              ? 'bg-emerald-600 text-white border-emerald-600'
              : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700') + '">' +
            F.escapeHtml(p.nama) +
            '</button>'
          );
        })
        .join('');
    } else if (ef.splitMode === 'semua') {
      var ids = state.people.map(function (p) { return p.id; });
      var shares = F.calculateEqualShares(total, ids);
      $('splitSemuaPanel').innerHTML =
        shares.length === 0
          ? '<div class="text-slate-400">Belum ada data orang.</div>'
          : shares
              .map(function (s, idx) {
                var p = state.people[idx];
                return (
                  '<div class="flex justify-between items-center">' +
                  '<span class="font-medium">' + F.escapeHtml(p.nama) + (idx === 0 && total % ids.length !== 0 ? ' <span class="text-[10px] text-amber-600">(+sisa)</span>' : '') + '</span>' +
                  '<span class="font-bold tabular-nums">' + F.formatRupiah(s.nominal) + '</span>' +
                  '</div>'
                );
              })
              .join('');
    } else {
      document.querySelectorAll('.flex-type-btn').forEach(function (btn) {
        var active = btn.getAttribute('data-flex-type') === ef.flexibleType;
        btn.className =
          'flex-type-btn py-1.5 rounded-lg text-xs font-semibold border transition ' +
          (active
            ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white'
            : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700');
      });

      if (ef.flexibleType === 'equal') {
        var eqSharesMap = {};
        if (ef.flexSelectedIds.length > 0) {
          F.calculateEqualShares(total, ef.flexSelectedIds).forEach(function (s) {
            eqSharesMap[s.person_id] = s.nominal;
          });
        }
        $('flexPeopleContainer').innerHTML = state.people
          .map(function (p) {
            var checked = ef.flexSelectedIds.indexOf(p.id) !== -1;
            var amt = eqSharesMap[p.id] || 0;
            return (
              '<label class="flex items-center justify-between gap-2 p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 cursor-pointer">' +
              '<div class="flex items-center gap-2">' +
              '<input type="checkbox" data-flex-check="' + p.id + '" ' + (checked ? 'checked' : '') + ' class="w-4 h-4 accent-brand-600" />' +
              '<span class="text-xs font-semibold">' + F.escapeHtml(p.nama) + '</span>' +
              '</div>' +
              '<span class="text-xs font-bold tabular-nums ' + (checked ? 'text-brand-600 dark:text-brand-400' : 'text-slate-400') + '">' +
              (checked ? F.formatRupiah(amt) : 'Rp0') +
              '</span></label>'
            );
          })
          .join('');
        $('flexSummaryNote').textContent =
          ef.flexSelectedIds.length === 0
            ? 'Pilih minimal 1 orang.'
            : 'Dibagi rata ke ' + ef.flexSelectedIds.length + ' orang.';
        $('flexSummaryNote').className =
          'text-xs font-semibold ' + (ef.flexSelectedIds.length === 0 ? 'text-rose-600' : 'text-slate-500 dark:text-slate-400');
      } else {
        var customSum = 0;
        $('flexPeopleContainer').innerHTML = state.people
          .map(function (p) {
            var val = ef.flexCustomValues[p.id] !== undefined ? ef.flexCustomValues[p.id] : 0;
            customSum += parseInt(val, 10) || 0;
            return (
              '<div class="flex items-center justify-between gap-2 p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">' +
              '<span class="text-xs font-semibold truncate">' + F.escapeHtml(p.nama) + '</span>' +
              '<input type="number" min="0" step="1" inputmode="numeric" data-flex-custom="' + p.id + '" value="' + val + '" ' +
              'class="w-32 h-9 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-right text-xs font-bold tabular-nums outline-none focus:ring-2 focus:ring-brand-500" />' +
              '</div>'
            );
          })
          .join('');
        updateFlexCustomNote();
      }
    }
  }

  function updateFlexCustomNote() {
    var total = getExpenseSubtotal();
    var sum = 0;
    state.people.forEach(function (p) {
      sum += parseInt(state.expenseForm.flexCustomValues[p.id], 10) || 0;
    });
    var diff = total - sum;
    if (diff === 0) {
      $('flexSummaryNote').textContent = '✓ Total cocok: ' + F.formatRupiah(sum);
      $('flexSummaryNote').className = 'text-xs font-semibold text-emerald-600 dark:text-emerald-400';
    } else if (diff > 0) {
      $('flexSummaryNote').textContent = 'Kurang ' + F.formatRupiah(diff) + ' lagi (terisi ' + F.formatRupiah(sum) + ')';
      $('flexSummaryNote').className = 'text-xs font-semibold text-rose-600 dark:text-rose-400';
    } else {
      $('flexSummaryNote').textContent = 'Kelebihan ' + F.formatRupiah(Math.abs(diff)) + ' (terisi ' + F.formatRupiah(sum) + ')';
      $('flexSummaryNote').className = 'text-xs font-semibold text-rose-600 dark:text-rose-400';
    }
  }

  function openExpenseModal(opts) {
    opts = opts || {};
    if (!state.authenticated) {
      openLoginModal();
      return;
    }

    var expense = opts.expense || null;
    var presetMenu = opts.menu || null;
    $('expenseFormError').classList.add('hidden');
    $('menuSuggestions').classList.add('hidden');
    $('saveAsMenuCheckbox').checked = false;
    $('saveMenuWarungInput').value = '';
    $('saveMenuWarungInput').classList.add('hidden');

    if (expense) {
      $('expenseModalTitle').textContent = 'Edit Item';
      $('expenseId').value = expense.id;
      $('expenseMenuId').value = expense.menu_id || '';
      $('expenseNameInput').value = expense.nama_item;
      $('expensePriceInput').value = expense.harga_satuan;
      $('expenseQtyInput').value = expense.jumlah;

      state.expenseForm.kategori = expense.kategori;
      state.expenseForm.splitMode = expense.split_mode === 'bertiga' ? 'semua' : expense.split_mode;
      state.expenseForm.personId =
        expense.split_mode === 'sendiri' && expense.shares[0]
          ? expense.shares[0].person_id
          : (state.people[0] ? state.people[0].id : null);
      state.expenseForm.flexibleType = 'custom';
      state.expenseForm.flexSelectedIds = expense.shares.map(function (s) { return s.person_id; });
      state.expenseForm.flexCustomValues = {};
      state.people.forEach(function (p) {
        var found = expense.shares.find(function (s) { return s.person_id === p.id; });
        state.expenseForm.flexCustomValues[p.id] = found ? found.nominal : 0;
      });
    } else {
      $('expenseModalTitle').textContent = 'Tambah Item';
      $('expenseId').value = '';
      $('expenseMenuId').value = presetMenu ? presetMenu.id : '';
      $('expenseNameInput').value = presetMenu ? presetMenu.nama : '';
      $('expensePriceInput').value = presetMenu ? presetMenu.harga : '';
      $('expenseQtyInput').value = 1;

      state.expenseForm.kategori = opts.kategori || (presetMenu && presetMenu.kategori) || 'Makan Siang';
      state.expenseForm.splitMode = 'semua';
      state.expenseForm.personId = state.people[0] ? state.people[0].id : null;
      state.expenseForm.flexibleType = 'equal';
      state.expenseForm.flexSelectedIds = state.people.map(function (p) { return p.id; });
      state.expenseForm.flexCustomValues = {};
      state.people.forEach(function (p) {
        state.expenseForm.flexCustomValues[p.id] = 0;
      });
    }

    renderExpenseCategoryButtons();
    updateSaveMenuVisibility();
    renderSplitControls();
    openModal('expenseModal');

    if (!expense && !presetMenu) {
      setTimeout(function () { $('expenseNameInput').focus(); }, 100);
    }
  }

  function showMenuSuggestions(query) {
    var q = query.trim().toLowerCase();
    var box = $('menuSuggestions');
    if (!q) {
      box.classList.add('hidden');
      return;
    }

    var matches = state.menus
      .filter(function (m) {
        return (
          m.aktif &&
          (m.nama.toLowerCase().indexOf(q) !== -1 ||
            (m.warung || '').toLowerCase().indexOf(q) !== -1)
        );
      })
      .slice(0, 6);

    if (matches.length === 0) {
      box.classList.add('hidden');
      return;
    }

    box.innerHTML = matches
      .map(function (m) {
        return (
          '<button type="button" data-pick-menu="' + m.id + '" class="w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 hover:bg-slate-100 dark:hover:bg-slate-700 border-b last:border-b-0 border-slate-100 dark:border-slate-700">' +
          '<div class="min-w-0">' +
          '<div class="text-xs font-semibold truncate">' + F.escapeHtml(m.nama) + '</div>' +
          (m.warung ? '<div class="text-[10px] text-slate-400 truncate">' + F.escapeHtml(m.warung) + '</div>' : '') +
          '</div>' +
          '<div class="text-xs font-bold text-brand-600 dark:text-brand-400 tabular-nums shrink-0">' + F.formatRupiah(m.harga) + '</div>' +
          '</button>'
        );
      })
      .join('');
    box.classList.remove('hidden');
  }

  // ===== MENU MODAL =====
  function openMenuModal(menu) {
    if (!state.authenticated) {
      openLoginModal();
      return;
    }
    $('menuFormError').classList.add('hidden');
    if (menu) {
      $('menuModalTitle').textContent = 'Edit Menu';
      $('menuEditId').value = menu.id;
      $('menuNameInput').value = menu.nama;
      $('menuPriceInput').value = menu.harga;
      $('menuCategoryInput').value = menu.kategori || '';
      $('menuWarungInput').value = menu.warung || '';
    } else {
      $('menuModalTitle').textContent = 'Tambah Menu';
      $('menuEditId').value = '';
      $('menuNameInput').value = '';
      $('menuPriceInput').value = '';
      $('menuCategoryInput').value = '';
      $('menuWarungInput').value = '';
    }
    openModal('menuModal');
    setTimeout(function () { $('menuNameInput').focus(); }, 100);
  }

  // ===== PEOPLE MODAL =====
  function renderPeopleInputs() {
    var canDelete = state.people.length > 1;
    $('peopleInputsContainer').innerHTML = state.people
      .map(function (p, idx) {
        return (
          '<div class="flex items-center gap-2">' +
          '<span class="text-xs font-bold text-slate-400 w-5 text-center shrink-0">' + (idx + 1) + '</span>' +
          '<input type="text" data-person-name-id="' + p.id + '" value="' + F.escapeHtml(p.nama) + '" required maxlength="100" ' +
          'class="flex-1 h-10 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-semibold outline-none focus:ring-2 focus:ring-brand-500" />' +
          (canDelete
            ? '<button type="button" data-delete-person-id="' + p.id + '" data-delete-person-name="' + F.escapeHtml(p.nama) + '" title="Hapus orang" ' +
              'class="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/50 flex items-center justify-center shrink-0 text-sm">🗑️</button>'
            : '') +
          '</div>'
        );
      })
      .join('');
  }

  function openPeopleModal() {
    if (!state.authenticated) {
      openLoginModal();
      return;
    }
    $('peopleFormError').classList.add('hidden');
    $('newPersonNameInput').value = '';
    renderPeopleInputs();
    openModal('peopleModal');
  }

  // ===== CONFIRM DELETE =====
  function openConfirm(message, callback) {
    $('confirmMessage').textContent = message;
    state.confirmCallback = callback;
    openModal('confirmModal');
  }

  // ===== EVENT BINDINGS =====
  function bindEvents() {
    $('themeToggleBtn').addEventListener('click', toggleTheme);

    // Close modals
    document.querySelectorAll('[data-close-modal]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        closeModal(btn.getAttribute('data-close-modal'));
      });
    });

    // Click backdrop to close
    ['loginModal', 'expenseModal', 'menuModal', 'peopleModal', 'confirmModal'].forEach(function (id) {
      $(id).addEventListener('click', function (e) {
        if (e.target === $(id)) closeModal(id);
      });
    });

    // Nav buttons
    document.querySelectorAll('[data-nav]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        switchView(btn.getAttribute('data-nav'));
      });
    });

    // Auth button
    $('authBtn').addEventListener('click', async function () {
      if (state.authenticated) {
        try {
          await API.logout();
          state.authenticated = false;
          updateAuthUI();
          renderCurrentView();
          showToast('Berhasil logout.');
        } catch (err) {
          showToast(err.message, true);
        }
      } else {
        openLoginModal();
      }
    });
    $('bannerLoginBtn').addEventListener('click', openLoginModal);

    // Toggle password visibility
    $('togglePasswordBtn').addEventListener('click', function () {
      var input = $('loginPasswordInput');
      input.type = input.type === 'password' ? 'text' : 'password';
    });

    // Login form submit
    $('loginForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      var pwd = $('loginPasswordInput').value;
      var btn = $('loginSubmitBtn');
      btn.disabled = true;
      $('loginError').classList.add('hidden');
      try {
        await API.login(pwd);
        state.authenticated = true;
        closeModal('loginModal');
        updateAuthUI();
        renderCurrentView();
        showToast('Login berhasil!');
      } catch (err) {
        $('loginError').textContent = err.message;
        $('loginError').classList.remove('hidden');
      } finally {
        btn.disabled = false;
      }
    });

    // Date navigation
    $('prevDayBtn').addEventListener('click', function () {
      state.selectedDate = F.shiftDate(state.selectedDate, -1);
      loadDaily();
    });
    $('nextDayBtn').addEventListener('click', function () {
      state.selectedDate = F.shiftDate(state.selectedDate, 1);
      loadDaily();
    });
    $('goTodayBtn').addEventListener('click', function () {
      state.selectedDate = state.todayJakarta;
      loadDaily();
    });
    $('datePicker').addEventListener('change', function (e) {
      if (e.target.value) {
        state.selectedDate = e.target.value;
        loadDaily();
      }
    });

    // Copy from yesterday
    $('copyYesterdayBtn').addEventListener('click', async function () {
      try {
        var res = await API.copyYesterday(state.selectedDate);
        showToast('Berhasil menyalin ' + res.copied + ' item dari kemarin.');
        loadDaily();
        loadMenus();
      } catch (err) {
        if (!handleUnauthorizedError(err)) showToast(err.message, true);
      }
    });

    // Kelola orang (tambah, ubah nama, hapus)
    $('editPeopleBtn').addEventListener('click', openPeopleModal);

    async function handleAddPerson() {
      var input = $('newPersonNameInput');
      var nama = input.value.trim();
      var errEl = $('peopleFormError');
      errEl.classList.add('hidden');
      if (!nama) {
        errEl.textContent = 'Masukkan nama orang baru terlebih dahulu.';
        errEl.classList.remove('hidden');
        input.focus();
        return;
      }
      var btn = $('addPersonBtn');
      btn.disabled = true;
      try {
        var res = await API.createPerson(nama);
        state.people = res.people;
        input.value = '';
        renderPeopleInputs();
        showToast('"' + nama + '" berhasil ditambahkan.');
        loadDaily();
        if (state.currentView === 'recap') loadRecap();
      } catch (err) {
        if (!handleUnauthorizedError(err)) {
          errEl.textContent = err.message;
          errEl.classList.remove('hidden');
        }
      } finally {
        btn.disabled = false;
      }
    }

    $('addPersonBtn').addEventListener('click', handleAddPerson);
    $('newPersonNameInput').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleAddPerson();
      }
    });

    $('peopleInputsContainer').addEventListener('click', function (e) {
      var delBtn = e.target.closest('[data-delete-person-id]');
      if (!delBtn) return;
      var pid = Number(delBtn.getAttribute('data-delete-person-id'));
      var pname = delBtn.getAttribute('data-delete-person-name');
      var errEl = $('peopleFormError');
      errEl.classList.add('hidden');
      openConfirm('Hapus "' + pname + '" dari daftar orang?', async function () {
        try {
          var res = await API.deletePerson(pid);
          state.people = res.people;
          renderPeopleInputs();
          showToast('"' + pname + '" dihapus.');
          loadDaily();
          if (state.currentView === 'recap') loadRecap();
        } catch (err) {
          if (!handleUnauthorizedError(err)) {
            errEl.textContent = err.message;
            errEl.classList.remove('hidden');
          }
        }
      });
    });

    $('peopleForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      var payload = [];
      document.querySelectorAll('[data-person-name-id]').forEach(function (inp) {
        payload.push({
          id: Number(inp.getAttribute('data-person-name-id')),
          nama: inp.value.trim()
        });
      });
      try {
        var res = await API.updatePeople(payload);
        state.people = res.people;
        closeModal('peopleModal');
        showToast('Nama berhasil diperbarui.');
        loadDaily();
        if (state.currentView === 'recap') loadRecap();
      } catch (err) {
        if (!handleUnauthorizedError(err)) {
          $('peopleFormError').textContent = err.message;
          $('peopleFormError').classList.remove('hidden');
        }
      }
    });

    // FAB Add Expense
    $('fabAddExpense').addEventListener('click', function () {
      openExpenseModal({});
    });

    // Delegated clicks on Today view
    $('view-today').addEventListener('click', function (e) {
      var addCat = e.target.closest('[data-add-cat]');
      if (addCat) {
        openExpenseModal({ kategori: addCat.getAttribute('data-add-cat') });
        return;
      }
      var quickMenu = e.target.closest('[data-quick-menu-id]');
      if (quickMenu) {
        var mid = Number(quickMenu.getAttribute('data-quick-menu-id'));
        var foundMenu = state.menus.find(function (m) { return m.id === mid; });
        if (foundMenu) openExpenseModal({ menu: foundMenu });
        return;
      }
      var editBtn = e.target.closest('[data-edit-expense]');
      if (editBtn) {
        var eid = Number(editBtn.getAttribute('data-edit-expense'));
        var foundExp = state.dailyData.expenses.find(function (x) { return x.id === eid; });
        if (foundExp) openExpenseModal({ expense: foundExp });
        return;
      }
      var delBtn = e.target.closest('[data-delete-expense]');
      if (delBtn) {
        var did = Number(delBtn.getAttribute('data-delete-expense'));
        var dname = delBtn.getAttribute('data-delete-name');
        openConfirm('Hapus "' + dname + '" dari tanggal ini?', async function () {
          try {
            await API.deleteExpense(did);
            showToast('Item dihapus.');
            loadDaily();
            loadMenus();
          } catch (err) {
            if (!handleUnauthorizedError(err)) showToast(err.message, true);
          }
        });
      }
    });

    // Expense modal interactions
    $('expenseCategoryGroup').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-exp-cat]');
      if (!btn) return;
      state.expenseForm.kategori = btn.getAttribute('data-exp-cat');
      renderExpenseCategoryButtons();
    });

    $('expenseNameInput').addEventListener('input', function () {
      // Kalau user mengetik manual, lepas ikatan menu_id sebelumnya
      $('expenseMenuId').value = '';
      showMenuSuggestions(this.value);
      updateSaveMenuVisibility();
    });

    $('menuSuggestions').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-pick-menu]');
      if (!btn) return;
      var mid = Number(btn.getAttribute('data-pick-menu'));
      var m = state.menus.find(function (x) { return x.id === mid; });
      if (!m) return;
      $('expenseMenuId').value = m.id;
      $('expenseNameInput').value = m.nama;
      $('expensePriceInput').value = m.harga;
      if (m.kategori) {
        state.expenseForm.kategori = m.kategori;
        renderExpenseCategoryButtons();
      }
      $('menuSuggestions').classList.add('hidden');
      updateSaveMenuVisibility();
      renderSplitControls();
    });

    $('expensePriceInput').addEventListener('input', renderSplitControls);
    $('expenseQtyInput').addEventListener('input', renderSplitControls);

    $('qtyMinusBtn').addEventListener('click', function () {
      var cur = parseInt($('expenseQtyInput').value, 10) || 1;
      $('expenseQtyInput').value = Math.max(1, cur - 1);
      renderSplitControls();
    });
    $('qtyPlusBtn').addEventListener('click', function () {
      var cur = parseInt($('expenseQtyInput').value, 10) || 1;
      $('expenseQtyInput').value = cur + 1;
      renderSplitControls();
    });

    $('saveAsMenuCheckbox').addEventListener('change', function () {
      $('saveMenuWarungInput').classList.toggle('hidden', !this.checked);
    });

    document.querySelectorAll('.split-mode-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.expenseForm.splitMode = btn.getAttribute('data-split');
        renderSplitControls();
      });
    });

    $('splitSendiriPanel').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-pick-person]');
      if (!btn) return;
      state.expenseForm.personId = Number(btn.getAttribute('data-pick-person'));
      renderSplitControls();
    });

    document.querySelectorAll('.flex-type-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.expenseForm.flexibleType = btn.getAttribute('data-flex-type');
        renderSplitControls();
      });
    });

    $('flexPeopleContainer').addEventListener('change', function (e) {
      var check = e.target.closest('[data-flex-check]');
      if (check) {
        var pid = Number(check.getAttribute('data-flex-check'));
        var idx = state.expenseForm.flexSelectedIds.indexOf(pid);
        if (check.checked && idx === -1) state.expenseForm.flexSelectedIds.push(pid);
        if (!check.checked && idx !== -1) state.expenseForm.flexSelectedIds.splice(idx, 1);
        renderSplitControls();
      }
    });

    $('flexPeopleContainer').addEventListener('input', function (e) {
      var inp = e.target.closest('[data-flex-custom]');
      if (inp) {
        var pid = Number(inp.getAttribute('data-flex-custom'));
        state.expenseForm.flexCustomValues[pid] = inp.value === '' ? 0 : parseInt(inp.value, 10) || 0;
        updateFlexCustomNote();
      }
    });

    // Submit Expense
    $('expenseForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      var errEl = $('expenseFormError');
      errEl.classList.add('hidden');

      var id = $('expenseId').value;
      var payload = {
        tanggal: state.selectedDate,
        kategori: state.expenseForm.kategori,
        menu_id: $('expenseMenuId').value ? Number($('expenseMenuId').value) : null,
        nama_item: $('expenseNameInput').value.trim(),
        harga_satuan: parseInt($('expensePriceInput').value, 10),
        jumlah: parseInt($('expenseQtyInput').value, 10),
        split_mode: state.expenseForm.splitMode,
        save_as_menu: $('saveAsMenuCheckbox').checked,
        warung: $('saveMenuWarungInput').value.trim()
      };

      if (payload.split_mode === 'sendiri') {
        payload.person_id = state.expenseForm.personId;
      } else if (payload.split_mode === 'fleksibel') {
        payload.flexible_type = state.expenseForm.flexibleType;
        if (payload.flexible_type === 'equal') {
          payload.person_ids = state.expenseForm.flexSelectedIds;
        } else {
          payload.shares = state.people.map(function (p) {
            return {
              person_id: p.id,
              nominal: parseInt(state.expenseForm.flexCustomValues[p.id], 10) || 0
            };
          });
        }
      }

      var btn = $('expenseSubmitBtn');
      btn.disabled = true;
      try {
        if (id) {
          await API.updateExpense(Number(id), payload);
          showToast('Item berhasil diperbarui.');
        } else {
          var res = await API.createExpense(payload);
          showToast(res.expense && res.expense.saved_menu ? 'Item & menu baru disimpan!' : 'Item ditambahkan!');
        }
        closeModal('expenseModal');
        loadDaily();
        loadMenus();
      } catch (err) {
        if (!handleUnauthorizedError(err)) {
          errEl.textContent = err.message;
          errEl.classList.remove('hidden');
        }
      } finally {
        btn.disabled = false;
      }
    });

    // Menus View
    $('addMenuBtn').addEventListener('click', function () {
      openMenuModal(null);
    });
    $('menuSearchInput').addEventListener('input', function () {
      state.menuSearch = this.value;
      renderMenus();
    });
    document.querySelectorAll('.menu-filter-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.menuFilter = btn.getAttribute('data-menu-filter');
        renderMenus();
      });
    });
    $('menusListContainer').addEventListener('click', async function (e) {
      var editBtn = e.target.closest('[data-edit-menu]');
      if (editBtn) {
        var mid = Number(editBtn.getAttribute('data-edit-menu'));
        var m = state.menus.find(function (x) { return x.id === mid; });
        if (m) openMenuModal(m);
        return;
      }
      var toggleBtn = e.target.closest('[data-toggle-menu]');
      if (toggleBtn) {
        var tid = Number(toggleBtn.getAttribute('data-toggle-menu'));
        var nextActive = toggleBtn.getAttribute('data-next-active') === 'true';
        try {
          await API.toggleMenuActive(tid, nextActive);
          showToast(nextActive ? 'Menu diaktifkan.' : 'Menu dinonaktifkan.');
          loadMenus();
        } catch (err) {
          if (!handleUnauthorizedError(err)) showToast(err.message, true);
        }
      }
    });

    $('menuForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      var errEl = $('menuFormError');
      errEl.classList.add('hidden');
      var id = $('menuEditId').value;
      var payload = {
        nama: $('menuNameInput').value.trim(),
        harga: parseInt($('menuPriceInput').value, 10),
        kategori: $('menuCategoryInput').value,
        warung: $('menuWarungInput').value.trim(),
        aktif: true
      };
      var btn = $('menuSubmitBtn');
      btn.disabled = true;
      try {
        if (id) {
          var existing = state.menus.find(function (x) { return x.id === Number(id); });
          payload.aktif = existing ? existing.aktif : true;
          await API.updateMenu(Number(id), payload);
          showToast('Menu berhasil diperbarui.');
        } else {
          await API.createMenu(payload);
          showToast('Menu baru ditambahkan.');
        }
        closeModal('menuModal');
        loadMenus();
      } catch (err) {
        if (!handleUnauthorizedError(err)) {
          errEl.textContent = err.message;
          errEl.classList.remove('hidden');
        }
      } finally {
        btn.disabled = false;
      }
    });

    // Recap jump to date
    $('recapDailyContainer').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-jump-date]');
      if (!btn) return;
      state.selectedDate = btn.getAttribute('data-jump-date');
      switchView('today');
    });

    // Confirm delete
    $('confirmDeleteBtn').addEventListener('click', async function () {
      var cb = state.confirmCallback;
      state.confirmCallback = null;
      closeModal('confirmModal');
      if (cb) await cb();
    });
  }

  // ===== INIT =====
  async function init() {
    updateThemeIcon();
    bindEvents();
    switchView('today');

    try {
      var authRes = await API.getAuthStatus();
      state.authenticated = Boolean(authRes.authenticated);
      updateAuthUI();
    } catch (e) {}

    await loadMenus();
    renderDaily();
  }

  init();
})();
