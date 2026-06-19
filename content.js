(function () {
  'use strict';

  /* ───────────────────────────────────────────────────────────
     State
     ─────────────────────────────────────────────────────────── */
  var currentCarData = null;
  var currentMode = 'car';        // 'car' | 'lists'
  var panel = null;
  var bodyEl = null;
  var titleEl = null;
  var toggleBtn = null;
  var lastUrl = location.href;
  var LIST_STORAGE_KEY = 'at_copier_lists';
  var runningCostsObserver = null;

  /* ───────────────────────────────────────────────────────────
     Storage helpers (browser.storage.local)
     ─────────────────────────────────────────────────────────── */
  function storageGet(keys) {
    return browser.storage.local.get(keys);
  }

  function storageSet(items) {
    return browser.storage.local.set(items);
  }

  function getLists() {
    return storageGet(LIST_STORAGE_KEY).then(function (result) {
      var lists = result[LIST_STORAGE_KEY];
      if (!lists || typeof lists !== 'object') return {};
      return lists;
    });
  }

  function saveLists(lists) {
    var data = {};
    data[LIST_STORAGE_KEY] = lists;
    return storageSet(data);
  }

  /* ───────────────────────────────────────────────────────────
     Data extraction
     ─────────────────────────────────────────────────────────── */
  function extractCarData() {
    var data = {};

    function getText(sel) {
      var el = document.querySelector(sel);
      return el ? el.textContent.trim().replace(/\s+/g, ' ') : '';
    }

    function getSpecValue(gui) {
      var svg = document.querySelector('svg[data-gui="' + gui + '"]');
      if (!svg) return '';
      var container = svg.parentNode.parentNode;
      if (!container) return '';
      var ps = container.querySelectorAll('p');
      if (ps.length >= 2) {
        return ps[ps.length - 1].textContent.trim().replace(/\s+/g, ' ');
      }
      return '';
    }

    data.title = getText('h1');

    var h1 = document.querySelector('h1');
    if (h1 && h1.nextElementSibling) {
      data.variant = h1.nextElementSibling.textContent.trim().replace(/\s+/g, ' ');
    }

    data.price = getText('[data-testid="advert-price"]');

    data.mileage       = getSpecValue('atds-icon-mileage');
    data.registration  = getSpecValue('atds-icon-registration');
    data.fuelType      = getSpecValue('atds-icon-fuel-type');
    data.bodyType      = getSpecValue('atds-icon-body-type');
    data.engine        = getSpecValue('atds-icon-engine');
    data.gearbox       = getSpecValue('atds-icon-gearbox');
    data.doors         = getSpecValue('atds-icon-doors');
    data.seats         = getSpecValue('atds-icon-seats');
    data.emissionClass = getSpecValue('atds-icon-emission-class');
    data.colour        = getSpecValue('atds-icon-body-colour');
    data.warranty      = getSpecValue('atds-icon-warranty');
    data.co2Emissions  = getSpecValue('atds-icon-co\u2082-emissions');
    data.insuranceGroup = getSpecValue('atds-icon-insurance-group');
    data.taxPerYear    = getSpecValue('atds-icon-tax-per-year');

    var descBtn = document.querySelector('[data-testid="description-signpost"]');
    if (descBtn && descBtn.previousElementSibling && descBtn.previousElementSibling.tagName === 'P') {
      data.description = descBtn.previousElementSibling.textContent.trim().replace(/\s+/g, ' ');
    }
    if (!data.description) {
      var paras = document.querySelectorAll('p.ppa-enabled');
      for (var i = 0; i < paras.length; i++) {
        var t = paras[i].textContent.trim();
        if (t.length > 200 && !t.startsWith('\u00a3')) {
          data.description = t.replace(/\s+/g, ' ');
          break;
        }
      }
    }

    var yearMatch = (data.title || '').match(/\b(19|20)\d{2}\b/);
    data.year = yearMatch ? yearMatch[0] : '';

    var plateMatch = document.body.innerText.match(/\b[A-Z]{2}\d{2}\s?[A-Z]{3}\b/);
    if (plateMatch) {
      data.numberPlate = plateMatch[0];
    }

    data.location = getText('[data-testid="seller-location"]')
      || getText('[class*="seller-location"]')
      || getText('[class*="sellerLocation"]');

    data.url = location.href;

    return data;
  }

  /* ───────────────────────────────────────────────────────────
     Text / HTML builders
     ─────────────────────────────────────────────────────────── */
  var LABEL_ORDER = [
    ['title',         'Car'],
    ['variant',       'Variant'],
    ['price',         'Price'],
    ['registration',  'Registration'],
    ['year',          'Year'],
    ['mileage',       'Mileage'],
    ['fuelType',      'Fuel type'],
    ['bodyType',      'Body type'],
    ['engine',        'Engine'],
    ['gearbox',       'Gearbox'],
    ['doors',         'Doors'],
    ['seats',         'Seats'],
    ['colour',        'Colour'],
    ['emissionClass', 'Emission class'],
    ['co2Emissions',  'CO\u2082 emissions'],
    ['insuranceGroup','Insurance group'],
    ['taxPerYear',    'Tax per year'],
    ['warranty',      'Warranty'],
    ['numberPlate',   'Number plate'],
    ['location',      'Location'],
  ];

  function buildCarText(data) {
    var lines = [];
    for (var i = 0; i < LABEL_ORDER.length; i++) {
      var key = LABEL_ORDER[i][0];
      var label = LABEL_ORDER[i][1];
      if (data[key]) lines.push(label + ': ' + data[key]);
    }
    if (data.description) {
      lines.push('Description: ' + data.description);
    }
    if (data.url) {
      lines.push('URL: ' + data.url);
    }
    return lines.join('\n');
  }

  function buildListCopyText(listName, cars) {
    var lines = [];
    lines.push('--- ' + listName + ' ---');
    lines.push('');
    for (var i = 0; i < cars.length; i++) {
      lines.push((i + 1) + '. ' + (cars[i].title || 'Unknown'));
      lines.push('   Price: ' + (cars[i].price || 'N/A'));
      if (cars[i].variant) lines.push('   Variant: ' + cars[i].variant);
      if (cars[i].registration) lines.push('   Registration: ' + cars[i].registration);
      if (cars[i].year) lines.push('   Year: ' + cars[i].year);
      if (cars[i].mileage) lines.push('   Mileage: ' + cars[i].mileage);
      if (cars[i].fuelType) lines.push('   Fuel type: ' + cars[i].fuelType);
      if (cars[i].bodyType) lines.push('   Body type: ' + cars[i].bodyType);
      if (cars[i].engine) lines.push('   Engine: ' + cars[i].engine);
      if (cars[i].gearbox) lines.push('   Gearbox: ' + cars[i].gearbox);
      if (cars[i].doors) lines.push('   Doors: ' + cars[i].doors);
      if (cars[i].seats) lines.push('   Seats: ' + cars[i].seats);
      if (cars[i].colour) lines.push('   Colour: ' + cars[i].colour);
      if (cars[i].emissionClass) lines.push('   Emission class: ' + cars[i].emissionClass);
      if (cars[i].co2Emissions) lines.push('   CO\u2082 emissions: ' + cars[i].co2Emissions);
      if (cars[i].insuranceGroup) lines.push('   Insurance group: ' + cars[i].insuranceGroup);
      if (cars[i].taxPerYear) lines.push('   Tax per year: ' + cars[i].taxPerYear);
      if (cars[i].warranty) lines.push('   Warranty: ' + cars[i].warranty);
      if (cars[i].numberPlate) lines.push('   Number plate: ' + cars[i].numberPlate);
      if (cars[i].location) lines.push('   Location: ' + cars[i].location);
      if (cars[i].description) lines.push('   Description: ' + cars[i].description);
      if (cars[i].url) lines.push('   URL: ' + cars[i].url);
      lines.push('');
    }
    return lines.join('\n');
  }

  function buildCarSummaryHTML(data) {
    var html = '<table class="at-summary-table">';
    for (var i = 0; i < LABEL_ORDER.length; i++) {
      var key = LABEL_ORDER[i][0];
      var label = LABEL_ORDER[i][1];
      if (data[key]) {
        html += '<tr data-key="' + key + '"><th>' + label + '</th><td>' + esc(data[key]) + '</td></tr>';
      } else {
        // Always emit rows that may be lazy-loaded later (running costs)
        if (key === 'co2Emissions' || key === 'insuranceGroup' || key === 'taxPerYear') {
          html += '<tr data-key="' + key + '" style="display:none"><th>' + label + '</th><td></td></tr>';
        }
      }
    }
    html += '</table>';
    if (data.description) {
      html += '<div class="at-desc-label">Description</div>';
      html += '<div class="at-desc-text">' + esc(data.description) + '</div>';
    }
    return html;
  }

  function esc(str) {
    var div = document.createElement('div');
    div.appendChild(document.createTextNode(str));
    return div.innerHTML;
  }

  /* ───────────────────────────────────────────────────────────
     Copy to clipboard
     ─────────────────────────────────────────────────────────── */
  function copyText(text, btn) {
    navigator.clipboard.writeText(text).then(function () {
      flashBtn(btn);
    }).catch(function () {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      flashBtn(btn);
    });
  }

  function flashBtn(btn) {
    // Guard against fake button objects used by copyList/copyAllLists
    if (!btn || !btn.classList || !btn.classList.add) return;
    var orig = btn.textContent;
    btn.textContent = '\u2713 Copied!';
    btn.classList.add('at-copied');
    setTimeout(function () {
      btn.textContent = orig;
      btn.classList.remove('at-copied');
    }, 2000);
  }

  /* ───────────────────────────────────────────────────────────
     List operations
     ─────────────────────────────────────────────────────────── */
  function addCarToList(listName) {
    if (!currentCarData || !currentCarData.title) {
      alert('No car data to save.');
      return Promise.reject();
    }
    return getLists().then(function (lists) {
      if (!lists[listName]) lists[listName] = [];
      var exists = lists[listName].some(function (c) {
        return c.title === currentCarData.title && c.price === currentCarData.price;
      });
      if (exists) {
        showToast('Already in "' + listName + '"');
        return;
      }
      lists[listName].push(currentCarData);
      return saveLists(lists).then(function () {
        showToast('Added to "' + listName + '"');
        // refresh the add-to-list dropdown
        if (currentMode === 'car') renderCarView();
      });
    });
  }

  function deleteList(listName) {
    if (!confirm('Delete list "' + listName + '" and all its cars?')) return;
    getLists().then(function (lists) {
      delete lists[listName];
      return saveLists(lists);
    }).then(function () {
      showToast('Deleted "' + listName + '"');
      renderListsView();
    });
  }

  function renameList(oldName) {
    var newName = prompt('Rename "' + oldName + '" to:', oldName);
    if (!newName || newName === oldName) return;
    newName = newName.trim();
    if (!newName) return;
    getLists().then(function (lists) {
      if (lists[newName]) {
        alert('A list named "' + newName + '" already exists.');
        return;
      }
      lists[newName] = lists[oldName];
      delete lists[oldName];
      return saveLists(lists);
    }).then(function () {
      showToast('Renamed to "' + newName + '"');
      renderListsView();
    });
  }

  function copyList(listName) {
    getLists().then(function (lists) {
      var cars = lists[listName] || [];
      if (cars.length === 0) {
        showToast('No cars in "' + listName + '"');
        return;
      }
      var text = buildListCopyText(listName, cars);
      copyText(text, { textContent: '', classList: { add: function(){} } });
      showToast('Copied ' + cars.length + ' car(s) from "' + listName + '"');
    });
  }

  function removeCarFromList(listName, index) {
    getLists().then(function (lists) {
      if (lists[listName]) {
        lists[listName].splice(index, 1);
        if (lists[listName].length === 0) {
          delete lists[listName];
        }
        return saveLists(lists);
      }
    }).then(function () {
      // if we're viewing the list details, refresh
      renderListsView();
    });
  }

  function showToast(msg) {
    var toast = document.getElementById('at-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'at-toast';
      toast.className = 'at-toast';
      document.body.appendChild(toast);
    }
    toast.textContent = msg;
    toast.classList.add('at-toast-show');
    clearTimeout(toast._timeout);
    toast._timeout = setTimeout(function () {
      toast.classList.remove('at-toast-show');
    }, 2000);
  }

  /* ───────────────────────────────────────────────────────────
     Render views
     ─────────────────────────────────────────────────────────── */
  function renderCarView() {
    currentMode = 'car';
    updateHeaderForMode();

    if (!currentCarData || !currentCarData.title) {
      bodyEl.innerHTML = '<div class="at-empty">No car details found.<br>Make sure you are on an Autotrader car listing page.</div>';
      return;
    }

    var html = '';
    html += buildCarSummaryHTML(currentCarData);

    // Copy button
    html += '<button class="at-copy-btn" id="at-copy-btn">COPY ALL DETAILS</button>';

    // Add-to-list section
    html += '<div class="at-addlist-section">';
    html += '<div class="at-addlist-label">Quick add to list</div>';
    html += '<div class="at-addlist-chips" id="at-addlist-chips">';
    html += '<span class="at-chips-loading">Loading lists\u2026</span>';
    html += '</div>';
    html += '<div class="at-addlist-new-row">';
    html += '<input class="at-input" id="at-new-list-name" type="text" placeholder="Or create a new list\u2026" maxlength="40">';
    html += '<button class="at-addlist-btn" id="at-addlist-btn" title="Create list and add car">+</button>';
    html += '</div>';
    html += '</div>';

    bodyEl.innerHTML = html;

    // Wire up copy button
    document.getElementById('at-copy-btn').addEventListener('click', function () {
      copyText(buildCarText(currentCarData), this);
    });

    // Wire up new-list creation
    function doAddToNewList() {
      var inputEl = document.getElementById('at-new-list-name');
      var listName = inputEl.value.trim();
      if (!listName) {
        showToast('Type a list name first');
        return;
      }
      addCarToList(listName).then(function () {
        inputEl.value = '';
      });
    }

    document.getElementById('at-addlist-btn').addEventListener('click', doAddToNewList);
    document.getElementById('at-new-list-name').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') doAddToNewList();
    });

    // Load chip buttons asynchronously
    getLists().then(function (lists) {
      if (currentMode !== 'car') return;

      var listNames = Object.keys(lists).sort(function (a, b) {
        return a.toLowerCase().localeCompare(b.toLowerCase());
      });

      var chipsContainer = document.getElementById('at-addlist-chips');
      if (!chipsContainer) return;

      if (listNames.length === 0) {
        chipsContainer.innerHTML = '<span class="at-chips-empty">No lists. Create one above.</span>';
        return;
      }

      var chipColors = ['#cba6f7', '#89b4fa', '#a6e3a1', '#f5c2e7', '#fab387', '#94e2d5', '#89dceb', '#f2cdcd'];
      chipsContainer.innerHTML = '';
      for (var i = 0; i < listNames.length; i++) {
        var name = listNames[i];
        var color = chipColors[i % chipColors.length];
        var chip = document.createElement('button');
        chip.className = 'at-chip';
        chip.textContent = name + ' (' + lists[name].length + ')';
        chip.title = 'Click to add car to "' + name + '"';
        chip.style.setProperty('--chip-color', color);
        chip.addEventListener('click', function (listName) {
          return function () {
            addCarToList(listName);
          };
        }(name));
        chipsContainer.appendChild(chip);
      }
    });
  }

  function renderListsView() {
    currentMode = 'lists';
    updateHeaderForMode();

    getLists().then(function (lists) {
      // User might have switched back to car view while fetching
      if (currentMode !== 'lists') return;

      var listNames = Object.keys(lists).sort(function (a, b) {
        return a.toLowerCase().localeCompare(b.toLowerCase());
      });

      var html = '';

      if (listNames.length === 0) {
        html += '<div class="at-list-empty">';
        html += '<div class="at-list-empty-icon">\u{1F4CB}</div>';
        html += '<p>No lists yet.</p>';
        html += '<p class="at-list-empty-hint">Go to a car listing and click "Add to list" to start collecting.</p>';
        html += '</div>';
      } else {
        html += '<div class="at-lists-header">';
        html += '<span>' + listNames.length + ' list' + (listNames.length !== 1 ? 's' : '') + '</span>';
        html += '<button class="at-btn-small" id="at-copy-all-lists">Copy ALL lists</button>';
        html += '</div>';

        for (var i = 0; i < listNames.length; i++) {
          var name = listNames[i];
          var cars = lists[name];

          html += '<div class="at-list-card" data-list="' + esc(name) + '">';
          html += '<div class="at-list-card-header" tabindex="0">';
          html += '<span class="at-list-card-expand">\u25B6</span>';
          html += '<span class="at-list-card-name" title="' + esc(name) + '">' + esc(name) + '</span>';
          html += '<span class="at-list-card-count">' + cars.length + '</span>';
          html += '<div class="at-list-card-actions">';
          html += '<button class="at-btn-icon at-btn-copy-list" title="Copy all cars from this list" data-action="copy" data-list="' + esc(name) + '">\u{1F4CB}</button>';
          html += '<button class="at-btn-icon at-btn-rename-list" title="Rename this list" data-action="rename" data-list="' + esc(name) + '">\u270E</button>';
          html += '<button class="at-btn-icon at-btn-delete-list" title="Delete this list" data-action="delete" data-list="' + esc(name) + '">\u2715</button>';
          html += '</div>';
          html += '</div>';

          // Car list (hidden by default, animated open)
          html += '<div class="at-list-card-cars" style="max-height:0;overflow:hidden;transition:max-height 0.25s ease">';
          for (var j = 0; j < cars.length; j++) {
            var car = cars[j];
            html += '<div class="at-list-car-item">';
            html += '<span class="at-list-car-index">' + (j + 1) + '.</span>';
            html += '<div class="at-list-car-info">';
            html += '<span class="at-list-car-name">' + esc(car.title || 'Unknown') + '</span>';
            html += '<span class="at-list-car-meta">' + esc(car.year || '') + ' &middot; ' + esc(car.price || '') + ' &middot; ' + esc(car.mileage || '') + '</span>';
            html += '</div>';
            html += '<button class="at-btn-icon at-btn-remove-car" data-action="remove-car" data-list="' + esc(name) + '" data-index="' + j + '" title="Remove from list">\u2715</button>';
            html += '</div>';
          }
          html += '</div>';
          html += '</div>';
        }
      }

      bodyEl.innerHTML = html;

      // Wire up buttons
      // Expand/collapse — clicking the card header toggles it
      bodyEl.querySelectorAll('.at-list-card-header').forEach(function (header) {
        header.addEventListener('click', function (e) {
          // Don't toggle when clicking action buttons
          if (e.target.closest('button')) return;
          var card = this.closest('.at-list-card');
          var carsDiv = card.querySelector('.at-list-card-cars');
          var arrow = card.querySelector('.at-list-card-expand');
          var isOpen = carsDiv.style.maxHeight !== '0px' && carsDiv.style.maxHeight !== '';
          if (isOpen) {
            carsDiv.style.maxHeight = '0px';
            arrow.textContent = '\u25B6';
            arrow.style.transform = '';
          } else {
            carsDiv.style.maxHeight = carsDiv.scrollHeight + 'px';
            arrow.textContent = '\u25BC';
            arrow.style.transform = 'rotate(0deg)';
          }
        });
      });

      // Copy list
      bodyEl.querySelectorAll('[data-action="copy"]').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          copyList(this.getAttribute('data-list'));
        });
      });

      // Rename list
      bodyEl.querySelectorAll('[data-action="rename"]').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          renameList(this.getAttribute('data-list'));
        });
      });

      // Delete list
      bodyEl.querySelectorAll('[data-action="delete"]').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          deleteList(this.getAttribute('data-list'));
        });
      });

      // Remove car from list
      bodyEl.querySelectorAll('[data-action="remove-car"]').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          var listName = this.getAttribute('data-list');
          var index = parseInt(this.getAttribute('data-index'), 10);
          removeCarFromList(listName, index);
        });
      });

      // Copy ALL lists
      var copyAllBtn = document.getElementById('at-copy-all-lists');
      if (copyAllBtn) {
        copyAllBtn.addEventListener('click', function () {
          getLists().then(function (lists) {
            var allNames = Object.keys(lists).sort(function (a, b) {
              return a.toLowerCase().localeCompare(b.toLowerCase());
            });
            var allText = '';
            for (var k = 0; k < allNames.length; k++) {
              allText += buildListCopyText(allNames[k], lists[allNames[k]]);
              if (k < allNames.length - 1) allText += '\n\n';
            }
            if (!allText.trim()) {
              showToast('No cars to copy');
              return;
            }
            copyText(allText, { textContent: '', classList: { add: function(){} } });
            showToast('Copied all lists!');
          });
        });
      }
    });
  }

  function updateHeaderForMode() {
    if (currentMode === 'car') {
      titleEl.textContent = (currentCarData && currentCarData.title) || 'Car Details';
      document.getElementById('at-lists-btn').textContent = 'My Lists';
    } else {
      titleEl.textContent = 'My Lists';
      document.getElementById('at-lists-btn').textContent = 'Car Details';
    }
  }

  /* ───────────────────────────────────────────────────────────
     Build panel (once)
     ─────────────────────────────────────────────────────────── */
  function buildPanel() {
    if (document.getElementById('at-copier-panel')) return;

    panel = document.createElement('div');
    panel.id = 'at-copier-panel';
    panel.className = 'at-copier-panel at-copier-expanded';

    // Header
    var header = document.createElement('div');
    header.className = 'at-copier-header';

    titleEl = document.createElement('span');
    titleEl.className = 'at-copier-title';

    var listsBtn = document.createElement('button');
    listsBtn.id = 'at-lists-btn';
    listsBtn.className = 'at-lists-btn';
    listsBtn.textContent = 'My Lists';
    listsBtn.addEventListener('click', function () {
      if (currentMode === 'car') {
        renderListsView();
      } else {
        renderCarView();
      }
    });

    toggleBtn = document.createElement('button');
    toggleBtn.className = 'at-copier-toggle';
    toggleBtn.textContent = '\u25C0';
    toggleBtn.title = 'Toggle panel';
    toggleBtn.addEventListener('click', function () {
      panel.classList.toggle('at-copier-expanded');
      panel.classList.toggle('at-copier-collapsed');
      toggleBtn.textContent = panel.classList.contains('at-copier-expanded') ? '\u25C0' : '\u25B6';
    });

    header.appendChild(titleEl);
    header.appendChild(listsBtn);
    header.appendChild(toggleBtn);

    // Body
    bodyEl = document.createElement('div');
    bodyEl.className = 'at-copier-body';

    // Footer credit
    var footer = document.createElement('div');
    footer.className = 'at-copier-footer';
    footer.textContent = 'made by indigo.spot';

    panel.appendChild(header);
    panel.appendChild(bodyEl);
    panel.appendChild(footer);
    document.body.appendChild(panel);
  }

  /* ───────────────────────────────────────────────────────────
     SPA navigation support
     ─────────────────────────────────────────────────────────── */
  var _navCheckTimer = null;

  function onPossibleNav() {
    clearTimeout(_navCheckTimer);
    _navCheckTimer = setTimeout(checkForNewCar, 400);
  }

  function checkForNewCar() {
    var newUrl = location.href;
    if (newUrl === lastUrl) return;
    lastUrl = newUrl;

    // Not on a car-details page? ignore
    if (newUrl.indexOf('/car-details/') === -1) return;

    // Poll until h1 changes (SPA might still be rendering)
    var oldTitle = currentCarData ? currentCarData.title : '';
    var attempts = 0;

    function tryExtract() {
      var h1 = document.querySelector('h1');
      var newTitle = h1 ? h1.textContent.trim().replace(/\s+/g, ' ') : '';

      if (newTitle && newTitle !== oldTitle) {
        // New car loaded
        currentCarData = extractCarData();
        currentMode = 'car';
        renderCarView();
        startRunningCostsWatcher();
      } else if (attempts < 30) {
        attempts++;
        setTimeout(tryExtract, 300);
      }
      // If we time out, just leave old data — user can refresh
    }

    tryExtract();
  }

  function installNavHooks() {
    var _pushState = history.pushState;
    history.pushState = function () {
      _pushState.apply(this, arguments);
      onPossibleNav();
    };

    var _replaceState = history.replaceState;
    history.replaceState = function () {
      _replaceState.apply(this, arguments);
      onPossibleNav();
    };

    window.addEventListener('popstate', function () {
      onPossibleNav();
    });
  }

  /* ───────────────────────────────────────────────────────────
     Lazy running-costs watcher
     ─────────────────────────────────────────────────────────── */
  var RC_FIELDS = [
    { key: 'co2Emissions',   gui: 'atds-icon-co\u2082-emissions' },
    { key: 'insuranceGroup', gui: 'atds-icon-insurance-group' },
    { key: 'taxPerYear',     gui: 'atds-icon-tax-per-year' },
  ];

  function startRunningCostsWatcher() {
    stopRunningCostsWatcher();

    // Quick check: already in DOM?
    var section = document.querySelector('[data-testid="running-costs"]');
    if (section && section.querySelector('svg[data-gui]')) {
      extractAndPatchRunningCosts();
      return;
    }

    // MutationObserver on body subtree — lightweight filter in callback
    runningCostsObserver = new MutationObserver(function (mutations) {
      for (var i = 0; i < mutations.length; i++) {
        var added = mutations[i].addedNodes;
        for (var j = 0; j < added.length; j++) {
          var node = added[j];
          if (node.nodeType !== 1) continue; // skip text nodes
          // Check if this node is or contains the running-costs section
          if (node.matches && node.matches('[data-testid="running-costs"]')) {
            extractAndPatchRunningCosts();
            return;
          }
          if (node.querySelector && node.querySelector('[data-testid="running-costs"]')) {
            extractAndPatchRunningCosts();
            return;
          }
          // Also directly check for our SVGs as a faster path
          for (var k = 0; k < RC_FIELDS.length; k++) {
            if (node.querySelector && node.querySelector('svg[data-gui="' + RC_FIELDS[k].gui + '"]')) {
              extractAndPatchRunningCosts();
              return;
            }
          }
        }
      }
    });

    runningCostsObserver.observe(document.body, { childList: true, subtree: true });
  }

  function stopRunningCostsWatcher() {
    if (runningCostsObserver) {
      runningCostsObserver.disconnect();
      runningCostsObserver = null;
    }
  }

  function extractAndPatchRunningCosts() {
    stopRunningCostsWatcher();

    // Re-extract just the 3 running-cost fields using existing getSpecValue logic
    var container = document.querySelector('[data-testid="running-costs"]') || document.body;

    function getSpecInContainer(gui) {
      var svg = container.querySelector('svg[data-gui="' + gui + '"]');
      if (!svg) return '';
      var wrapper = svg.parentNode.parentNode;
      if (!wrapper) return '';
      var ps = wrapper.querySelectorAll('p');
      if (ps.length >= 2) {
        return ps[ps.length - 1].textContent.trim().replace(/\s+/g, ' ');
      }
      return '';
    }

    var updated = false;
    for (var i = 0; i < RC_FIELDS.length; i++) {
      var field = RC_FIELDS[i];
      var val = getSpecInContainer(field.gui);
      if (val && currentCarData) {
        currentCarData[field.key] = val;
        updated = true;
      }
    }

    if (updated && currentMode === 'car') {
      patchPanelRunningCosts();
    }
  }

  function patchPanelRunningCosts() {
    if (!bodyEl) return;
    for (var i = 0; i < RC_FIELDS.length; i++) {
      var field = RC_FIELDS[i];
      var row = bodyEl.querySelector('tr[data-key="' + field.key + '"]');
      if (!row) continue;
      var td = row.querySelector('td');
      var val = currentCarData && currentCarData[field.key];
      if (val) {
        td.textContent = val;
        row.style.display = '';
      }
    }
  }

  /* ───────────────────────────────────────────────────────────
     Init
     ─────────────────────────────────────────────────────────── */
  function init() {
    // Only activate on car-details pages or if we already have lists data
    var isCarPage = location.href.indexOf('/car-details/') !== -1;
    if (!isCarPage) return;

    buildPanel();
    currentCarData = extractCarData();
    renderCarView();
    installNavHooks();

    // Watch for lazy-loaded running costs section
    startRunningCostsWatcher();

    // Fallback timed retries (in case observer misses a synchronous paint)
    setTimeout(function () {
      if (currentMode === 'car') extractAndPatchRunningCosts();
    }, 3000);
    setTimeout(function () {
      if (currentMode === 'car') extractAndPatchRunningCosts();
    }, 6000);
  }

  // Run a bit after idle to let Autotrader's React finish rendering
  setTimeout(init, 800);
})();
