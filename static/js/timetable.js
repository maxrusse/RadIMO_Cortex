/**
 * Timetable Page JavaScript
 * Uses shared TimelineChart module for rendering
 */

// Page configuration - will be set by inline script with Jinja data
let TimetableConfig = {
  modalities: {},
  skillDefinitions: [],
  skillColumns: [],
  skillSlugMap: {},
  skillColorMap: {},
  taskRoles: [],
  workerSkills: {},
  targetWeekday: '',
  currentModality: 'all',
  skillFilter: 'all',
  dataByModality: {}
};
let currentTimeIntervalId = null;

// Initialize configuration from page
/**
 * @param {Object} config
 * @returns {void}
 */
function initTimetableConfig(config) {
  TimetableConfig = { ...TimetableConfig, ...config };
  window.WORKER_NAME_DISPLAY_STYLE = TimetableConfig.workerNameDisplayStyle || 'first_last_id';
}

// Inject dynamic styles based on modality and skills
/**
 * @returns {void}
 */
function injectDynamicStyles() {
  const { modalities, skillDefinitions, currentModality } = TimetableConfig;

  // Set modality body styles
  if (modalities[currentModality]) {
    const settings = modalities[currentModality];
    document.body.style.setProperty('--modality-bg', settings.background_color);
    document.body.style.setProperty('--modality-nav', settings.nav_color);
    document.body.style.setProperty('--modality-hover', settings.hover_color);
  }

  // Add styles for modality filter buttons
  document.querySelectorAll('#modalityFilterBar a').forEach(function(anchor) {
    const mod = anchor.getAttribute('data-modality');
    if (modalities[mod]) {
      const color = modalities[mod].nav_color;
      anchor.style.setProperty('--filter-color', color);
    }
  });

  // Add styles for skill filter buttons
  document.querySelectorAll('#skillFilterBar button').forEach(function(button) {
    const skillSlug = button.getAttribute('data-skill');
    const skillDef = skillDefinitions.find(function(skill) {
      return skill.slug === skillSlug;
    });
    if (skillDef) {
      const color = skillDef.button_color;
      button.style.setProperty('--filter-color', color);
      button.style.setProperty('--filter-active-text', skillDef.text_color || '#ffffff');
    }
  });

  // Add styles for legend boxes
  document.querySelectorAll('.legend-box').forEach(function(box) {
    const skillSlug = box.getAttribute('data-skill');
    const skillDef = skillDefinitions.find(function(skill) {
      return skill.slug === skillSlug;
    });
    if (skillDef) {
      box.style.background = skillDef.button_color;
    }
  });
}

// Build the timeline using shared module
/**
 * @param {Object} entry
 * @param {string[]} skillColumns
 * @returns {boolean}
 */
function isValidTimelineEntry(entry, skillColumns) {
  if (!entry) return false;
  if (entry.TIME === '00:00-00:00') return false;
  if (!entry.start_time || !entry.end_time) return false;
  const rowType = (entry.row_type || '').toString().toLowerCase();
  if (rowType === 'gap' || rowType === 'gap_segment') return true;
  return TimelineChart.hasAnyActiveSkill(entry, skillColumns);
}

/**
 * @returns {void}
 */
