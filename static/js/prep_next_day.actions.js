function toggleDisplayOrder() {
  displayOrder = displayOrder === 'modality-first' ? 'skill-first' : 'modality-first';
  const newText = displayOrder === 'modality-first' ? 'Mod → Skill' : 'Skill → Mod';
  const newTitle = displayOrder === 'modality-first'
    ? 'Current: Modalities as groups, skills as sub-columns. Click to switch.'
    : 'Current: Skills as groups, modalities as sub-columns. Click to switch.';
  // Update both buttons (today and tomorrow tabs)
  ['display-order-toggle-today', 'display-order-toggle-tomorrow'].forEach(id => {
    const btn = document.getElementById(id);
    if (btn) {
      btn.textContent = newText;
      btn.title = window.RadimoI18n?.t(newTitle) || newTitle;
    }
  });
  renderTable('today');
  renderTable('tomorrow');
}

function updateTableFilter(tab) {
  const hideZero = document.getElementById(`filter-hide-zero-${tab}`)?.checked || false;
  if (!tableFilters[tab]) {
    tableFilters[tab] = { modality: '', skill: '', hideZero };
  } else {
    tableFilters[tab].hideZero = hideZero;
  }
  renderTable(tab);

  // Also apply filters to the timeline
  applyTimelineFilters(tab);
}

// Helper: Apply current filters to the timeline
function applyTimelineFilters(tab) {
  const gridEl = document.getElementById(`timeline-grid-${tab}`);
  if (!gridEl || typeof TimelineChart === 'undefined') return;

  const filter = tableFilters[tab] || {};
  // Convert skill name to slug for timeline filtering
  const skillSlug = filter.skill ? (SKILL_SETTINGS[filter.skill]?.slug || filter.skill.toLowerCase().replace(/[^a-z0-9-]/g, '-')) : '';

  TimelineChart.applyFilters(gridEl, {
    skill: skillSlug,
    modality: filter.modality || '',
    hideZero: filter.hideZero || false
  });
}

function filterByModality(tab, modality) {
  // Update button states
  document.querySelectorAll(`[data-filter-tab="${tab}"][data-filter-kind="modality"] [data-modality]`).forEach(btn => {
    btn.classList.toggle('is-active', btn.getAttribute('data-modality') === modality.toLowerCase());
  });

  // Update filter and render
  const hideZero = document.getElementById(`filter-hide-zero-${tab}`)?.checked || false;
  tableFilters[tab] = {
    modality: modality.toLowerCase(),
    skill: tableFilters[tab]?.skill || '',
    hideZero
  };
  renderTable(tab);

  // Apply combined filters to the timeline (respects skill + modality + hideZero)
  applyTimelineFilters(tab);
}

function filterBySkill(tab, skill) {
  // Update button states
  document.querySelectorAll(`[data-filter-tab="${tab}"][data-filter-kind="skill"] [data-skill]`).forEach(btn => {
    btn.classList.toggle('is-active', btn.getAttribute('data-skill') === skill);
  });

  // Update filter and render
  const hideZero = document.getElementById(`filter-hide-zero-${tab}`)?.checked || false;
  tableFilters[tab] = {
    modality: tableFilters[tab]?.modality || '',
    skill: skill,
    hideZero
  };
  renderTable(tab);

  // Apply combined filters to the timeline (respects skill + modality + hideZero)
  applyTimelineFilters(tab);
}

function parseDayTimes(dayTimes) {
  if (typeof dayTimes !== 'string') return null;
  const parts = dayTimes.split('-').map(part => part.trim());
  if (parts.length !== 2) return null;
  const [startTime, endTime] = parts;
  if (!startTime || !endTime) return null;
  return [startTime, endTime];
}

function getGapTimeRange(taskConfig, targetDay) {
  if (!taskConfig) return null;
  const segments = Array.isArray(taskConfig.segments) ? taskConfig.segments : [];
  if (segments.length > 0) {
    for (const segment of segments) {
      const segmentTimes = segment?.times || {};
      const resolvedSegmentTimes = typeof resolveDayTimes === 'function'
        ? resolveDayTimes(segmentTimes, targetDay)
        : (segmentTimes[targetDay] || segmentTimes.default);
      const segmentRanges = normalizeTaskTimeRanges(resolvedSegmentTimes);
      if (segmentRanges.length > 0) {
        return parseDayTimes(segmentRanges[0]);
      }
    }
  }
  const times = taskConfig.times || {};
  const dayTimes = typeof resolveDayTimes === 'function'
    ? resolveDayTimes(times, targetDay)
    : (times[targetDay] || times.default);
  if (Array.isArray(dayTimes)) {
    return parseDayTimes(dayTimes[0]);
  }
  return parseDayTimes(dayTimes);
}

function syncSkillValueControlClass(el, value = null) {
  if (!el) return;
  const borderClasses = ['skill-border--1', 'skill-border-0', 'skill-border-w', 'skill-border-1'];
  el.classList.remove(...borderClasses);
  const resolvedValue = value === null ? el.value : value;
  const borderClass = getSkillBorderClass(resolvedValue);
  if (borderClass) {
    el.classList.add(borderClass);
  }
  el.dataset.skillValue = displaySkillValue(normalizeSkillValueJS(resolvedValue));
}

// Toggle inline edit mode
async function toggleEditMode(tab) {
  const wasActive = editMode[tab];
  if (wasActive && Object.keys(pendingChanges[tab] || {}).length > 0) {
    const discard = confirm(window.RadimoI18n?.language === 'en'
      ? 'Discard unsaved quick-edit changes and exit edit mode?'
      : 'Ungespeicherte Schnelländerungen verwerfen und den Bearbeitungsmodus verlassen?');
    if (!discard) return;
  }
  editMode[tab] = !editMode[tab];
  pendingChanges[tab] = {};  // Reset pending changes
  applyEditModeUI(tab);
  if (tab === 'today' && document.getElementById('auto-refresh-today')?.checked) {
    updatePrepRefreshStatus(tab, editMode[tab] ? 'Paused during edits' : '');
  }
  if (wasActive && !editMode[tab]) {
    await loadData();
    return;
  }
  renderTable(tab);
}

// Track inline skill change (supports adding new modalities with rowIndex=-1)
function buildInlineRowChange(tab, modKey, rowIndex, groupIdx, shiftIdx) {
  const group = Number.isInteger(groupIdx) ? entriesData[tab]?.[groupIdx] : null;
  const shift = group ? getTableShifts(group)?.[shiftIdx] : null;
  const modData = shift?.modalities?.[modKey] || null;
  return {
    modality: modKey,
    row_index: rowIndex,
    verify_row_uid: modData?.row_uid || null,
    edit_key: modData?.edit_key || null,
    groupIdx,
    shiftIdx,
    verify_ppl: group?.worker,
    updates: {}
  };
}

function buildInlineChangeKey(tab, modKey, rowIndex, groupIdx, shiftIdx) {
  const group = Number.isInteger(groupIdx) ? entriesData[tab]?.[groupIdx] : null;
  const workerKey = group?.worker || String(groupIdx);
  const rowKey = rowIndex === -1 ? 'new' : `row-${rowIndex}`;
  return `${workerKey}-shift-${shiftIdx}-${modKey}-${rowKey}`;
}

function ensurePendingInlineChange(tab, modKey, rowIndex, groupIdx, shiftIdx) {
  const key = buildInlineChangeKey(tab, modKey, rowIndex, groupIdx, shiftIdx);
  if (!pendingChanges[tab][key]) {
    pendingChanges[tab][key] = {
      ...buildInlineRowChange(tab, modKey, rowIndex, groupIdx, shiftIdx),
      isNew: rowIndex === -1,
      materialize: rowIndex === -1,
    };
  }
  return pendingChanges[tab][key];
}

function trackInlineField(tab, modKey, rowIndex, groupIdx, shiftIdx, field, value, original) {
  const change = ensurePendingInlineChange(tab, modKey, rowIndex, groupIdx, shiftIdx);
  if (value === original) delete change.updates[field];
  else change.updates[field] = value;

  if (!Object.keys(change.updates).length || isNoopNewQuickEditChange(change)) {
    delete pendingChanges[tab][buildInlineChangeKey(tab, modKey, rowIndex, groupIdx, shiftIdx)];
  }
}

function onInlineSkillChange(tab, modKey, rowIndex, skill, value, groupIdx, shiftIdx) {
  const shift = getTableShifts(entriesData[tab][groupIdx])[shiftIdx];
  const original = shift?.modalities?.[modKey]?.skills?.[skill] ?? -1;
  trackInlineField(tab, modKey, rowIndex, groupIdx, shiftIdx, skill,
    normalizeSkillValueJS(value), normalizeSkillValueJS(original));
  updateSaveButtonCount(tab);
}

function parseInlineModifier(value) {
  return Number(String(value).trim().replace(',', '.'));
}

// Track inline modifier change per modality
function onInlineModifierChange(tab, modKey, rowIndex, value, groupIdx, shiftIdx) {
  const parsed = parseFloat(value) || 1.0;
  const change = ensurePendingInlineChange(tab, modKey, rowIndex, groupIdx, shiftIdx);
  change.updates['Modifier'] = parsed;

  updateSaveButtonCount(tab);
}

// Valid skill values for quick edit validation
const VALID_SKILL_VALUES = ['-1', '0', '1', 'w', 'W'];
const VALID_MODIFIER_VALUES = [0.3, 0.5, 0.75, 0.9, 1, 1.0, 1.1, 1.2, 1.25];

// Validate and save skill input on blur
function validateAndSaveSkill(el) {
  const raw = (el.value || '').trim().toLowerCase();
  let normalized;

  // Validate input - only allow -1, 0, 1, w
  if (raw === '-1' || raw === '-') normalized = -1;
  else if (raw === '0' || raw === '') normalized = 0;
  else if (raw === '1') normalized = 1;
  else if (raw === 'w' || raw === '2') normalized = 'w';
  else {
    // Invalid - reset to 0
    normalized = 0;
    showMessage('error', 'Valid values: -1, 0, 1, w');
  }

  // Update display
  el.value = displaySkillValue(normalized);
  syncSkillValueControlClass(el, normalized);

  // Trigger change tracking
  const { tab, mod, row, skill, gidx, sidx } = el.dataset;
  onInlineSkillChange(tab, mod, parseInt(row, 10), skill, normalized, parseInt(gidx, 10), parseInt(sidx, 10));
}

// Handle keyboard shortcuts for skill input
function handleSkillKeydown(event, el) {
  if (event.key === 'Enter') {
    el.blur();
    event.preventDefault();
  } else if (event.key === 'Tab') {
    // Allow normal tab behavior
  } else if (event.key === 'ArrowUp') {
    // Cycle up (towards 1): -1 -> w -> 0 -> 1 -> -1
    // Order: 1, 0, w, -1
    const val = normalizeSkillValueJS(el.value);
    let next;
    if (val === -1) next = 'w';
    else if (isWeightedSkill(val)) next = 0;
    else if (val === 0) next = 1;
    else next = -1;
    el.value = displaySkillValue(next);
    validateAndSaveSkill(el);
    event.preventDefault();
  } else if (event.key === 'ArrowDown') {
    // Cycle down (towards -1): 1 -> 0 -> w -> -1 -> 1
    // Order: 1, 0, w, -1
    const val = normalizeSkillValueJS(el.value);
    let next;
    if (val === 1) next = 0;
    else if (val === 0) next = 'w';
    else if (isWeightedSkill(val)) next = -1;
    else next = 1;
    el.value = displaySkillValue(next);
    validateAndSaveSkill(el);
    event.preventDefault();
  }
}

// Validate and save modifier input on blur (per-modality)
function validateAndSaveModifier(el) {
  let parsed = parseInlineModifier(el.value);

  // Validate - clamp to valid range
  if (isNaN(parsed) || parsed < 0.3) parsed = 0.3;
  else if (parsed > 3.0) parsed = 3.0;

  // Round to nearest valid value
  const validValues = [0.3, 0.5, 0.75, 0.9, 1.0, 1.1, 1.2, 1.25, 1.5, 1.75, 2.0, 2.5, 3.0];
  parsed = validValues.reduce((prev, curr) =>
    Math.abs(curr - parsed) < Math.abs(prev - parsed) ? curr : prev
  );

  el.value = parsed;

  // Trigger change tracking
  const { tab, mod, row, gidx, sidx } = el.dataset;
  onInlineModifierChange(tab, mod, parseInt(row, 10), parsed, parseInt(gidx, 10), parseInt(sidx, 10));
}

// Validate and save shift-level modifier (applies to all modalities in the shift)
function validateAndSaveShiftModifier(el) {
  let parsed = parseInlineModifier(el.value);

  // Validate - clamp to valid range
  if (isNaN(parsed) || parsed < 0.3) parsed = 0.3;
  else if (parsed > 3.0) parsed = 3.0;

  // Round to nearest valid value
  const validValues = [0.3, 0.5, 0.75, 0.9, 1.0, 1.1, 1.2, 1.25, 1.5, 1.75, 2.0, 2.5, 3.0];
  parsed = validValues.reduce((prev, curr) =>
    Math.abs(curr - parsed) < Math.abs(prev - parsed) ? curr : prev
  );

  el.value = parsed;

  // Trigger change tracking for ALL modalities in this shift
  const { tab, gidx, sidx } = el.dataset;
  onInlineShiftModifierChange(tab, parseInt(gidx, 10), parseInt(sidx, 10), parsed);

  updateSaveButtonCount(tab);
}

