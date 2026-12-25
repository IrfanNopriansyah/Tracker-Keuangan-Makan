(function (window) {
  'use strict';

  async function request(url, options) {
    var opts = Object.assign(
      {
        credentials: 'same-origin',
        headers: {
          'Accept': 'application/json'
        }
      },
      options || {}
    );

    if (opts.body && typeof opts.body === 'object') {
      opts.headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers);
      opts.body = JSON.stringify(opts.body);
    }

    var response = await fetch(url, opts);
    var data = {};
    try {
      data = await response.json();
    } catch (err) {
      data = {};
    }

    if (!response.ok) {
      var error = new Error(data.error || ('Permintaan gagal (' + response.status + ')'));
      error.status = response.status;
      error.data = data;
      throw error;
    }

    return data;
  }

  window.MakanAPI = {
    getAuthStatus: function () {
      return request('/api/auth/status');
    },
    login: function (password) {
      return request('/api/auth/login', {
        method: 'POST',
        body: { password: password }
      });
    },
    logout: function () {
      return request('/api/auth/logout', { method: 'POST' });
    },
    getPeople: function () {
      return request('/api/people');
    },
    createPerson: function (nama) {
      return request('/api/people', {
        method: 'POST',
        body: { nama: nama }
      });
    },
    updatePeople: function (people) {
      return request('/api/people', {
        method: 'PUT',
        body: { people: people }
      });
    },
    deletePerson: function (id) {
      return request('/api/people/' + id, {
        method: 'DELETE'
      });
    },
    getMenus: function (params) {
      var qs = new URLSearchParams(params || {}).toString();
      return request('/api/menus' + (qs ? '?' + qs : ''));
    },
    createMenu: function (payload) {
      return request('/api/menus', {
        method: 'POST',
        body: payload
      });
    },
    updateMenu: function (id, payload) {
      return request('/api/menus/' + id, {
        method: 'PUT',
        body: payload
      });
    },
    toggleMenuActive: function (id, aktif) {
      return request('/api/menus/' + id, {
        method: 'PATCH',
        body: { aktif: aktif }
      });
    },
    getExpenses: function (tanggal) {
      return request('/api/expenses?tanggal=' + encodeURIComponent(tanggal));
    },
    createExpense: function (payload) {
      return request('/api/expenses', {
        method: 'POST',
        body: payload
      });
    },
    updateExpense: function (id, payload) {
      return request('/api/expenses/' + id, {
        method: 'PUT',
        body: payload
      });
    },
    deleteExpense: function (id) {
      return request('/api/expenses/' + id, {
        method: 'DELETE'
      });
    },
    copyYesterday: function (tanggal) {
      return request('/api/expenses/copy-yesterday', {
        method: 'POST',
        body: { tanggal: tanggal }
      });
    },
    getRecap: function () {
      return request('/api/recap');
    }
  };
})(window);