function buildTimeline() {
  window.clearInterval(currentTimeIntervalId);
  window.clearInterval(presentTimeIntervalId);
  const grid = document.getElementById('timeline-grid');
  const header = document.getElementById('time-header');

  if (!grid) {
    console.error('Timeline grid element not found');
    return;
  }

  const {
    dataByModality,
    skillColumns,
    skillSlugMap,
    skillColorMap,
    currentModality,
    taskRoles,
    workerSkills,
    targetWeekday,
    modalities
  } = TimetableConfig;
  const isAllView = currentModality === 'all';

  // Validate data
  if (!dataByModality || typeof dataByModality !== 'object') {
    console.error('Timeline data is not a modality map:', dataByModality);
    grid.innerHTML = '<div class="empty-state">Error: Invalid timeline data format</div>';
    return;
  }

  const feedResult = TimelineFeed.buildEntriesByWorker(dataByModality, {
    modalities: Object.keys(modalities || {}),
    skills: skillColumns,
    workerSkills: workerSkills || {},
    taskRoles: taskRoles || [],
    targetDay: targetWeekday || '',
    normalizeSkillValue: function(value) {
      if (value === undefined || value === null) return 0;
      if (value === 'w' || value === 'W' || value === 2 || value === '2') return 'w';
      if (typeof value === 'string' && value.trim() === '') return 0;
      const parsed = parseInt(value, 10);
      return Number.isNaN(parsed) ? value : parsed;
    }
  });
  const timelineData = TimelineFeed.convertGroupsToTimelineData(feedResult.entries || [], {
    skills: skillColumns,
    normalizeSkillValue: function(value) {
      if (value === undefined || value === null) return 0;
      if (value === 'w' || value === 'W' || value === 2 || value === '2') return 'w';
      if (typeof value === 'string' && value.trim() === '') return 0;
      const parsed = parseInt(value, 10);
      return Number.isNaN(parsed) ? value : parsed;
    }
  });

  // Filter out empty entries after shared normalization
  const workersWithActiveShifts = new Set(timelineData.filter(function(entry) {
    const rowType = String(entry.row_type || '').toLowerCase();
    const isGap = rowType === 'gap' || rowType === 'gap_segment';
    return !isGap && TimelineChart.hasAnyActiveSkill(entry, skillColumns);
  }).map(function(entry) {
    return entry.PPL || entry.worker;
  }));
  const filteredData = timelineData.filter(function(entry) {
    const worker = entry.PPL || entry.worker;
    return workersWithActiveShifts.has(worker) && isValidTimelineEntry(entry, skillColumns);
  });

  presentWorkers = computePresentWorkers(timelineData);
  if (filteredData.length === 0) {
    presentWorkers.clear();
    markPresentRows();
    grid.innerHTML = '<div class="empty-state">No active schedule entries found</div>';
    return;
  }

  // Render using shared module
  TimelineChart.render({
    gridEl: grid,
    headerEl: header,
    data: filteredData,
    skillColumns,
    skillSlugMap,
    skillColorMap,
    mergeModalities: isAllView,
    showCurrentTime: true,
    timeLineId: 'current-time-line'
  });

  TimelineChart.filterBySkill(grid, grid.dataset.filter || 'all');

  // Set up time update interval
  currentTimeIntervalId = window.setInterval(function() {
    TimelineChart.updateCurrentTimeLine(grid, 'current-time-line');
  }, 1000);
  presentTimeIntervalId = window.setInterval(function() {
    presentWorkers = computePresentWorkers(timelineData);
    markPresentRows();
  }, 60000);
  markPresentRows();
}

let presentWorkers = new Set();
let presentTimeIntervalId = null;

/**
 * Workers with a shift segment (not a gap) covering the current time.
 * @param {Object[]} entries
 * @returns {Set<string>}
 */
function computePresentWorkers(entries) {
  const now = new Date();
  const minutes = now.getHours() * 60 + now.getMinutes();
  const toMinutes = function(value) {
    const parts = String(value || '').split(':').map(Number);
    return Number.isFinite(parts[0]) ? parts[0] * 60 + (parts[1] || 0) : null;
  };
  const present = new Set();
  const onGap = new Set();
  entries.forEach(function(entry) {
    const start = toMinutes(entry.start_time);
    const end = toMinutes(entry.end_time);
    if (start === null || end === null || minutes < start || minutes >= end) return;
    const rowType = String(entry.row_type || '').toLowerCase();
    const worker = entry.PPL || entry.worker;
    if (rowType === 'gap' || rowType === 'gap_segment') onGap.add(worker);
    else present.add(worker);
  });
  onGap.forEach(function(worker) { present.delete(worker); });
  return present;
}