// Handle keyboard for modifier input
function handleModKeydown(event, el) {
  // Determine if this is shift-level (no mod attribute) or modality-level modifier
  const isShiftLevel = !el.dataset.mod;
  const saveFunction = isShiftLevel ? validateAndSaveShiftModifier : validateAndSaveModifier;

  if (event.key === 'Enter') {
    el.blur();
    event.preventDefault();
  } else if (event.key === 'ArrowUp') {
    const val = parseInlineModifier(el.value) || 1.0;
    const validValues = [0.3, 0.5, 0.75, 0.9, 1.0, 1.1, 1.2, 1.25, 1.5, 1.75, 2.0, 2.5, 3.0];
    const idx = validValues.indexOf(val);
    const next = idx < validValues.length - 1 ? validValues[idx + 1] : validValues[validValues.length - 1];
    el.value = next;
    saveFunction(el);
    event.preventDefault();
  } else if (event.key === 'ArrowDown') {
    const val = parseInlineModifier(el.value) || 1.0;
    const validValues = [0.3, 0.5, 0.75, 0.9, 1.0, 1.1, 1.2, 1.25, 1.5, 1.75, 2.0, 2.5, 3.0];
    const idx = validValues.indexOf(val);
    const next = idx > 0 ? validValues[idx - 1] : validValues[0];
    el.value = next;
    saveFunction(el);
    event.preventDefault();
  }
}

// Save all inline changes (handles both updates and new modality additions)
function cloneQuickEditWorkerShifts(group) {
  return JSON.parse(JSON.stringify(getTableShifts(group) || []));
}

function getQuickEditChangeGroup(tab, change) {
  if (!change) return null;
  if (Number.isInteger(change.groupIdx) && entriesData[tab]?.[change.groupIdx]?.worker === change.verify_ppl) {
    return entriesData[tab][change.groupIdx];
  }
  const expectedWorker = change.verify_ppl;
  if (!expectedWorker) return null;
  return (entriesData[tab] || []).find(group => group.worker === expectedWorker) || null;
}

function ensureQuickEditPlanModality(shift, modKey, options = {}) {
  if (!shift.modalities) shift.modalities = {};
  if (!shift.modalities[modKey]) {
    const skills = {};
    SKILLS.forEach(skill => {
      skills[skill] = -1;
    });
    shift.modalities[modKey] = {
      row_index: -1,
      row_uid: null,
      edit_key: null,
      modifier: shift.modifier || 1.0,
      materialize: options.materialize === true,
      skills
    };
  }
  const modData = shift.modalities[modKey];
  if (!modData.skills) modData.skills = {};
  if (options.materialize === true) {
    modData.materialize = true;
  }
  return modData;
}

function applyQuickEditChangeToPlan(tab, shifts, change) {
  if (!change || !Number.isInteger(change.shiftIdx)) {
    throw new Error('Pending edit is missing shift metadata. Reload and try again.');
  }
  const shift = shifts[change.shiftIdx];
  if (!shift) {
    throw new Error('Pending edit references a shift that no longer exists. Reload and try again.');
  }

  if (change.isDelete) {
    shift.deleted = true;
    return;
  }

  const modKey = change.modality;
  const modData = ensureQuickEditPlanModality(shift, modKey, { materialize: change.isNew });
  const updates = change.updates || {};

  Object.entries(updates).forEach(([field, value]) => {
    if (field === 'start_time') {
      shift.start_time = value;
      shift.timeSegments = [{ start: shift.start_time, end: shift.end_time }];
      return;
    }
    if (field === 'end_time') {
      shift.end_time = value;
      shift.timeSegments = [{ start: shift.start_time, end: shift.end_time }];
      return;
    }
    if (field === 'Modifier') {
      const parsed = parseFloat(value) || 1.0;
      shift.modifier = parsed;
      Object.values(shift.modalities || {}).forEach(existingModData => {
        if (existingModData) existingModData.modifier = parsed;
      });
      return;
    }
    if (SKILLS.includes(field)) {
      modData.skills[field] = normalizeSkillValueJS(value);
    }
  });
  if (modData.row_index === undefined || modData.row_index < 0) {
    modData.materialize = SKILLS.some(
      skill => normalizeSkillValueJS(modData.skills?.[skill]) !== -1
    );
  }
}

function serializeWorkerPlanShift(shift) {
  return {
    ...shift,
    task: getTaskPersistedName(shift.task),
    tasks: getTaskPersistedName(shift.tasks || shift.task),
  };
}

function getQuickEditChangedModalities(changes) {
  const changed = new Set();
  const validModalities = new Set(MODALITIES.map(modality => modality.toLowerCase()));
  changes.forEach(({ change }) => {
    if (change?.modality) {
      changed.add(String(change.modality).toLowerCase());
    }
  });
  return Array.from(changed).filter(modality => validModalities.has(modality));
}

function filterWorkerPlanShiftModalities(shift, targetModalities) {
  if (!Array.isArray(targetModalities) || targetModalities.length === 0) {
    return shift;
  }
  const targetSet = new Set(targetModalities);
  const filteredModalities = {};
  Object.entries(shift.modalities || {}).forEach(([modKey, modData]) => {
    if (targetSet.has(String(modKey).toLowerCase())) {
      filteredModalities[modKey] = modData;
    }
  });
  return {
    ...shift,
    modalities: filteredModalities,
  };
}

function buildQuickEditWorkerPlanPayload(tab, group, changes, workerChanges = changes) {
  const shifts = cloneQuickEditWorkerShifts(group);
  // A new modality inherits shift modifiers even when existing rows save separately.
  workerChanges.forEach(({ change }) => applyQuickEditChangeToPlan(tab, shifts, change));
  const modalities = getQuickEditChangedModalities(changes);
  return {
    shifts: shifts
      .filter(shift => !shift.deleted)
      .map(shift => filterWorkerPlanShiftModalities(shift, modalities))
      .filter(shift => Object.keys(shift.modalities || {}).length > 0)
      .map(serializeWorkerPlanShift),
    modalities,
  };
}

function groupQuickEditChangesByWorker(tab, changeEntries) {
  const grouped = new Map();
  changeEntries.forEach(([changeKey, change]) => {
    const group = getQuickEditChangeGroup(tab, change);
    if (!group) {
      throw new Error('Pending edit references a worker that is no longer visible. Reload and try again.');
    }
    const groupKey = group.worker;
    if (!grouped.has(groupKey)) {
      grouped.set(groupKey, { group, changes: [], keys: [], units: 0 });
    }
    const bucket = grouped.get(groupKey);
    bucket.changes.push({ key: changeKey, change });
    bucket.keys.push(changeKey);
    bucket.units += getPendingChangeUnits(change);
  });
  return grouped;
}

function isNoopNewQuickEditChange(change) {
  if (!change || change.isDelete) return false;
  if (!(change.isNew || change.materialize || change.row_index === -1)) return false;
  const updates = change.updates || {};
  const fields = Object.keys(updates);
  if (fields.length === 0) return true;
  return fields.every(field => (
    SKILLS.includes(field) && normalizeSkillValueJS(updates[field]) === -1
  ));
}

function canSaveQuickEditChangeAsRowUpdate(change) {
  if (!change || change.isDelete || change.isNew || change.materialize) return false;
  if (!Number.isInteger(change.row_index) || change.row_index < 0) return false;
  if (!change.modality) return false;
  const fields = Object.keys(change.updates || {});
  if (fields.length === 0) return false;
  return fields.every(field => SKILLS.includes(field) || field === 'Modifier');
}

function splitQuickEditChangesForSave(changes) {
  const structuralEntries = changes.filter(({ change }) => !canSaveQuickEditChangeAsRowUpdate(change));
  if (structuralEntries.length === 0) {
    return { planEntries: [], rowEntries: changes };
  }

  const planModalities = new Set(getQuickEditChangedModalities(structuralEntries));
  const planEntries = [];
  const rowEntries = [];
  changes.forEach(entry => {
    const modKey = String(entry.change?.modality || '').toLowerCase();
    if (!canSaveQuickEditChangeAsRowUpdate(entry.change) || planModalities.has(modKey)) {
      planEntries.push(entry);
    } else {
      rowEntries.push(entry);
    }
  });
  return { planEntries, rowEntries };
}

async function saveInlineChanges(tab) {
  const allChangeEntries = Object.entries(pendingChanges[tab] || {});
  const noopNewKeys = [];
  const changeEntries = [];
  allChangeEntries.forEach(([key, change]) => {
    if (isNoopNewQuickEditChange(change)) {
      noopNewKeys.push(key);
    } else {
      changeEntries.push([key, change]);
    }
  });
  noopNewKeys.forEach(key => {
    delete pendingChanges[tab][key];
  });

  if (changeEntries.length === 0) {
    updateSaveInlineStatus(tab, 'No changes to save', 'error');
    updateSaveButtonCount(tab);
    return;
  }
  const applyEndpoint = tab === 'today'
    ? '/api/live-schedule/apply-worker-plan'
    : '/api/prep-next-day/apply-worker-plan';
  const updateEndpoint = tab === 'today'
    ? '/api/live-schedule/update-row'
    : '/api/prep-next-day/update-row';

  // Collect errors instead of throwing on first failure
  const errors = [];
  let successCount = 0;
  const pendingCount = getPendingChangeCount(tab);
  const succeededKeys = new Set();
  let groupedChanges;
  try {
    groupedChanges = groupQuickEditChangesByWorker(tab, changeEntries);
  } catch (error) {
    updateSaveInlineStatus(tab, error.message, 'error');
    return;
  }

  for (const { group, changes } of groupedChanges.values()) {
    try {
      const { planEntries, rowEntries } = splitQuickEditChangesForSave(changes);
      let currentWorkerRevision = group.worker_revision || getWorkerRevision(tab, group.worker);
      if (planEntries.length > 0) {
        const planPayload = buildQuickEditWorkerPlanPayload(tab, group, planEntries, changes);
        if (planPayload.shifts.length === 0 && planEntries.every(({ change }) => isNoopNewQuickEditChange(change))) {
          planEntries.forEach(({ key }) => succeededKeys.add(key));
        } else {
          const result = await postJsonWithSnapshot(tab, applyEndpoint, {
            worker: group.worker,
            shifts: planPayload.shifts,
            modalities: planPayload.modalities,
            worker_revision: currentWorkerRevision,
          }, {
            conflictMessage: 'Schedule changed in the background. Review your edits, then exit Quick Edit to reload before reapplying them.',
            includeSnapshotVersion: false,
          });
          if (result?.worker_revision) {
            if (!workerRevisions[tab]) workerRevisions[tab] = {};
            workerRevisions[tab][group.worker] = result.worker_revision;
            currentWorkerRevision = result.worker_revision;
          }
          planEntries.forEach(({ key, change }) => {
            successCount += getPendingChangeUnits(change);
            succeededKeys.add(key);
          });
        }
      }

      for (const { key, change } of rowEntries) {
        const result = await postJsonWithSnapshot(tab, updateEndpoint, {
          modality: change.modality,
          row_index: change.row_index,
          verify_ppl: group.worker,
          verify_row_uid: change.verify_row_uid || null,
          worker_revision: currentWorkerRevision,
          updates: change.updates || {},
        }, {
          includeSnapshotVersion: false,
          conflictMessage: 'Schedule changed in the background. Review your edits, then exit Quick Edit to reload before reapplying them.',
        });
        if (!workerRevisions[tab]) workerRevisions[tab] = {};
        if (group.worker && result?.worker_revision) {
          workerRevisions[tab][group.worker] = result.worker_revision;
          currentWorkerRevision = result.worker_revision;
        }
        successCount += getPendingChangeUnits(change);
        succeededKeys.add(key);
      }
    } catch (fetchError) {
      errors.push(fetchError.message || 'Unknown error');
      if (fetchError.isConflict) {
        break;
      }
    }
  }

  // Show appropriate message based on results
  if (errors.length === 0) {
    successCount = pendingCount;
    updateSaveInlineStatus(tab, window.RadimoUI.text(`Saved ${successCount} change${successCount !== 1 ? 's' : ''}`, `${successCount} Änderung${successCount !== 1 ? 'en' : ''} gespeichert`), 'success');
  } else if (successCount > 0) {
    updateSaveInlineStatus(tab, window.RadimoUI.text(`Saved ${successCount}, failed ${errors.length}: ${errors[0]}`, `${successCount} gespeichert, ${errors.length} fehlgeschlagen: ${errors[0]}`), 'error');
  } else {
    updateSaveInlineStatus(tab, window.RadimoUI.text(`All ${errors.length} changes failed: ${errors[0]}`, `Alle ${errors.length} Änderungen fehlgeschlagen: ${errors[0]}`), 'error');
  }

  succeededKeys.forEach(key => {
    if (errors.length) {
      // No full reload on partial failure. Keep the saved baseline for the next redraw.
      const change = pendingChanges[tab][key];
      const group = getQuickEditChangeGroup(tab, change);
      if (group) {
        applyQuickEditChangeToPlan(tab, getTableShifts(group), change);
        group.worker_revision = getWorkerRevision(tab, group.worker) || group.worker_revision;
      }
    }
    delete pendingChanges[tab][key];
  });
  applyEditModeUI(tab);
  if (errors.length === 0) {
    await loadData();
  }
}

