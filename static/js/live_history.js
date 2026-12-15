/**
 * Live assignment surroundings: prominent result with clipboard status and a
 * short history of the last assignments made on this PC (localStorage only).
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'radimo.live.history';
  const MAX_ENTRIES = 5;
  const historySettings = document.getElementById('liveHistory')?.dataset;
  const [resetHour, resetMinute] = (historySettings?.resetTime || '07:30').split(':').map(Number);
  const workdayClock = new Intl.DateTimeFormat('en-GB', {
    timeZone: historySettings?.timezone || 'Europe/Berlin',
    year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', hourCycle: 'h23',
  });
  let visibleWorkday;

  function workdayAt(timestamp) {
    const parts = Object.fromEntries(workdayClock.formatToParts(timestamp)
      .filter(part => part.type !== 'literal')
      .map(part => [part.type, Number(part.value)]));
    const beforeReset = parts.hour * 60 + parts.minute < resetHour * 60 + resetMinute;
    return Date.UTC(parts.year, parts.month - 1, parts.day - Number(beforeReset));
  }

  function t(text) {
    return window.RadimoI18n?.t ? window.RadimoI18n.t(text) : text;
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text == null ? '' : String(text);
    return div.innerHTML.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // Some stored demo results already contain the same personnel ID twice.
  function displayPerson(person) {
    return String(person || '').replace(/(\([^()]+\))(?:\s+\1)+$/, '$1');
  }

  function abbreviationOf(person) {
    const match = String(person || '').match(/\(([^)]+)\)\s*$/) || String(person || '').match(/\(([^)]+)\)/);
    return match ? match[1] : '';
  }

  function load(workday) {
    try {
      const entries = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      if (!Array.isArray(entries)) return [];
      const current = entries.filter(entry => Number.isFinite(entry?.createdAt)
        && workdayAt(entry.createdAt) === workday);
      if (current.length !== entries.length) save(current);
      return current.map(entry => ({ ...entry, person: displayPerson(entry.person) }));
    } catch (error) {
      return [];
    }
  }

  function save(entries) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_ENTRIES)));
    } catch (error) {
      // Private mode or quota: history is optional.
    }
  }

  async function copy(text) {
    if (!text) return false;
    return window.RadimoClipboard.copy(text);
  }

  function render() {
    const container = document.getElementById('liveHistory');
    if (!container) return;
    visibleWorkday = workdayAt(Date.now());
    const entries = load(visibleWorkday);
    if (!entries.length) {
      document.getElementById('historyCopyStatus')?.remove();
      container.innerHTML = `<div class="live-history__empty">${escapeHtml(t('No assignments on this PC yet.'))}</div>`;
      return;
    }
    container.innerHTML = entries.map((entry, index) => `
      <div class="live-history__row">
        <span class="live-history__time">${escapeHtml(entry.time)}</span>
        <span class="live-history__context">${escapeHtml(entry.context)}</span>
        <span class="live-history__person" title="${escapeHtml(entry.person)}">${escapeHtml(entry.person)}</span>
        ${entry.abbreviation ? `<button type="button" class="live-history__copy" data-history-copy="${index}" data-history-code="${escapeHtml(entry.abbreviation)}" title="${escapeHtml(t('Copy abbreviation'))}">${escapeHtml(entry.abbreviation)} <span aria-hidden="true">⧉</span></button>` : '<span></span>'}
      </div>`).join('');
  }

  let copySequence = 0;

  async function copyWithStatus(abbreviation) {
    const sequence = ++copySequence;
    const ok = await copy(abbreviation);
    if (sequence === copySequence) setCopyStatus(ok, abbreviation);
    return ok;
  }

  function setCopyStatus(ok, abbreviation) {
    let status = document.getElementById('liveCopyStatus');
    const historyStatus = document.getElementById('historyCopyStatus');
    if (status) {
      historyStatus?.remove();
    } else {
      status = historyStatus || document.createElement('span');
      status.id = 'historyCopyStatus';
      status.setAttribute('role', 'status');
      document.getElementById('liveHistory')?.before(status);
    }
    status.className = `live-result__copy ${ok ? 'is-ok' : 'is-error'}`;
    if (ok) {
      status.textContent = `✓ ${abbreviation} ${t('copied')}`;
      return;
    }
    status.textContent = `${t('Copy not possible')} · `;
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'live-history__copy';
    retry.dataset.copyAbbreviation = abbreviation;
    retry.textContent = `${abbreviation} ⧉`;
    retry.title = t('Copy abbreviation');
    retry.setAttribute('aria-label', `${t('Copy abbreviation')}: ${abbreviation}`);
    status.appendChild(retry);
  }

  /**
   * Show an assignment result and record it.
   * @param {{person: string, context: string}} result
   */
  async function showAssignment(result) {
    const person = result.person || t('Nobody available');
    const abbreviation = abbreviationOf(result.person);
    const createdAt = Date.now();
    const time = new Date(createdAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    const entries = load(workdayAt(createdAt));
    entries.unshift({ createdAt, time, context: result.context || '', person, abbreviation });
    save(entries);
    render();
    if (abbreviation) await copyWithStatus(abbreviation);
    return abbreviation;
  }

  document.addEventListener('click', async event => {
    const button = event.target.closest('[data-history-copy], [data-copy-abbreviation]');
    if (!button) return;
    // Another tab may have inserted an assignment since this row was rendered.
    const abbreviation = button.dataset.historyCode || button.dataset.copyAbbreviation;
    if (!abbreviation) return;
    const ok = await copyWithStatus(abbreviation);
    button.classList.toggle('is-copied', ok);
    setTimeout(() => button.classList.remove('is-copied'), 1200);
  });

  function refreshAtReset() {
    if (workdayAt(Date.now()) !== visibleWorkday) render();
  }

  document.addEventListener('DOMContentLoaded', render);
  document.addEventListener('radimo:languagechange', render);
  window.addEventListener('pageshow', refreshAtReset);
  document.addEventListener('visibilitychange', refreshAtReset);
  setInterval(refreshAtReset, 15000);

  window.LiveHistory = { showAssignment, render, abbreviationOf, displayPerson };
})();