function markPresentRows() {
  const grid = document.getElementById('timeline-grid');
  if (!grid) return;
  const rows = grid.querySelectorAll('.worker-row');
  const matching = new Set();
  rows.forEach(function(row) {
    const present = presentWorkers.has(row.dataset.worker);
    row.classList.toggle('is-absent-now', !present);
    if (present && row.style.display !== 'none') matching.add(row.dataset.worker);
  });
  const count = document.getElementById('presentNowCount');
  if (count) {
    const label = window.RadimoI18n?.t ? window.RadimoI18n.t('present now') : 'present now';
    count.textContent = `${matching.size} ${label}`;
  }
}

/**
 * @param {boolean} enabled
 * @returns {void}
 */
function togglePresentNow(enabled) {
  document.getElementById('timeline-grid')?.classList.toggle('only-present', Boolean(enabled));
}

// Change modality while preserving skill filter
/**
 * @param {Event} event
 * @param {string} modality
 * @returns {void}
 */
function changeModality(event, modality) {
  event.preventDefault();
  const url = new URL(window.location);
  const currentSkill = url.searchParams.get('skill') || 'all';

  // Build new URL with modality and current skill filter
  const newUrl = new URL(window.location.origin + '/timetable');
  newUrl.searchParams.set('modality', modality);
  if (currentSkill !== 'all') {
    newUrl.searchParams.set('skill', currentSkill);
  }

  // Navigate to new URL
  window.location.href = newUrl.toString();
}

// Filter by skill using shared module
/**
 * @param {string} skillSlug
 * @returns {void}
 */
function filterBySkill(skillSlug) {
  const grid = document.getElementById('timeline-grid');
  const buttons = document.querySelectorAll('#skillFilterBar .filter-btn[data-skill]');

  // Update button states
  buttons.forEach(function(button) {
    button.classList.toggle('is-active', button.dataset.skill === skillSlug);
  });

  // Update filter state
  grid.dataset.filter = skillSlug;

  // Use shared module for filtering
  TimelineChart.filterBySkill(grid, skillSlug);
  markPresentRows();

  // Update URL without reloading page
  const url = new URL(window.location);
  if (skillSlug === 'all') {
    url.searchParams.delete('skill');
  } else {
    url.searchParams.set('skill', skillSlug);
  }
  window.history.pushState({}, '', url);
}

let refreshing = false;
let lastUpdated = new Date();

function showScheduleFreshness(stale) {
  const status = document.getElementById('scheduleFreshness');
  if (!status) return;
  const en = window.RadimoI18n?.language === 'en';
  const time = lastUpdated.toLocaleTimeString('de-DE');
  const label = stale
    ? (en ? 'Refresh failed · Last updated' : 'Aktualisierung fehlgeschlagen · Stand')
    : (en ? 'Updated' : 'Stand');
  status.textContent = label + ' ' + time;
  status.classList.toggle('text-danger', stale);
}

async function refreshTimetable() {
  if (refreshing || document.hidden) return;
  refreshing = true;
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('format', 'json');
    const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error('Schedule unavailable');
    const snapshot = await response.json();
    if (!snapshot?.dataByModality) throw new Error('Schedule missing');
    const changed = Object.keys(snapshot).some(key =>
      JSON.stringify(snapshot[key]) !== JSON.stringify(TimetableConfig[key]));
    if (changed) {
      initTimetableConfig(snapshot);
      buildTimeline();
    }
    lastUpdated = new Date();
    showScheduleFreshness(false);
  } catch {
    showScheduleFreshness(true);
  } finally {
    refreshing = false;
  }
}

// Initialize on load
/**
 * @returns {void}
 */
function handleDomReady() {
  injectDynamicStyles();
  buildTimeline();
  showScheduleFreshness(false);
  window.setInterval(refreshTimetable, 60000);
  window.addEventListener('focus', refreshTimetable);
  document.addEventListener('visibilitychange', refreshTimetable);

  // Apply initial filter from config
  if (TimetableConfig.skillFilter && TimetableConfig.skillFilter !== 'all') {
    filterBySkill(TimetableConfig.skillFilter);
  }
}

document.addEventListener('DOMContentLoaded', handleDomReady);