// Update hours toggle label based on checkbox state
function updateHoursToggleLabel(checkbox) {
  const label = checkbox.nextElementSibling;
  if (label && label.classList.contains('hours-toggle-label')) {
    if (checkbox.checked) {
      label.textContent = 'Counts';
      label.classList.remove('no-count');
      label.classList.add('counts');
    } else {
      label.textContent = 'No count';
      label.classList.remove('counts');
      label.classList.add('no-count');
    }
  }
}

function updateTrainingToggleLabel(checkbox) {
  const label = checkbox.nextElementSibling;
  if (label && label.dataset?.role === 'training-label') {
    if (checkbox.checked) {
      label.textContent = 'Training on';
      label.classList.remove('no-count');
      label.classList.add('counts');
    } else {
      label.textContent = 'Training off';
      label.classList.remove('counts');
      label.classList.add('no-count');
    }
  }
}

function isTabAvailable(tab) {
  return Boolean(document.getElementById(`content-${tab}`));
}

function updatePrepLoadedLabel(text) {
  const loadedEl = document.getElementById('prep-data-loaded-label');
  if (loadedEl) {
    loadedEl.textContent = text || '';
  }
}

function updatePrepLastEditLabel(text) {
  const editEl = document.getElementById('prep-last-edit-label');
  if (editEl) {
    editEl.textContent = text || '';
  }
}

function updatePrepLoadResultLabel(text, kind = 'info', mode = 'tomorrow') {
  const statusEl = document.getElementById(mode === 'today' ? 'load-status-today' : 'load-status-tomorrow');
  if (statusEl) statusEl.textContent = '';
  if (text && kind !== 'info') window.RadimoUI.notify(kind, text);
}

function setSnapshotVersion(tab, value) {
  snapshotVersions[tab] = value || null;
}

function getSnapshotVersion(tab) {
  return snapshotVersions[tab] || null;
}

function buildMutationPayload(tab, payload, options = {}) {
  const {
    includeSnapshotVersion = true,
  } = options;
  const requestPayload = {
    ...payload,
  };
  if (includeSnapshotVersion) {
    requestPayload.snapshot_version = getSnapshotVersion(tab);
  }
  if (tab === 'tomorrow' && prepTargetDate) {
    requestPayload.target_date = prepTargetDate;
  }
  return requestPayload;
}

function updateSnapshotVersionFromResponse(tab, result) {
  if (result && result.snapshot_version) {
    setSnapshotVersion(tab, result.snapshot_version);
  }
}

function markDraftModalityMaterialized(shiftIdx, modKey) {
  if (!editPlanDraft || !editPlanDraft.shifts) return;
  const shift = editPlanDraft.shifts[shiftIdx];
  const modData = shift?.modalities?.[modKey];
  if (modData) {
    modData.materialize = true;
  }
}

function markDraftShiftMaterialized(shiftIdx) {
  if (!editPlanDraft || !editPlanDraft.shifts) return;
  const shift = editPlanDraft.shifts[shiftIdx];
  Object.values(shift?.modalities || {}).forEach(modData => {
    if (modData) {
      modData.materialize = true;
    }
  });
}

const saveStatusTimers = { today: null, tomorrow: null };

function updateSaveInlineStatus(tab, message, kind = 'info') {
  if (message) window.RadimoUI.notify(kind, message);
}

function getSnapshotConflictMessage(result) {
  return result?.error || 'Schedule changed in the background. Latest version was reloaded. Please review your edit.';
}

async function postJsonWithSnapshot(tab, endpoint, payload, options = {}) {
  const {
    reloadOnConflict = false,
    conflictMessage = null,
    includeSnapshotVersion = true,
  } = options;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(buildMutationPayload(tab, payload, { includeSnapshotVersion })),
  });

  const result = await response.json().catch(() => ({}));
  updateSnapshotVersionFromResponse(tab, result);

  if (response.status === 409) {
    const message = conflictMessage || getSnapshotConflictMessage(result);
    updateSaveInlineStatus(tab, message, 'error');
    if (reloadOnConflict) {
      await loadData();
    }
    const error = new Error(message);
    error.isConflict = true;
    error.result = result;
    throw error;
  }

  if (!response.ok) {
    throw new Error(result.error || 'Request failed');
  }

  return result;
}

function updatePrepSelectionControls() {
  const locked = Boolean(editMode.tomorrow);
  const lockMessage = locked
    ? 'Exit Quick Edit before changing or reloading the selected date.'
    : 'Select a date to load staged tomorrow data.';
  const localizedLockMessage = window.RadimoI18n?.t(lockMessage) || lockMessage;

  const inputEl = document.getElementById('prep-target-date');
  if (inputEl) {
    inputEl.disabled = locked;
    inputEl.title = localizedLockMessage;
  }

  document.querySelectorAll('[data-prep-date-step], [data-staged-date]').forEach(btn => {
    btn.disabled = locked;
    btn.title = localizedLockMessage;
  });

  const reloadBtn = document.querySelector('.reload-selected-date-btn');
  if (reloadBtn) {
    reloadBtn.disabled = locked;
    reloadBtn.title = localizedLockMessage;
  }
}

function formatPrepLoadedLabel(weekdayName, targetDate) {
  if (weekdayName && targetDate) {
    const dateObj = new Date(`${targetDate}T00:00:00`);
    if (!Number.isNaN(dateObj.getTime())) {
      return `${weekdayName} (${dateObj.toLocaleDateString('de-DE')})`;
    }
  }
  return targetDate || weekdayName || '';
}

function updatePrepTargetUI() {
  const labelEl = document.getElementById('prep-data-loaded-label');
  if (labelEl && prepTargetWeekday && prepTargetDateGerman) {
    labelEl.textContent = `${prepTargetWeekday} (${prepTargetDateGerman})`;
  }
  const inputEl = document.getElementById('prep-target-date');
  if (inputEl) {
    if (prepMinDate) {
      inputEl.min = prepMinDate;
    }
    if (prepTargetDate) {
      inputEl.value = prepTargetDate;
    }
  }
  updatePrepSelectionControls();
  if (typeof updatePreparedDayChips === 'function') updatePreparedDayChips();
}

function shiftPrepDate(offsetDays) {
  if (editMode.tomorrow) {
    showMessage('error', 'Exit Quick Edit before changing the selected date.');
    updatePrepSelectionControls();
    return;
  }

  const inputEl = document.getElementById('prep-target-date');
  if (!inputEl || !inputEl.value) return;

  const currentDate = new Date(`${inputEl.value}T00:00:00`);
  if (Number.isNaN(currentDate.getTime())) return;

  currentDate.setDate(currentDate.getDate() + offsetDays);
  const yyyy = currentDate.getFullYear();
  const mm = String(currentDate.getMonth() + 1).padStart(2, '0');
  const dd = String(currentDate.getDate()).padStart(2, '0');
  const nextValue = `${yyyy}-${mm}-${dd}`;

  if (prepMinDate && nextValue < prepMinDate) {
    showMessage('error', window.RadimoUI.text(`Planning date must be on or after ${prepMinDate}.`, `Planungsdatum muss ab ${prepMinDate} liegen.`));
    return;
  }

  inputEl.value = nextValue;
  onPrepDateInputChange();
}

function onPrepDateInputChange() {
  const inputEl = document.getElementById('prep-target-date');
  if (!inputEl) return;
  if (editMode.tomorrow) {
    showMessage('error', 'Exit Quick Edit before changing the selected date.');
    updatePrepSelectionControls();
    inputEl.value = prepTargetDate || inputEl.value;
    return;
  }
  const value = inputEl.value;
  if (!value) return;
  const previousDate = prepTargetDate;
  if (prepMinDate && value < prepMinDate) {
    showMessage('error', window.RadimoUI.text(`Planning date must be on or after ${prepMinDate}.`, `Planungsdatum muss ab ${prepMinDate} liegen.`));
    inputEl.value = prepMinDate;
    setPrepTargetMeta({ dateValue: prepMinDate });
    updatePrepTargetUI();
    return;
  }
  setPrepTargetMeta({ dateValue: value });
  updatePrepTargetUI();
  const hasPendingChanges = Object.keys(pendingChanges.tomorrow || {}).length > 0;
  if (hasPendingChanges) {
    const message = window.RadimoUI.text(`Changing the selected date discards unsaved Quick Edit changes and loads the planning data for ${value}. Continue?`, `Beim Datumswechsel werden ungespeicherte Schnelländerungen verworfen und die Planung für ${value} geladen. Fortfahren?`);
    if (!window.confirm(message)) {
      setPrepTargetMeta({ dateValue: previousDate });
      updatePrepTargetUI();
      return;
    }
  }
  loadFromCSV('next', { confirm: false, forceCsv: false });
}

// Load data for a specific tab (lazy loading)
async function loadTabData(tab) {
  if (!isTabAvailable(tab)) {
    return;
  }
  const requestId = ++loadRequestId[tab];
  const hadLoadedData = Boolean(dataLoaded[tab]);
  try {
    const endpoint = tab === 'today'
      ? '/api/live-schedule/data'
      : `/api/prep-next-day/data${prepTargetDate ? `?target_date=${encodeURIComponent(prepTargetDate)}` : ''}`;
    const response = await fetch(endpoint);

    if (requestId !== loadRequestId[tab]) {
      return;
    }
    if (!response.ok) {
      const text = await response.text();
      console.error(`${tab} API error:`, text);
      if (requestId === loadRequestId[tab] && !hadLoadedData) {
        rawData[tab] = {};
        dataLoaded[tab] = false;
      }
      return;
    }

    const contentType = response.headers.get('content-type');
    let respData;
    if (contentType && contentType.includes('application/json')) {
      respData = await response.json();
      if (requestId !== loadRequestId[tab]) {
        return;
      }
      rawData[tab] = respData.modalities || respData;
    } else {
      console.error(`${tab} API returned non-JSON`);
      if (requestId === loadRequestId[tab] && !hadLoadedData) {
        rawData[tab] = {};
        dataLoaded[tab] = false;
      }
      return;
    }

    if (requestId !== loadRequestId[tab]) {
      return;
    }
    workerRevisions[tab] = respData.worker_revisions || {};
    const result = buildEntriesByWorker(respData.modalities || respData, tab);
    entriesData[tab] = result.entries;
    workerCounts[tab] = result.counts;
    dataLoaded[tab] = true;
    setSnapshotVersion(tab, respData.snapshot_version || null);

    if (tab === 'tomorrow') {
    if (respData.target_date || respData.target_weekday_name) {
      setPrepTargetMeta({
        dateValue: respData.target_date,
        weekdayName: respData.target_weekday_name,
      });
      updatePrepTargetUI();
      }
      updatePrepLoadedLabel(respData.prep_loaded_label || formatPrepLoadedLabel(respData.target_weekday_name, respData.target_date));
      updatePrepLastEditLabel(respData.prep_last_edit_label || respData.last_modified || respData.last_prepped_at || '');
      if (respData.prep_load_source === 'snapshot') {
        updatePrepLoadResultLabel('');
      }
    }

    renderTable(tab);
    renderTimeline(tab);  // Update timeline chart
    applyTimelineFilters(tab);  // Apply current filters to timeline
  } catch (error) {
    console.error(`Load error for ${tab}:`, error);
    if (requestId === loadRequestId[tab]) {
      showMessage('error', window.RadimoUI.text(`Error loading data: ${error.message}`, `Fehler beim Laden der Daten: ${error.message}`));
      dataLoaded[tab] = false;
    }
  }
}

// Load data for both tabs (used after mutations)
async function loadData() {
  // Reset loaded flags to force refresh
  dataLoaded.today = false;
  dataLoaded.tomorrow = false;

  // Load current tab first (visible to user)
  await loadTabData(currentTab);

  // Load other tab in background
  const otherTab = currentTab === 'today' ? 'tomorrow' : 'today';
  if (isTabAvailable(otherTab)) {
    loadTabData(otherTab);
  }
}

function updatePrepRefreshStatus(tab, message) {
  const statusEl = document.getElementById(`prep-refresh-status-${tab}`);
  if (statusEl) {
    statusEl.textContent = message || '';
  }
}

function shouldAutoRefreshPrepTab(tab) {
  if (editMode[tab]) return false;
  if (Object.keys(pendingChanges[tab] || {}).length > 0) return false;
  if (document.getElementById('edit-modal')?.classList.contains('show')) return false;
  if (document.getElementById('break-popup')?.classList.contains('show')) return false;
  return true;
}

async function refreshPrepTab(tab, options = {}) {
  const silent = options.silent === true;
  if (!isTabAvailable(tab)) return;
  if (!shouldAutoRefreshPrepTab(tab)) {
    updatePrepRefreshStatus(tab, 'Paused during edits');
    return;
  }
  await loadTabData(tab);
  if (!silent) {
    updatePrepRefreshStatus(tab, `${window.RadimoI18n?.t('Updated') || 'Updated'} ${new Date().toLocaleTimeString('de-DE')}`);
  }
}

function togglePrepAutoRefresh(tab) {
  const checkbox = document.getElementById(`auto-refresh-${tab}`);
  if (prepAutoRefreshInterval[tab]) {
    clearInterval(prepAutoRefreshInterval[tab]);
    prepAutoRefreshInterval[tab] = null;
  }
  if (!checkbox?.checked) {
    updatePrepRefreshStatus(tab, 'Auto-refresh off');
    return;
  }
  updatePrepRefreshStatus(tab, '');
  prepAutoRefreshInterval[tab] = setInterval(function() {
    refreshPrepTab(tab, { silent: true });
  }, 30000);
}

// Build grouped entries list: worker -> shifts (time-based) -> modality×skills matrix
function buildEntriesByWorker(data, tab = 'today') {
  const result = TimelineFeed.buildEntriesByWorker(data, {
    modalities: MODALITIES,
    skills: SKILLS,
    workerSkills: WORKER_SKILLS,
    taskRoles: TASK_ROLES,
    targetDay: getTargetWeekdayName(tab),
    normalizeSkillValue: normalizeSkillValueJS,
    lastAddedShiftMeta
  });
  result.entries = (result.entries || []).map(group => ({
    ...group,
    worker_revision: getWorkerRevision(tab, group.worker),
  }));
  if (lastAddedShiftMeta) {
    lastAddedShiftMeta = null;
  }
  return result;
}

// Track inline time change
function onInlineTimeChange(tab, groupIdx, shiftIdx, field, value) {
  const group = entriesData[tab][groupIdx];
  if (!group) return;
  const shift = getTableShifts(group)[shiftIdx];
  if (!shift) return;

  if (field === 'start') {
    shift.start_time = value;
  } else {
    shift.end_time = value;
  }

  // Update all modalities in this shift with new time
  Object.keys(shift.modalities).forEach(modKey => {
    const modData = shift.modalities[modKey];
    if (modData.row_index === undefined || modData.row_index < 0) return;
    const change = ensurePendingInlineChange(tab, modKey, modData.row_index, groupIdx, shiftIdx);
    change.updates[field === 'start' ? 'start_time' : 'end_time'] = value;
  });
  updateSaveButtonCount(tab);
}

// Track inline modifier change for the whole shift (one modifier)
function onInlineShiftModifierChange(tab, groupIdx, shiftIdx, value) {
  const group = entriesData[tab][groupIdx];
  if (!group) return;
  const shift = getTableShifts(group)[shiftIdx];
  if (!shift) return;

  const parsed = parseInlineModifier(value);

  Object.entries(shift.modalities).forEach(([modKey, modData]) => {
    if (modData.row_index === undefined || modData.row_index < 0) return;
    trackInlineField(tab, modKey, modData.row_index, groupIdx, shiftIdx,
      'Modifier', parsed, Number(shift.modifier ?? 1));
  });
}

// Delete all entries for a worker
async function deleteWorkerEntries(tab, groupIdx) {
  const group = entriesData[tab][groupIdx];
  if (!group) return;

  const allEntries = group.allEntries || [];
  const workerLabel = getWorkerDisplayName(group.worker);
  if (!confirm(window.RadimoUI.text(`Delete all ${allEntries.length} entries for ${workerLabel}?`, `Alle ${allEntries.length} Einträge für ${workerLabel} löschen?`))) return;

  const endpoint = tab === 'today'
    ? '/api/live-schedule/apply-worker-plan'
    : '/api/prep-next-day/apply-worker-plan';

  try {
    await postJsonWithSnapshot(tab, endpoint, {
      worker: group.worker,
      shifts: [],
      worker_revision: group.worker_revision || getWorkerRevision(tab, group.worker),
    }, {
      reloadOnConflict: true,
      includeSnapshotVersion: false,
    });
    showMessage('success', window.RadimoUI.text(`Deleted all entries for ${workerLabel}`, `Alle Einträge für ${workerLabel} gelöscht`));
    await loadData();
  } catch (error) {
    if (error.isConflict) {
      return;
    }
    showMessage('error', error.message);
  }
}

// Open Edit modal for a worker - edit skills per modality
function openEditModal(tab, groupIdx) {
  const group = entriesData[tab][groupIdx];
  if (!group) return;

  currentEditEntry = {
    tab,
    groupIdx,
    worker: group.worker,
    openedWorkerRevision: group.worker_revision || getWorkerRevision(tab, group.worker),
  };
  setEditPlanDraftFromGroup(group, { force: true });
  setModalMode('edit-plan');
  renderEditModalContent();
  updatePrepOverlayTop();
  document.getElementById('edit-modal').classList.add('show');
}

// Handle task change in existing shift (edit modal draft only)
function getTaskConfigByName(taskName) {
  return taskName ? resolveTaskConfigByName(taskName) : null;
}

function getTaskPersistedName(taskName) {
  const taskConfig = getTaskConfigByName(taskName);
  return taskConfig?.persisted_name || taskConfig?.name || taskName;
}

function buildGapPreviewFromTaskConfig(taskName, taskConfig, targetDay) {
  const [startTime, endTime] = getGapTimeRange(taskConfig, targetDay) || ['12:00', '13:00'];
  const skillsByModality = {};
  MODALITIES.forEach(mod => {
    const modKey = mod.toLowerCase();
    skillsByModality[modKey] = {};
    SKILLS.forEach(skill => {
      skillsByModality[modKey][skill] = '-1';
    });
  });
  return {
    task: taskName,
    row_type: 'gap',
    training: false,
    modifier: resolveDayModifier(taskConfig?.modifier, targetDay),
    counts_for_hours: taskConfig?.counts_for_hours === true,
    start_time: startTime,
    end_time: endTime,
    base_skills_by_modality: skillsByModality,
    skills_by_modality: skillsByModality,
  };
}

function getTaskPreviewEndpoint(tab) {
  return tab === 'today'
    ? '/api/live-schedule/resolve-task-preview'
    : '/api/prep-next-day/resolve-task-preview';
}

async function fetchTaskPreview(tab, payload) {
  const requestPayload = { ...(payload || {}) };
  if (tab === 'tomorrow' && prepTargetDate) {
    requestPayload.target_date = prepTargetDate;
  }

  const response = await fetch(getTaskPreviewEndpoint(tab), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(requestPayload),
  });

  let data = {};
  try {
    data = await response.json();
  } catch (_error) {
    data = {};
  }

  if (!response.ok) {
    throw new Error(data.error || 'Task preview failed');
  }

  return data;
}

function replaceDraftShiftPreviewState(shiftIdx, preview, trainingEnabled) {
  if (!editPlanDraft || !editPlanDraft.shifts) return;
  const shift = editPlanDraft.shifts[shiftIdx];
  if (!shift) return;

  updateEditPlanDraftShift(shiftIdx, {
    tasks: preview.task,
    start_time: preview.start_time,
    end_time: preview.end_time,
    Modifier: preview.modifier,
    counts_for_hours: preview.counts_for_hours,
    training: trainingEnabled,
    row_type: preview.row_type,
  });

  const previewSkills = preview.skills_by_modality || {};
  const previewBaseSkills = preview.base_skills_by_modality || previewSkills;
  const modalityKeys = new Set(Object.keys(shift.modalities || {}));

  modalityKeys.forEach(modKey => {
    const existingModData = shift.modalities[modKey];
    if (!existingModData) return;
    existingModData.baseSkills = cloneSkillMap(
      previewBaseSkills[modKey] || existingModData.baseSkills || existingModData.skills || {}
    );
    const resolved = previewSkills[modKey] || existingModData.baseSkills;
    resolvedTaskSkills.set(existingModData, cloneSkillMap(resolved));
    existingModData.skills = applyTrainingToSkillMap(resolved, trainingEnabled);
  });
}

const editShiftPreviewRequests = new WeakMap();

async function refreshEditShiftFromPreview(shiftIdx, taskName, trainingEnabled = null) {
  const { tab, groupIdx } = currentEditEntry || {};
  const group = entriesData[tab]?.[groupIdx];
  if (!group || !editPlanDraft || !editPlanDraft.shifts?.[shiftIdx]) return;

  const shift = editPlanDraft.shifts[shiftIdx];
  const taskConfig = getTaskConfigByName(taskName);
  if (!taskConfig) return;
  const draft = editPlanDraft;
  const entry = currentEditEntry;
  const requestId = (editShiftPreviewRequests.get(shift) || 0) + 1;
  editShiftPreviewRequests.set(shift, requestId);
  const stateAtRequest = JSON.stringify(shift);
  const isCurrent = () => currentEditEntry === entry && editPlanDraft === draft
    && draft.shifts[shiftIdx] === shift && editShiftPreviewRequests.get(shift) === requestId
    && JSON.stringify(shift) === stateAtRequest;

  // The pending task determines which skills the checkbox can change.
  const trainingControl = document.getElementById(`edit-shift-${shiftIdx}-training`);
  if (trainingControl) trainingControl.disabled = true;
  let preview;
  try {
    preview = taskConfig.type === 'gap'
      ? buildGapPreviewFromTaskConfig(taskName, taskConfig, getTargetWeekdayName(tab))
      : await fetchTaskPreview(tab, {
          worker: group.worker,
          task: taskName,
          training: true, // Resolve task rules before applying the checkbox locally.
          mode: 'edit',
          current_shift: shift,
        });
  } catch (error) {
    if (!isCurrent()) return;
    throw error;
  } finally {
    if (trainingControl && editShiftPreviewRequests.get(shift) === requestId) {
      trainingControl.disabled = Boolean(shift.is_gap_entry);
    }
  }

  if (!isCurrent()) return;
  const training = preview.row_type !== 'gap' && (trainingEnabled ?? (shift.training !== false));
  replaceDraftShiftPreviewState(shiftIdx, preview, training);
  markDraftShiftMaterialized(shiftIdx);
  renderEditModalContent();
}

function applyPreviewToAddWorkerTask(task, preview) {
  if (!task || !preview) return;
  task.start_time = preview.start_time;
  task.end_time = preview.end_time;
  task.modifier = preview.modifier;
  task.counts_for_hours = preview.counts_for_hours;
  if (preview.row_type === 'gap') task.training = false;
  task.baseSkillsByModality = cloneSkillMap(preview.skills_by_modality || {});
  rebuildAddWorkerTaskSkills(task);
}

async function refreshAddWorkerTaskPreview(idx) {
  const task = addWorkerModalState.tasks[idx];
  if (!task || !task.task) return;

  const workerInput = document.getElementById('add-worker-name-input');
  const inputValue = workerInput ? workerInput.value.trim() : '';
  const { id: workerId, fullName } = parseWorkerInput(inputValue);
  const workerValue = fullName || workerId;
  if (!workerValue) return;

  const taskName = task.task;
  const revision = workerInput.dataset.revision;
  const taskConfig = getTaskConfigByName(taskName);
  if (!taskConfig) return;
  const preview = taskConfig.type === 'gap'
    ? buildGapPreviewFromTaskConfig(task.task, taskConfig, getTargetWeekdayName(addWorkerModalState.tab))
    : await fetchTaskPreview(addWorkerModalState.tab, {
        worker: workerValue,
        task: task.task,
        training: true,
        mode: 'new',
      });
  if (workerInput.isConnected && workerInput.value.trim() === inputValue &&
      workerInput.dataset.revision === revision && addWorkerModalState.tasks[idx] === task &&
      task.task === taskName) {
    applyPreviewToAddWorkerTask(task, preview);
  }
}

function setModalAddPreviewState(taskSelect, state) {
  if (document.getElementById('modal-add-task') !== taskSelect) return;
  taskSelect.dataset.previewState = state;
  const form = taskSelect.closest('.edit-modal-add-shift');
  form?.querySelectorAll('input, select, button').forEach(control => {
    if (control === taskSelect) return;
    control.disabled = state !== 'ready'
      || (control.id === 'modal-add-training' && isGapTask(taskSelect.value));
  });
  const retry = document.getElementById('modal-add-preview-retry');
  if (retry) {
    retry.hidden = state !== 'failed';
    retry.disabled = state !== 'failed';
  }
  const status = document.getElementById('modal-add-preview-status');
  if (status) status.textContent = state === 'loading'
    ? window.RadimoUI.text('Loading shift defaults…', 'Schichtvorbelegung wird geladen …')
    : state === 'failed'
      ? window.RadimoUI.text('Defaults could not be loaded. Please retry.', 'Vorbelegung konnte nicht geladen werden. Bitte erneut laden.')
      : '';
}

async function refreshModalAddFormPreview() {
  const { tab, groupIdx } = currentEditEntry || {};
  const group = entriesData[tab]?.[groupIdx];
  if (!group) return;

  const taskSelect = document.getElementById('modal-add-task');
  const taskName = taskSelect?.value;
  const taskConfig = getTaskConfigByName(taskName);
  if (!taskConfig) return;
  const entry = currentEditEntry;
  const requestId = (Number(taskSelect.dataset.previewRequest) || 0) + 1;
  taskSelect.dataset.previewRequest = String(requestId);
  const isCurrent = () => currentEditEntry === entry
    && document.getElementById('modal-add-task') === taskSelect
    && taskSelect.dataset.previewRequest === String(requestId);
  setModalAddPreviewState(taskSelect, 'loading');

  const trainingEl = document.getElementById('modal-add-training');
  const trainingEnabled = taskConfig.type === 'gap' ? false : (trainingEl ? trainingEl.checked : (taskConfig.training !== false));
  try {
    const preview = taskConfig.type === 'gap'
      ? buildGapPreviewFromTaskConfig(taskName, taskConfig, getTargetWeekdayName(tab))
      : await fetchTaskPreview(tab, {
          worker: group.worker,
          task: taskName,
          training: true, // Keep weighted base values available when toggling training.
          mode: 'new',
        });

    if (!isCurrent()) return;
    document.getElementById('modal-add-start').value = preview.start_time;
    document.getElementById('modal-add-end').value = preview.end_time;
    document.getElementById('modal-add-modifier').value = preview.modifier;

    const countsEl = document.getElementById('modal-add-counts-hours');
    if (countsEl) {
      countsEl.checked = preview.counts_for_hours === true;
      updateHoursToggleLabel(countsEl);
    }

    if (trainingEl) {
      trainingEl.checked = trainingEnabled;
      trainingEl.disabled = preview.row_type === 'gap';
      updateTrainingToggleLabel(trainingEl);
    }

    const previewSkills = preview.skills_by_modality || {};
    MODALITIES.forEach(mod => {
      const modKey = mod.toLowerCase();
      SKILLS.forEach(skill => {
        const el = document.getElementById(`modal-add-${modKey}-skill-${skill}`);
        if (!el) return;
        const value = previewSkills[modKey]?.[skill];
        setModalAddSkillValue(el, value !== undefined ? value : 0, trainingEnabled);
      });
    });
    setModalAddPreviewState(taskSelect, 'ready');
  } catch (error) {
    if (!isCurrent()) return;
    setModalAddPreviewState(taskSelect, 'failed');
    throw error;
  }
}

async function onEditShiftTaskChange(shiftIdx, taskName, options = {}) {
  const taskConfig = getTaskConfigByName(taskName);
  if (!taskConfig) return;
  const { tab, groupIdx } = currentEditEntry || {};
  const currentShift = getModalShifts(entriesData[tab]?.[groupIdx])[shiftIdx];
  const trainingEnabled = taskConfig.type === 'gap'
    ? false
    : (options.trainingEnabled !== undefined ? Boolean(options.trainingEnabled) : (currentShift?.training !== false));
  try {
    await refreshEditShiftFromPreview(shiftIdx, taskName, trainingEnabled);
  } catch (error) {
    showMessage('error', error.message);
  }
}

function onEditShiftTrainingChange(shiftIdx, trainingEnabled) {
  const shift = getCurrentModalShift(shiftIdx);
  if (!shift || shift.is_gap_entry) return;

  // Update this shift in place so the other fields and the add-shift form stay intact.
  applyEditPlanDraftShiftTraining(shiftIdx, trainingEnabled);
  updateTrainingToggleLabel(document.getElementById(`edit-shift-${shiftIdx}-training`));
  Object.entries(shift.modalities).forEach(([modKey, data]) => {
    SKILLS.forEach(skill => {
      const control = document.getElementById(`edit-shift-${shiftIdx}-${modKey}-skill-${skill}`);
      if (!control) return;
      const value = data.skills[skill] ?? -1;
      control.value = displaySkillValue(value);
      syncSkillValueControlClass(control, value);
    });
  });
  applyModalEditModeUI();
}

// Delete shift from edit modal
async function deleteShiftFromModal(shiftIdx) {
  const { tab, groupIdx } = currentEditEntry || {};
  const group = entriesData[tab]?.[groupIdx];
  if (!group) return;

  setEditPlanDraftFromGroup(group);
  const shifts = getModalShifts(group);
  const shift = shifts[shiftIdx];
  if (!shift) return;

  const isLastShift = shifts.length === 1;
  const workerLabel = getWorkerDisplayName(group.worker);
  const confirmMessage = isLastShift
    ? window.RadimoUI.text(
      `Delete the last shift for ${workerLabel} (${shift.start_time}–${shift.end_time})? You can add a replacement before saving. Saving without a shift removes this worker from the day’s schedule.`,
      `Letzten Dienst von ${workerLabel} (${shift.start_time}–${shift.end_time}) löschen? Du kannst vor dem Speichern einen neuen Dienst hinzufügen. Speichern ohne Dienst entfernt die Person aus dem Tagesplan.`
    )
    : window.RadimoUI.text(`Delete this shift (${shift.start_time}-${shift.end_time})?`, `Diesen Dienst (${shift.start_time}–${shift.end_time}) löschen?`);

  if (!confirm(confirmMessage)) return;

  const updatedShifts = [...shifts];
  updatedShifts.splice(shiftIdx, 1);
  if (editPlanDraft) {
    editPlanDraft.shifts = updatedShifts;
  }
  renderEditModalContent();
  if (isLastShift) document.getElementById('modal-add-task')?.focus();
}



// Update shift fields in the modal draft
async function updateShiftFromModal(shiftIdx, updates) {
  const { tab, groupIdx } = currentEditEntry || {};
  const group = entriesData[tab]?.[groupIdx];
  if (!group) return;
  updateEditPlanDraftShift(shiftIdx, updates);
  markDraftShiftMaterialized(shiftIdx);
  applyModalEditModeUI();
}

// Update a single skill in the modal draft
async function updateShiftSkillFromModal(shiftIdx, modKey, skill, value) {
  const { tab, groupIdx } = currentEditEntry || {};
  const group = entriesData[tab]?.[groupIdx];
  if (!group) return;

  const shifts = getModalShifts(group);
  const shift = shifts[shiftIdx];
  if (!shift) return;

  const modData = ensureEditPlanDraftModality(shiftIdx, modKey);
  if (!modData) return;
  const normalizedValue = normalizeSkillValueJS(value);
  const effectiveValue = updateEditPlanDraftShiftSkill(shiftIdx, modKey, skill, normalizedValue);
  const hasPersistedRow = Number.isInteger(modData.row_index) && modData.row_index >= 0;
  const hasMaterializedSkill = SKILLS.some(
    skillName => normalizeSkillValueJS(modData.baseSkills?.[skillName] ?? modData.skills?.[skillName]) !== -1
  );
  if (hasPersistedRow || modData.materialize === true || hasMaterializedSkill) {
    markDraftModalityMaterialized(shiftIdx, modKey);
  } else {
    modData.materialize = false;
    pruneSyntheticEmptyEditPlanModalities(shiftIdx);
  }
  const skillSelect = document.getElementById(`edit-shift-${shiftIdx}-${modKey}-skill-${skill}`);
  if (skillSelect && effectiveValue !== null && effectiveValue !== undefined) {
    skillSelect.value = displaySkillValue(effectiveValue);
    syncSkillValueControlClass(skillSelect, effectiveValue);
  }
  updateEditPlanDraftShiftSkills(shiftIdx, { [modKey]: { [skill]: effectiveValue } });
  applyModalEditModeUI();
}

function isValidTimeValue(value) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function commitModalTimeEdit(shiftIdx, field, inputEl) {
  if (!inputEl || !isValidTimeValue(inputEl.value)) return;
  const shift = getCurrentModalShift(shiftIdx);
  if (shift && shift[field] === inputEl.value) return;
  updateShiftFromModal(shiftIdx, { [field]: inputEl.value });
}

function commitModalTimeOnEnter(event, shiftIdx, field, inputEl) {
  if (event.key !== 'Enter') return;
  event.preventDefault();
  if (inputEl) inputEl.blur();
}


function getCurrentModalShift(shiftIdx) {
  const { tab, groupIdx } = currentEditEntry || {};
  const group = entriesData[tab]?.[groupIdx];
  if (!group) return null;
  const shifts = getModalShifts(group);
  return shifts?.[shiftIdx] || null;
}

function reopenEditModalForWorker(tab, workerName, formState = null) {
  const updatedGroupIdx = entriesData[tab]?.findIndex(entry => entry.worker === workerName);
  if (updatedGroupIdx === undefined || updatedGroupIdx < 0) {
    return false;
  }
  const updatedGroup = entriesData[tab]?.[updatedGroupIdx];
  clearEditPlanDraft();
  setEditPlanDraftFromGroup(updatedGroup, { force: true });
  currentEditEntry = {
    tab,
    groupIdx: updatedGroupIdx,
    worker: workerName,
    openedWorkerRevision: updatedGroup?.worker_revision || getWorkerRevision(tab, workerName),
  };
  renderEditModalContent();
  if (formState) {
    restoreModalAddFormState(formState);
  }
  return true;
}

function captureModalState() {
  const modalContent = document.getElementById('modal-content');
  const activeEl = document.activeElement;
  return {
    scrollTop: modalContent ? modalContent.scrollTop : 0,
    activeId: activeEl && activeEl.id ? activeEl.id : null,
    selectionStart: activeEl && typeof activeEl.selectionStart === 'number' ? activeEl.selectionStart : null,
    selectionEnd: activeEl && typeof activeEl.selectionEnd === 'number' ? activeEl.selectionEnd : null
  };
}

function restoreModalState(state) {
  if (!state) return;
  const modalContent = document.getElementById('modal-content');
  if (modalContent && typeof state.scrollTop === 'number') {
    modalContent.scrollTop = state.scrollTop;
  }
  if (state.activeId) {
    const activeEl = document.getElementById(state.activeId);
    if (activeEl && typeof activeEl.focus === 'function') {
      activeEl.focus();
      if (typeof activeEl.setSelectionRange === 'function' && state.selectionStart !== null && state.selectionEnd !== null) {
        activeEl.setSelectionRange(state.selectionStart, state.selectionEnd);
      }
    }
  }
}


// Delete shift inline from quick edit mode
async function deleteShiftInline(tab, groupIdx, shiftIdx) {
  const group = entriesData[tab]?.[groupIdx];
  if (!group) return;

  const shifts = getTableShifts(group);
  const shift = shifts[shiftIdx];
  if (!shift) return;

  if (!confirm(window.RadimoUI.text(`Delete this shift (${shift.start_time}-${shift.end_time})?`, `Diesen Dienst (${shift.start_time}–${shift.end_time}) löschen?`))) return;

  // Queue delete for save, and hide shift from view immediately
  Object.entries(shift.modalities).forEach(([modKey, modData]) => {
    if (modData.row_index === undefined || modData.row_index < 0) return;
    const updateKey = buildInlineChangeKey(tab, modKey, modData.row_index, groupIdx, shiftIdx);
    const key = `delete-${updateKey}`;
    pendingChanges[tab][key] = {
      modality: modKey,
      row_index: modData.row_index,
      groupIdx,
      shiftIdx,
      verify_ppl: group.worker,
      isDelete: true
    };
    delete pendingChanges[tab][updateKey];
  });

  shift.deleted = true;
  updateSaveButtonCount(tab);
  renderTable(tab);
  showMessage('success', 'Shift queued for deletion');
}

// Handle task change in modal add shift section
function setModalAddSkillValue(selectEl, rawValue, trainingEnabled) {
  if (!selectEl) return;
  const normalized = normalizeSkillValueJS(rawValue);
  selectEl.dataset.baseValue = normalized.toString();
  const effectiveValue = applyTrainingToSkillValue(normalized, trainingEnabled);
  selectEl.value = displaySkillValue(effectiveValue);
  syncSkillValueControlClass(selectEl, effectiveValue);
}

function onModalAddSkillChange(selectEl) {
  const trainingEl = document.getElementById('modal-add-training');
  setModalAddSkillValue(selectEl, selectEl?.value, trainingEl ? trainingEl.checked : true);
}

async function onModalAddTrainingChange(trainingEnabled) {
  MODALITIES.forEach(mod => SKILLS.forEach(skill => {
    const control = document.getElementById(`modal-add-${mod.toLowerCase()}-skill-${skill}`);
    if (control) setModalAddSkillValue(control, control.dataset.baseValue ?? control.value, trainingEnabled);
  }));
}

async function onModalTaskChange() {
  const taskSelect = document.getElementById('modal-add-task');
  const option = taskSelect?.options[taskSelect.selectedIndex];
  if (!option || !option.value) {
    return;
  }
  const taskConfig = getTaskConfigByName(option.value);
  const training = document.getElementById('modal-add-training');
  // A gap disables training; a subsequent work task starts with its own default.
  if (training && training.disabled && taskSelect.dataset.previewState === 'ready'
      && taskConfig?.type !== 'gap') training.checked = taskConfig?.training !== false;
  try {
    await refreshModalAddFormPreview();
  } catch (error) {
    showMessage('error', error.message);
  }
}

// Save the current state of the modal add form (to preserve user edits during re-renders)
function saveModalAddFormState() {
  const formState = {};
  const taskSelect = document.getElementById('modal-add-task');
  if (taskSelect) formState.task = taskSelect.value;
  const startInput = document.getElementById('modal-add-start');
  if (startInput) formState.start = startInput.value;
  const endInput = document.getElementById('modal-add-end');
  if (endInput) formState.end = endInput.value;
  const modifierInput = document.getElementById('modal-add-modifier');
  if (modifierInput) formState.modifier = modifierInput.value;
  const countsCheckbox = document.getElementById('modal-add-counts-hours');
  if (countsCheckbox) formState.countsForHours = countsCheckbox.checked;
  const trainingCheckbox = document.getElementById('modal-add-training');
  if (trainingCheckbox) formState.training = trainingCheckbox.checked;

  // Save skill values for all modalities
  formState.skills = {};
  MODALITIES.forEach(mod => {
    const modKey = mod.toLowerCase();
    formState.skills[modKey] = {};
    SKILLS.forEach(skill => {
      const el = document.getElementById(`modal-add-${modKey}-skill-${skill}`);
      if (el) {
        formState.skills[modKey][skill] = {
          value: el.value,
          baseValue: el.dataset.baseValue
        };
      }
    });
  });
  return formState;
}

// Restore the modal add form state (after re-render)
function restoreModalAddFormState(formState) {
  if (!formState) return;
  const taskSelect = document.getElementById('modal-add-task');
  if (taskSelect && formState.task !== undefined) taskSelect.value = formState.task;
  const startInput = document.getElementById('modal-add-start');
  if (startInput && formState.start !== undefined) startInput.value = formState.start;
  const endInput = document.getElementById('modal-add-end');
  if (endInput && formState.end !== undefined) endInput.value = formState.end;
  const modifierInput = document.getElementById('modal-add-modifier');
  if (modifierInput && formState.modifier !== undefined) modifierInput.value = formState.modifier;
  const countsCheckbox = document.getElementById('modal-add-counts-hours');
  if (countsCheckbox && formState.countsForHours !== undefined) {
    countsCheckbox.checked = formState.countsForHours;
    // Update the label styling
    const label = countsCheckbox.parentElement?.querySelector('.hours-toggle-label');
    if (label) {
      label.textContent = formState.countsForHours ? 'Counts' : 'No count';
      label.className = `hours-toggle-label ${formState.countsForHours ? 'counts' : 'no-count'}`;
    }
  }
  const trainingCheckbox = document.getElementById('modal-add-training');
  if (trainingCheckbox && formState.training !== undefined) {
    trainingCheckbox.checked = formState.training;
    updateTrainingToggleLabel(trainingCheckbox);
  }

  // Restore skill values
  if (formState.skills) {
    MODALITIES.forEach(mod => {
      const modKey = mod.toLowerCase();
      const modSkills = formState.skills[modKey] || {};
      SKILLS.forEach(skill => {
        const el = document.getElementById(`modal-add-${modKey}-skill-${skill}`);
        if (el && modSkills[skill] !== undefined) {
          const saved = modSkills[skill];
          if (saved && typeof saved === 'object') {
            el.value = saved.value;
            if (saved.baseValue !== undefined) el.dataset.baseValue = saved.baseValue;
          } else {
            el.value = saved;
            el.dataset.baseValue = saved;
          }
          syncSkillValueControlClass(el);
        }
      });
    });
  }
}

// Initialize modal add-shift form with sensible defaults from config and roster
function initializeModalAddForm() {
  const taskSelect = document.getElementById('modal-add-task');
  if (!taskSelect) return;

  // The dropdown now auto-selects first shift via renderTaskOptionsWithGroups(_, _, true)
  // Call onModalTaskChange to populate times/skills based on the selected task
  if (taskSelect.value) {
    onModalTaskChange();
  } else {
    // No task selected: still populate with roster defaults if present
    // Roster structure is modality-scoped: { modality: { skill: value } }
    const { tab, groupIdx } = currentEditEntry || {};
    const group = entriesData[tab]?.[groupIdx];
    const workerRoster = group ? WORKER_SKILLS[group.worker] : null;
    MODALITIES.forEach(mod => {
      const modKey = mod.toLowerCase();
      const modalitySkills = workerRoster ? (workerRoster[modKey] || {}) : {};
      SKILLS.forEach(skill => {
        const el = document.getElementById(`modal-add-${modKey}-skill-${skill}`);
        if (el) {
          const val = modalitySkills[skill] !== undefined ? modalitySkills[skill] : 0;
          setModalAddSkillValue(el, val, true);
        }
      });
    });
  }
}

// Add shift from modal (staged locally until Save)
async function addShiftFromModal() {
  const { tab, groupIdx } = currentEditEntry || {};
  const group = entriesData[tab]?.[groupIdx];
  if (!group) return;

  const taskSelect = document.getElementById('modal-add-task');
  const taskName = taskSelect?.value;
  if (!taskName) {
    showMessage('error', 'Please pick a role/task');
    return;
  }
  if (taskSelect.dataset.previewState !== 'ready') {
    showMessage('info', window.RadimoUI.text('Wait until the shift defaults have loaded.', 'Bitte warten, bis die Schichtvorbelegung geladen ist.'));
    return;
  }

  // All modalities are always active
  const selectedModalities = MODALITIES.map(m => m.toLowerCase());

  const startTime = document.getElementById('modal-add-start').value;
  const endTime = document.getElementById('modal-add-end').value;
  const modifier = parseFloat(document.getElementById('modal-add-modifier').value) || 1.0;
  const countsHoursEl = document.getElementById('modal-add-counts-hours');
  const countsForHours = countsHoursEl ? countsHoursEl.checked : true;
  const isGap = isGapTask(taskName);
  const taskConfig = getTaskConfigByName(taskName);
  const trainingEl = document.getElementById('modal-add-training');
  const trainingEnabled = isGap ? false : (trainingEl ? trainingEl.checked : (taskConfig?.training !== false));
  const taskKey = (taskName || '').trim();
  const addedShiftKey = `${startTime}-${endTime}-${isGap ? 'gap' : 'shift'}-${taskKey}`;

  if (modalMode === 'edit-plan') {
    if (!editPlanDraft) {
      showMessage('error', 'No edit plan available');
      return;
    }
    const modalities = {};
    selectedModalities.forEach(modKey => {
      const baseSkills = {};
      const skills = {};
      SKILLS.forEach(skill => {
        if (isGap) {
          baseSkills[skill] = -1;
          skills[skill] = -1;
          return;
        }
        const el = document.getElementById(`modal-add-${modKey}-skill-${skill}`);
        const rawValue = normalizeSkillValueJS(el?.dataset.baseValue !== undefined ? el.dataset.baseValue : (el ? el.value : 0));
        baseSkills[skill] = rawValue;
        skills[skill] = applyTrainingToSkillValue(rawValue, trainingEnabled);
      });
      modalities[modKey] = {
        skills,
        baseSkills,
        row_index: -1,
        row_uid: null,
        edit_key: null,
        modifier,
        materialize: true
      };
    });

    editPlanDraft.shifts = [
      ...(editPlanDraft.shifts || []),
      {
        start_time: startTime,
        end_time: endTime,
        modifier,
        counts_for_hours: countsForHours,
        training: trainingEnabled,
        task: taskName,
        row_type: isGap ? 'gap' : 'shift',
        is_gap_entry: isGap,
        modalities,
        timeSegments: [{ start: startTime, end: endTime }],
      }
    ];
    showMessage('success', window.RadimoUI.text(`Added new ${isGap ? 'gap' : 'shift'} for ${getWorkerDisplayName(group.worker)}. Save edits to apply.`, `${isGap ? 'Lücke' : 'Dienst'} für ${getWorkerDisplayName(group.worker)} hinzugefügt. Zum Übernehmen speichern.`));
    lastAddedShiftMeta = { worker: group.worker, shiftKey: addedShiftKey };
    renderEditModalContent();
    return;
  }

  showMessage('error', 'Unexpected modal mode. Reopen the edit dialog and try again.');
}

function onEditGapTypeChange() {
  const select = document.getElementById('edit-gap-type');
  const startInput = document.getElementById('edit-gap-start');
  const endInput = document.getElementById('edit-gap-end');

  if (!select.value) {
    startInput.disabled = true;
    endInput.disabled = true;
    return;
  }

  startInput.disabled = false;
  endInput.disabled = false;

  const option = select.options[select.selectedIndex];
  if (option.value !== 'custom' && option.dataset.times) {
    const times = JSON.parse(option.dataset.times);
    // Use target day based on current tab (today vs tomorrow)
    const { tab } = currentEditEntry || {};
    const targetDay = getTargetWeekdayName(tab || currentTab);
    const parsedTimes = getGapTimeRange({ times }, targetDay);
    if (parsedTimes) {
      const [start, end] = parsedTimes;
      startInput.value = start;
      endInput.value = end;
    }
  }
}

async function saveModalChanges() {
  if (!currentEditEntry) return;

  const { tab, groupIdx } = currentEditEntry;
  const group = entriesData[tab][groupIdx];
  if (!group) return;

  if (modalMode !== 'edit-plan') {
    showMessage('error', 'Unexpected modal mode. Reopen the edit dialog and try again.');
    return;
  }
  if (!editPlanDraft || !editPlanDraft.worker) {
    showMessage('error', 'No edit plan available');
    return;
  }
  const applyEndpoint = tab === 'today'
    ? '/api/live-schedule/apply-worker-plan'
    : '/api/prep-next-day/apply-worker-plan';
  const formState = saveModalAddFormState();
  const modalState = captureModalState();
  try {
    syncEditPlanDraftFromModal();
    pruneSyntheticEmptyEditPlanDraft();
    if (typeof getEditPlanPendingChangeCount === 'function' && getEditPlanPendingChangeCount() === 0) {
      showMessage('info', 'No changes to save');
      applyModalEditModeUI();
      return;
    }
    const persistedShifts = (editPlanDraft.shifts || []).map(serializeWorkerPlanShift);
    const savedWorker = editPlanDraft.worker;
    await postJsonWithSnapshot(tab, applyEndpoint, {
      worker: editPlanDraft.worker,
      shifts: persistedShifts,
      worker_revision: currentEditEntry?.openedWorkerRevision || getWorkerRevision(tab, editPlanDraft.worker),
    }, {
      reloadOnConflict: true,
      includeSnapshotVersion: false,
    });
    clearEditPlanDraft();
    closeModal(true);
    await loadData();
    const savedGroup = entriesData[tab]?.find(item => item.worker === savedWorker);
    const filter = tableFilters[tab] || {};
    if (dataLoaded[tab] && savedGroup && (filter.modality || filter.skill || filter.hideZero)
        && !groupHasActiveSkills(savedGroup, filter)) {
      showMessage('info', window.RadimoUI.text('Saved. This worker is hidden by the current filters.', 'Gespeichert. Die Person wird durch die aktuellen Filter ausgeblendet.'));
    } else {
      showMessage('success', 'Worker entries updated');
    }
  } catch (error) {
    if (error.isConflict) {
      const workerName = editPlanDraft?.worker || group.worker;
      if (reopenEditModalForWorker(tab, workerName, formState)) {
        restoreModalState(modalState);
      }
      return;
    }
    showMessage('error', error.message);
  }
}

function isDraftGapShift(shift) {
  const rowType = String(shift?.row_type || '').toLowerCase();
  return rowType === 'gap' || rowType === 'gap_segment' || shift?.is_gap_entry === true;
}

function syncEditPlanDraftFromModal() {
  if (!currentEditEntry || !editPlanDraft) return;
  const { tab, groupIdx } = currentEditEntry;
  const group = entriesData[tab]?.[groupIdx];
  if (!group) return;
  const shifts = getModalShifts(group);
  shifts.forEach((shift, shiftIdx) => {
    const taskEl = document.getElementById(`edit-shift-${shiftIdx}-task`);
    const startEl = document.getElementById(`edit-shift-${shiftIdx}-start`);
    const endEl = document.getElementById(`edit-shift-${shiftIdx}-end`);
    const modifierEl = document.getElementById(`edit-shift-${shiftIdx}-modifier`);
    const trainingEl = document.getElementById(`edit-shift-${shiftIdx}-training`);
    const countsEl = document.getElementById(`edit-shift-${shiftIdx}-counts-hours`);

    const taskName = taskEl?.value || shift.task || '';
    const taskConfig = getTaskConfigByName(taskName);
    const previousTaskName = String(shift.task || shift.tasks || '').trim();
    const taskSelectionChanged = Boolean(taskEl) && String(taskName || '').trim() !== previousTaskName;
    const currentIsGapShift = isDraftGapShift(shift);
    const shouldTreatAsGap = taskSelectionChanged && taskConfig
      ? taskConfig.type === 'gap'
      : currentIsGapShift;

    const updates = {};
    if (taskName) updates.tasks = taskName;
    if (startEl && isValidTimeValue(startEl.value)) updates.start_time = startEl.value;
    if (endEl && isValidTimeValue(endEl.value)) updates.end_time = endEl.value;
    if (modifierEl) updates.Modifier = parseFloat(modifierEl.value) || 1.0;
    if (trainingEl) updates.training = trainingEl.checked;
    if (countsEl) updates.counts_for_hours = countsEl.checked;

    if (taskSelectionChanged && taskConfig) {
      updates.row_type = shouldTreatAsGap ? 'gap' : 'shift';
      updates.counts_for_hours = shouldTreatAsGap ? getGapCountsForHours(taskName) : Boolean(updates.counts_for_hours);
    }
    if (shouldTreatAsGap) {
      updates.training = false;
    } else if (updates.training !== undefined) {
      updates.training = Boolean(updates.training);
    }

    if (Object.keys(updates).length) {
      updateEditPlanDraftShift(shiftIdx, updates);
    }

    const skillUpdatesByMod = {};
    Object.keys(shift.modalities || {}).forEach(modKey => {
      SKILLS.forEach(skill => {
        const el = document.getElementById(`edit-shift-${shiftIdx}-${modKey}-skill-${skill}`);
        if (!skillUpdatesByMod[modKey]) skillUpdatesByMod[modKey] = {};
        if (shouldTreatAsGap) {
          skillUpdatesByMod[modKey][skill] = updateEditPlanDraftShiftSkill(shiftIdx, modKey, skill, -1, false);
          if (el) el.value = '-1';
          return;
        }
        if (el) {
          const normalizedSkill = normalizeSkillValueJS(el.value);
          skillUpdatesByMod[modKey][skill] = updateEditPlanDraftShiftSkill(
            shiftIdx,
            modKey,
            skill,
            normalizedSkill,
            updates.training !== undefined ? updates.training : shift.training !== false
          );
        }
      });
    });
    if (Object.keys(skillUpdatesByMod).length) {
      updateEditPlanDraftShiftSkills(shiftIdx, skillUpdatesByMod);
    }
  });
}

function closeModal(force = false) {
  const hasDraft = modalMode === 'edit-plan'
    ? hasEditPlanPendingChanges()
    : (modalMode === 'add-worker' && addWorkerModalState.tasks.length > 0);
  if (!force && hasDraft) {
    const discard = confirm(window.RadimoI18n?.language === 'en'
      ? 'Discard the unsaved dialog changes?'
      : 'Ungespeicherte Änderungen in diesem Dialog verwerfen?');
    if (!discard) return;
  }
  document.getElementById('edit-modal').classList.remove('show');
  currentEditEntry = null;
  clearEditPlanDraft();
  if (modalMode === 'add-worker') {
    resetAddWorkerModalState();
  }
  setModalMode('edit');
}

function setModalMode(mode) {
  modalMode = mode;
  const saveButton = document.getElementById('modal-save-button');
  if (!saveButton) return;
  saveButton.disabled = false;
  if (mode === 'add-worker') {
    saveButton.className = 'btn btn-success';
  } else if (mode === 'edit-plan') {
    saveButton.className = 'btn btn-primary';
  } else {
    saveButton.style.display = 'none';
  }
  applyModalEditModeUI();
}

function updateModalSaveButtonLabel() {
  const saveButton = document.getElementById('modal-save-button');
  if (!saveButton) return;

  if (modalMode === 'add-worker') {
    saveButton.textContent = 'Add Worker';
    saveButton.title = '';
    return;
  }

  if (modalMode === 'edit-plan') {
    const changeCount = typeof getEditPlanPendingChangeCount === 'function'
      ? getEditPlanPendingChangeCount()
      : (hasEditPlanPendingChanges() ? 1 : 0);
    saveButton.textContent = changeCount > 0
      ? `Save Edits (${changeCount} change${changeCount !== 1 ? 's' : ''})`
      : 'Save Edits';
    saveButton.title = changeCount > 0 ? 'Pending changes in this edit dialog' : '';
  }
}

function applyModalEditModeUI() {
  const saveButton = document.getElementById('modal-save-button');
  if (saveButton) {
    if (modalMode === 'add-worker') {
      saveButton.style.display = '';
    } else if (modalMode === 'edit-plan') {
      saveButton.style.display = '';
    } else {
      saveButton.style.display = 'none';
    }
  }
  updateModalSaveButtonLabel();
}

function saveModalAction() {
  if (modalMode === 'add-worker') {
    saveAddWorkerModal();
    return;
  }
  if (modalMode === 'edit-plan') {
    saveModalChanges();
    return;
  }
  saveModalChanges();
}

// =============================================
// ADD WORKER MODAL FUNCTIONS
// =============================================

function setupWorkerPicker(input, list) {
  const names = Array.from(document.getElementById('worker-list-datalist')?.options || [],
    option => option.value).sort((a, b) => a.localeCompare(b, 'de', { numeric: true }));
  let active = -1;

  function close() {
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    active = -1;
  }

  function show(query = '') {
    const term = query.trim().toLowerCase();
    const matches = names.filter(name => name.toLowerCase().includes(term));
    close();
    if (!matches.length) return;
    list.replaceChildren(...matches.map((name, index) => {
      const row = document.createElement('div');
      row.id = `worker-option-${index}`;
      row.setAttribute('role', 'option');
      row.textContent = name;
      return row;
    }));
    list.hidden = false;
    list.scrollTop = 0;
    input.setAttribute('aria-expanded', 'true');
  }

  let committed = input.value;
  function commit() {
    if (input.value === committed) {
      if (input.dataset.previewState === 'failed') {
        onAddWorkerNameChange(input.dataset.failedTask ? Number(input.dataset.failedTask) : null);
      }
      return;
    }
    committed = input.value;
    onAddWorkerNameChange();
  }

  function choose(row) {
    input.value = row.textContent;
    close();
    commit();
  }

  input.addEventListener('click', () => {
    if (!list.hidden) return;
    input.select();
    show();
  });
  input.addEventListener('input', () => show(input.value));
  input.addEventListener('blur', close);
  input.addEventListener('change', commit);
  document.getElementById('worker-preview-retry').addEventListener('click', commit);
  list.addEventListener('mousedown', event => event.preventDefault());
  list.addEventListener('click', event => {
    const row = event.target.closest('[role="option"]');
    if (row) choose(row);
  });
  input.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (list.hidden) show();
      if (list.hidden) return;
      list.children[active]?.removeAttribute('aria-selected');
      const last = list.children.length - 1;
      active = event.key === 'ArrowDown' ? Math.min(last, active + 1)
        : active < 0 ? last : Math.max(0, active - 1);
      const row = list.children[active];
      row.setAttribute('aria-selected', 'true');
      input.setAttribute('aria-activedescendant', row.id);
      row.scrollIntoView({ block: 'nearest' });
    } else if (!list.hidden && event.key === 'Escape') {
      event.preventDefault();
      close();
    } else if (!list.hidden && event.key === 'Enter') {
      event.preventDefault();
      if (active >= 0 || list.children.length === 1) choose(list.children[Math.max(0, active)]);
      else close();
    }
  });
}

function openAddWorkerModal(tab) {
  addWorkerModalState.tab = tab;
  addWorkerModalState.tasks = [];
  addWorkerModalState.containerId = 'modal-content';
  // Opening a new dialog must not reuse a previous selection.
  document.getElementById('modal-content').replaceChildren();
  addTaskToAddWorkerModal();
  setModalMode('add-worker');
  document.getElementById('modal-title').textContent = tab === 'today' ? 'Add Worker (Today)' : 'Add Worker (Tomorrow)';
  updatePrepOverlayTop();
  document.getElementById('edit-modal').classList.add('show');
}

function resetAddWorkerModalState() {
  addWorkerModalState.tab = null;
  addWorkerModalState.tasks = [];
  addWorkerModalState.containerId = 'modal-content';
}

function addTaskToAddWorkerModal() {
  // Find default task to prefill (prefer regular shifts over blocker shifts, then gaps)
  const defaultTask =
    TASK_ROLES.find(t => t.type === 'shift' && t.counts_for_hours !== false) ||
    TASK_ROLES.find(t => t.type === 'shift') ||
    TASK_ROLES[0] ||
    {};

  // Get day-specific times from task config
  const targetDay = getTargetWeekdayName(addWorkerModalState.tab || currentTab);
  const initialTaskState = buildAddWorkerTaskState(defaultTask, targetDay);

  addWorkerModalState.tasks.push({
    task: defaultTask.name || '',
    ...initialTaskState
  });
  renderAddWorkerModalContent();
  if (document.getElementById('add-worker-name-input').value.trim()) {
    onAddWorkerNameChange(addWorkerModalState.tasks.length - 1);
  }
}

function removeTaskFromAddWorkerModal(idx) {
  if (addWorkerModalState.tasks.length <= 1) {
    showMessage('error', 'At least one task is required');
    return;
  }
  addWorkerModalState.tasks.splice(idx, 1);
  renderAddWorkerModalContent();
}

async function updateAddWorkerTask(idx, field, value) {
  if (!addWorkerModalState.tasks[idx]) return;
  const task = addWorkerModalState.tasks[idx];
  task[field] = value;

  // If the task changes, update times, modifier, and skill defaults from config.
  if (field === 'task') {
    const taskConfig = getTaskConfigByName(value);
    if (!taskConfig) {
      renderAddWorkerModalContent();
      return;
    }

    const targetDay = getTargetWeekdayName(addWorkerModalState.tab || currentTab);
    Object.assign(task, buildAddWorkerTaskState(taskConfig, targetDay));
    if (document.getElementById('add-worker-name-input')?.value.trim()) {
      await onAddWorkerNameChange(idx);
      return;
    }
  } else if (field === 'training') {
    task.training = Boolean(value);
    rebuildAddWorkerTaskSkills(task);
  }

  renderAddWorkerModalContent();
}

function updateAddWorkerSkill(idx, modality, skill, value) {
  if (!addWorkerModalState.tasks[idx]) return;
  const task = addWorkerModalState.tasks[idx];
  if (!task.baseSkillsByModality) task.baseSkillsByModality = {};
  if (!task.baseSkillsByModality[modality]) task.baseSkillsByModality[modality] = {};
  if (!task.skillsByModality[modality]) task.skillsByModality[modality] = {};

  const raw = (value || '').toString().trim();
  const baseValue = raw === 'w' ? 'w' : (parseInt(raw, 10) || 0);
  task.baseSkillsByModality[modality][skill] = baseValue;
  task.skillsByModality[modality][skill] = applyTrainingToSkillValue(baseValue, task.training !== false);
}

function rebuildAddWorkerTaskSkills(task) {
  if (!task) return;
  const trainingEnabled = task.training !== false;
  const baseSkillsByModality = task.baseSkillsByModality || {};
  const skillsByModality = {};

  MODALITIES.forEach(mod => {
    const modKey = mod.toLowerCase();
    const baseSkills = baseSkillsByModality[modKey] || {};
    skillsByModality[modKey] = {};
    SKILLS.forEach(skill => {
      const baseValue = baseSkills[skill] !== undefined ? baseSkills[skill] : 0;
      skillsByModality[modKey][skill] = applyTrainingToSkillValue(baseValue, trainingEnabled);
    });
  });

  task.skillsByModality = skillsByModality;
}

function createNeutralSkillsByModality(defaultValue = 0) {
  const result = {};
  MODALITIES.forEach(mod => {
    const modKey = mod.toLowerCase();
    result[modKey] = {};
    SKILLS.forEach(skill => {
      result[modKey][skill] = defaultValue;
    });
  });
  return result;
}

function buildAddWorkerTaskState(taskConfig, targetDay) {
  const config = taskConfig || {};
  const isGap = config.type === 'gap';
  const trainingEnabled = isGap ? false : (config.training !== false);
  const countsForHours = isGap ? false : (config.counts_for_hours !== false);
  const modifier = resolveDayModifier(config.modifier, targetDay);
  const baseSkillsByModality = createNeutralSkillsByModality(isGap ? -1 : 0);
  const skillsByModality = cloneSkillMap(baseSkillsByModality);
  const [startTime, endTime] = isGap
    ? (getGapTimeRange(config, targetDay) || ['12:00', '13:00'])
    : (() => {
        const times = getShiftTimes(config, targetDay);
        return [times.start, times.end];
      })();

  return {
    start_time: startTime,
    end_time: endTime,
    modifier,
    counts_for_hours: countsForHours,
    training: trainingEnabled,
    baseSkillsByModality,
    skillsByModality,
  };
}

async function onAddWorkerNameChange(taskIndex = null) {
  const input = document.getElementById('add-worker-name-input');
  const value = input.value.trim();
  const revision = String(Number(input.dataset.revision || 0) + 1);
  input.dataset.revision = revision;
  const current = () => input.isConnected && input.dataset.revision === revision &&
    input.value.trim() === value && modalMode === 'add-worker';

  // Do not save the previous worker's skills while new defaults are loading.
  const save = document.getElementById('modal-save-button');
  const tasks = document.querySelector('#modal-content .worker-tasks');
  const retry = document.getElementById('worker-preview-retry');
  retry.hidden = true;
  save.disabled = true;
  tasks.disabled = true;
  input.dataset.previewState = 'loading';
  if (!value) return;

  try {
    const indices = taskIndex === null ? addWorkerModalState.tasks.map((_, i) => i) : [taskIndex];
    await Promise.all(indices.map(refreshAddWorkerTaskPreview));
    if (!current()) return;
    const focused = document.activeElement === input;
    renderAddWorkerModalContent();
    save.disabled = false;
    if (focused) document.getElementById('add-worker-name-input')?.focus({ preventScroll: true });
  } catch (error) {
    if (!current()) return;
    input.dataset.previewState = 'failed';
    input.dataset.failedTask = taskIndex ?? '';
    retry.hidden = false;
    showMessage('error', error.message);
  }
}

async function saveAddWorkerModal() {
  const workerInput = document.getElementById('add-worker-name-input');
  if (workerInput?.dataset.previewState) return;
  const inputValue = workerInput ? workerInput.value.trim() : '';

  if (!inputValue) {
    showMessage('error', 'Please enter a worker name');
    return;
  }

  // Parse "Full Name (ID)" format to extract the worker ID
  const { id: workerId, fullName } = parseWorkerInput(inputValue);
  const workerLabel = fullName || getWorkerDisplayName(workerId);

  if (addWorkerModalState.tasks.length === 0) {
    showMessage('error', 'Please add at least one task');
    return;
  }

  const { tab, tasks } = addWorkerModalState;
  const workerEndpoint = tab === 'today'
    ? '/api/live-schedule/create-worker-plan'
    : '/api/prep-next-day/create-worker-plan';

  try {
    const shifts = tasks.map(task => {
      const isGap = isGapTask(task.task);
      const trainingEnabled = isGap ? false : (task.training !== false);
      const modalities = {};
      const skillsByModality = task.skillsByModality || {};

      Object.entries(skillsByModality).forEach(([modKey, modSkills]) => {
        modalities[modKey] = {
          skills: { ...(modSkills || {}) },
          row_index: -1,
          row_uid: null,
          edit_key: null,
          materialize: true
        };
      });

      return {
        start_time: task.start_time,
        end_time: task.end_time,
        modifier: task.modifier,
        counts_for_hours: isGap ? task.counts_for_hours === true : task.counts_for_hours !== false,
        training: trainingEnabled,
        task: getTaskPersistedName(task.task),
        row_type: isGap ? 'gap' : 'shift',
        modalities
      };
    });

    await postJsonWithSnapshot(tab, workerEndpoint, {
      worker: workerLabel,
      shifts
    }, {
      reloadOnConflict: true,
    });

    closeModal(true);
    showMessage('success', window.RadimoUI.text(`${getWorkerDisplayName(workerId)} added`, `${getWorkerDisplayName(workerId)} hinzugefügt`));
    await loadData();
  } catch (error) {
    if (error.isConflict) {
      const existingWorker = error.result?.worker;
      if (error.result?.code === 'worker_exists' && existingWorker) {
        await loadTabData(tab);
        setModalMode('edit-plan');
        if (reopenEditModalForWorker(tab, existingWorker)) {
          document.getElementById('modal-title').textContent = `Edit Worker (${tab === 'today' ? 'Today' : 'Tomorrow'})`;
          updatePrepOverlayTop();
          document.getElementById('edit-modal').classList.add('show');
          showMessage('info', window.RadimoUI.text(`${getWorkerDisplayName(existingWorker)} already exists. Opened Edit Worker instead.`, `${getWorkerDisplayName(existingWorker)} existiert bereits. Stattdessen wurde „Bearbeiten“ geöffnet.`));
        }
      }
      return;
    }
    showMessage('error', error.message);
  }
}

function getGapCountsForHours(taskName) {
  const taskConfig = getTaskConfigByName(taskName);
  return taskConfig?.counts_for_hours === true;
}

// =============================================
// END ADD WORKER MODAL FUNCTIONS
// =============================================


// =============================================
// QUICK BREAK NOW FEATURE
// =============================================

/**
 * Add a break (gap) starting NOW for a worker.
 * Uses add-gap API to add gap to existing shifts.
 * Falls back to standalone gap entry if no shift exists at that time.
 * @param {string} tab - 'today' or 'tomorrow'
 * @param {number} gIdx - Group index
 * @param {number} [durationMinutes] - Duration in minutes (optional, defaults to QUICK_BREAK.duration_minutes)
 */
async function onQuickGap30(tab, gIdx, durationMinutes) {
  if (tab === 'tomorrow') {
    showMessage('error', 'Break NOW actions are disabled in prep mode.');
    return;
  }
  if (editMode[tab] || Object.keys(pendingChanges[tab] || {}).length > 0) {
    showMessage('error', 'Exit Quick Edit before adding a break.');
    return;
  }
  const group = entriesData[tab][gIdx];
  if (!group) {
    showMessage('error', 'Invalid worker group');
    return;
  }

  // Get current time (exact minute)
  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const gapStart = formatMinutesToTime(currentMinutes);
  const duration = durationMinutes || QUICK_BREAK.duration_minutes;
  const gapEnd = addMinutes(gapStart, duration);
  const gapType = QUICK_BREAK.gap_type || 'Break';

  // If not in edit mode, show confirmation popup
  if (!editMode[tab]) {
    const msg = window.RadimoUI.text(`Add ${duration}-min break for ${getWorkerDisplayName(group.worker)}?\n\nTime: ${gapStart} - ${gapEnd}`, `${duration}-Min.-Pause für ${getWorkerDisplayName(group.worker)} eintragen?\n\nZeit: ${gapStart}–${gapEnd}`);
    if (!confirm(msg)) return;
  }

  try {
    // Create standalone gap intent rows atomically across modalities.
    const addEndpoint = tab === 'today' ? '/api/live-schedule/add-gap-batch' : '/api/prep-next-day/add-gap-batch';
    const rowIndexByModality = new Map();
    const rowUidByModality = new Map();
    group.allEntries.forEach(entry => {
      if (entry.row_index !== undefined && entry.row_index !== null && entry.row_index >= 0) {
        if (!rowIndexByModality.has(entry.modality)) {
          rowIndexByModality.set(entry.modality, entry.row_index);
          if (entry.row_uid) {
            rowUidByModality.set(entry.modality, entry.row_uid);
          }
        }
      }
    });

    if (rowIndexByModality.size === 0) {
      throw new Error('No existing row index found for this worker; reload and try again.');
    }

    await postJsonWithSnapshot(tab, addEndpoint, {
      row_index_map: Object.fromEntries(rowIndexByModality.entries()),
      row_uid_map: Object.fromEntries(rowUidByModality.entries()),
      verify_ppl: group.worker,
      gap_type: gapType,
      gap_start: gapStart,
      gap_end: gapEnd,
      gap_counts_for_hours: getGapCountsForHours(gapType)
    }, {
      reloadOnConflict: true,
    });

    showMessage('success', window.RadimoUI.text(`Added break (${gapStart}-${gapEnd}) for ${getWorkerDisplayName(group.worker)}`, `Pause (${gapStart}–${gapEnd}) für ${getWorkerDisplayName(group.worker)} eingetragen`));
    await loadData();
  } catch (error) {
    if (error.isConflict) {
      return;
    }
    showMessage('error', error.message || 'Failed to add break');
  }
}

/** Format total minutes to HH:MM string */
function formatMinutesToTime(totalMinutes) {
  const hours = Math.floor(totalMinutes / 60) % 24;
  const mins = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

/** Add minutes to a time string (HH:MM format) */
function addMinutes(timeStr, minutes) {
  const [hours, mins] = timeStr.split(':').map(Number);
  return formatMinutesToTime(hours * 60 + mins + minutes);
}

/** Called from edit modal - shows duration popup */
function onQuickGapFromModal() {
  if (!currentEditEntry) {
    showMessage('error', 'No entry selected');
    return;
  }
  if (modalMode === 'edit-plan') {
    showMessage('info', 'Quick break is disabled in edit mode. Add a gap in the modal list instead.');
    return;
  }
  // Show break duration popup
  updatePrepOverlayTop();
  document.getElementById('break-popup').classList.add('show');
  document.getElementById('break-custom-minutes').value = '';
  clearBreakPresets();
  // Pre-select configured break duration as default
  selectBreakPreset(QUICK_BREAK.duration_minutes);
}

/** Track selected break duration */
let selectedBreakDuration = null;

/** Select a preset duration button */
function selectBreakPreset(minutes) {
  selectedBreakDuration = minutes;
  document.getElementById('break-custom-minutes').value = '';
  // Update button styles
  document.querySelectorAll('.break-presets button').forEach(btn => {
    btn.classList.toggle('selected', btn.textContent.includes(minutes + ' min'));
  });
}

/** Clear preset selection when custom input is used */
function clearBreakPresets() {
  document.querySelectorAll('.break-presets button').forEach(btn => {
    btn.classList.remove('selected');
  });
  selectedBreakDuration = null;
}

/** Close the break duration popup */
function closeBreakPopup() {
  document.getElementById('break-popup').classList.remove('show');
  selectedBreakDuration = null;
}

/** Confirm break duration and execute */
async function confirmBreakDuration() {
  // Get duration from custom input or preset
  const customInput = document.getElementById('break-custom-minutes').value;
  const duration = customInput ? parseInt(customInput, 10) : selectedBreakDuration;

  if (!duration || duration < 1) {
    showMessage('error', 'Please select or enter a break duration');
    return;
  }

  if (!currentEditEntry) {
    showMessage('error', 'No entry selected');
    closeBreakPopup();
    return;
  }

  const { tab, groupIdx } = currentEditEntry;
  const workerName = entriesData[tab]?.[groupIdx]?.worker || null;
  // Close popup, add gap (which calls loadData internally)
  closeBreakPopup();
  await onQuickGap30(tab, groupIdx, duration);
  // Re-render modal to show the new gap (data already loaded by onQuickGap30)
  if (workerName) {
    reopenEditModalForWorker(tab, workerName);
  }
}

// =============================================
// END QUICK BREAK NOW FEATURE
// =============================================


// Load from CSV
async function loadFromCSV(mode, options = {}) {
  const targetDate = mode === 'today' ? null : (document.getElementById('prep-target-date')?.value || prepTargetDate);
  const shouldConfirm = options.confirm !== false;
  const forceCsv = options.forceCsv !== false;

  if (mode === 'today') {
    const hasPendingChanges = Object.keys(pendingChanges.today || {}).length > 0;
    const message = hasPendingChanges
      ? 'Rebuild today from the Master CSV? Unsaved Quick Edit changes are discarded, all live edits of today are replaced and today\'s assignment counters are reset.'
      : 'Rebuild today from the Master CSV? All live edits of today are replaced and today\'s assignment counters are reset.';
    if (shouldConfirm && !window.confirm(window.RadimoI18n?.t(message) || message)) {
      return;
    }
    // Queued Quick Edit changes refer to the old day; they must never be replayed onto the rebuilt one.
    pendingChanges.today = {};
    if (editMode.today) {
      editMode.today = false;
      applyEditModeUI('today');
    }
  } else {
    if (editMode.tomorrow) {
      showMessage('error', 'Exit Quick Edit before reloading the selected date.');
      return;
    }
    const hasPendingChanges = Object.keys(pendingChanges.tomorrow || {}).length > 0;
    const message = hasPendingChanges
      ? window.RadimoUI.text(`Reset ${targetDate || 'the selected day'} from the Master CSV? All planning edits of this day are replaced and unsaved Quick Edit changes are discarded.`, `${targetDate || 'Den gewählten Tag'} aus der Master-CSV zurücksetzen? Alle Planungsänderungen dieses Tages werden ersetzt und ungespeicherte Schnelländerungen verworfen.`)
      : window.RadimoUI.text(`Reset ${targetDate || 'the selected day'} from the Master CSV? All planning edits of this day are replaced.`, `${targetDate || 'Den gewählten Tag'} aus der Master-CSV zurücksetzen? Alle Planungsänderungen dieses Tages werden ersetzt.`);
    if (shouldConfirm && !window.confirm(message)) {
      return;
    }
  }

  const statusId = mode === 'today' ? 'load-status-today' : 'load-status-tomorrow';
  const loadStatus = document.getElementById(statusId);
  loadStatus.textContent = 'Loading...';

  const endpoint = mode === 'today' ? '/load-today-from-master' : '/preload-from-master';
  const payload = targetDate ? { target_date: targetDate } : null;
  if (payload && mode !== 'today') {
    payload.force_csv = forceCsv;
  }

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: payload ? { 'Content-Type': 'application/json' } : undefined,
      body: payload ? JSON.stringify(payload) : undefined,
    });
    const result = await response.json();

  if (response.ok) {
      updatePrepLoadResultLabel(result.message || 'Loaded!', 'success', mode === 'today' ? 'today' : 'tomorrow');
      if (mode === 'next' && result.target_date) {
        setPrepTargetMeta({ dateValue: result.target_date });
        updatePrepTargetUI();
      }
      await loadData();
    } else {
      updatePrepLoadResultLabel(result.error || 'Error', 'error', mode === 'today' ? 'today' : 'tomorrow');
    }
  } catch (error) {
    updatePrepLoadResultLabel(window.RadimoUI.text('Error: ', 'Fehler: ') + error.message, 'error', mode === 'today' ? 'today' : 'tomorrow');
  }
}

// Show message (XSS-safe)
function showMessage(type, message) {
  window.RadimoUI.notify(type, message);
}

function updatePrepOverlayTop() {
  const header = document.querySelector('.app-header');
  if (!header) return;
  const bottom = Math.max(0, header.getBoundingClientRect().bottom);
  document.documentElement.style.setProperty('--prep-overlay-top', `${bottom > 0 ? Math.ceil(bottom + 8) : 0}px`);
}

window.addEventListener('scroll', updatePrepOverlayTop, { passive: true });

// Initialize edit mode UI and load current tab (lazy loading)
updatePrepOverlayTop();
window.addEventListener('resize', updatePrepOverlayTop);
applyEditModeUI(currentTab);
if (currentTab === 'tomorrow') {
  const requestedDate = new URLSearchParams(window.location.search).get('date');
  const validRequest = /^\d{4}-\d{2}-\d{2}$/.test(requestedDate || '')
    && (!prepMinDate || requestedDate >= prepMinDate)
    && requestedDate !== prepTargetDate;
  if (validRequest) {
    document.getElementById('prep-target-date').value = requestedDate;
    onPrepDateInputChange();
  } else {
    loadTabData(currentTab);
  }
  renderPreparedDays();
} else {
  loadTabData(currentTab);
}
if (currentTab === 'today') {
  togglePrepAutoRefresh('today');
}
