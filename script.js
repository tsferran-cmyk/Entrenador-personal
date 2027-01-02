const GOOGLE_CLIENT_ID = window.GOOGLE_CLIENT_ID || 'YOUR_GOOGLE_CLIENT_ID.apps.googleusercontent.com';
const GOOGLE_API_KEY = window.GOOGLE_API_KEY || 'YOUR_GOOGLE_API_KEY';
const USER_KEY = 'fitflow-user';
const DIRECTORY_KEY = 'fitflow-directory';
const DIRECTORY_STATUS_KEY = 'fitflow-directory-status';
const CATALOG_PREFIX_KEY = 'fitflow-catalog-prefix';
const catalogPrefixInput = document.getElementById('catalog-file-prefix');
const catalogPrefix = () => catalogPrefixInput.value.trim() || 'Catàleg exercicis';
const TRAINING_PREFIX_KEY = 'fitflow-training-prefix';
const TRAINING_FILE_KEY = 'fitflow-training-file';
const TRAINING_FILE_VERSION_KEY = 'fitflow-training-file-version';
const WORKOUT_STATE_KEY = 'fitflow-workout-in-progress';
const CALENDAR_MONTH_KEY = 'fitflow-calendar-month';
const CURRENT_REPETITIONS_FILE_NAME = 'Repeticions actuals.xlsx';

const loginScreen = document.getElementById('login-screen');
const appScreen = document.getElementById('app-screen');
const userStatus = document.getElementById('user-status');
const googleLoginHeader = document.getElementById('google-login-header');
const resultPanel = document.getElementById('result-panel');
const resultContent = document.getElementById('result-content');
const directoryInput = document.getElementById('directory-id');
const trainingFilePrefixInput = document.getElementById('training-file-prefix');
const rememberDirectory = document.getElementById('remember-directory');
const directorySettings = document.getElementById('directory-settings');
const directorySettingsButton = document.getElementById('directory-settings-button');
const directorySettingsAlert = document.getElementById('directory-settings-alert');
const directoryValidationResult = document.getElementById('directory-validation-result');
const closeDirectorySettings = document.getElementById('close-directory-settings');
const quizPanel = document.getElementById('quiz-panel');
const workoutScreen = document.getElementById('workout-screen');
const calendarPanel = document.getElementById('calendar-panel');
const exerciseDialog = document.getElementById('exercise-dialog');
const finishDialog = document.getElementById('finish-dialog');
const emptyExerciseDialog = document.getElementById('empty-exercise-dialog');
const replaceExerciseDialog = document.getElementById('replace-exercise-dialog');
const skipExerciseDialog = document.getElementById('skip-exercise-dialog');
const resumeWorkoutDialog = document.getElementById('resume-workout-dialog');
const proposedFields = document.getElementById('proposed-fields');
const painFields = document.getElementById('pain-fields');
const generatedWorkoutCountFields = document.getElementById('generated-workout-count-fields');

let accessToken = null;
let tokenClient = null;
let directorySettingsOpen = false;
let workoutTimer = null;
let workoutStartedAt = null;
let workoutExercises = [];
let currentExerciseIndex = 0;
let currentSeriesIndex = 0;
let workoutTotalSeconds = 1800;
let catalogExercises = [];
let workoutCriteria = null;
let workoutSetupMessage = '';
let workoutLogFile = null;
let workoutLogHeaders = [];
let workoutSessionId = '';
let workoutDay = '';
let workoutMode = 'propio';
let workoutPlanMonth = '';
let loadedMonthlySpec = null;
let excludedReplacementIds = new Set();
let calendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);

const trainingMap = {
  cardio: { label: 'Cardio' },
  forca: { label: 'Força' },
  mobilitat: { label: 'Mobilitat' },
  forcaMobilitat: { label: 'Força + mobilitat' }
};

const focusMap = {
  superior: 'part superior',
  core: 'core',
  inferior: 'part inferior',
  fullbody: 'cos sencer',
  recuperacio: 'recuperació i mobilitat'
};

function showApp() {
  if (loginScreen) loginScreen.classList.add('hidden');
  if (appScreen) appScreen.classList.remove('hidden');
  if (googleLoginHeader) {
    googleLoginHeader.classList.toggle('hidden', !!localStorage.getItem(USER_KEY));
  }
}

function showLogin() {
  if (appScreen) appScreen.classList.add('hidden');
  if (loginScreen) loginScreen.classList.remove('hidden');
  if (googleLoginHeader) {
    googleLoginHeader.classList.remove('hidden');
  }
}

function setAccessStatus(isAuthenticated) {
  if (!userStatus) return;

  if (isAuthenticated) {
    userStatus.textContent = 'Autenticat';
    userStatus.classList.remove('offline');
    userStatus.classList.add('online');
    return;
  }

  userStatus.textContent = 'No autenticat';
  userStatus.classList.remove('online');
  userStatus.classList.add('offline');
}

function setUser(user) {
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  userStatus.textContent = `Autenticat: ${user.name}`;
  userStatus.classList.remove('offline');
  userStatus.classList.add('online');
}

function clearUser() {
  localStorage.removeItem(USER_KEY);
  sessionStorage.removeItem(driveSessionKey);
  accessToken = null;
  setAccessStatus(false);
  showLogin();
}

function hasValidDirectory() {
  return Boolean(directoryInput?.value.trim())
    && localStorage.getItem(DIRECTORY_STATUS_KEY) === 'valid';
}

function setDirectoryStatus(isValid) {
  if (isValid) {
    localStorage.setItem(DIRECTORY_STATUS_KEY, 'valid');
    directorySettingsAlert?.classList.add('hidden');
    return;
  }

  localStorage.setItem(DIRECTORY_STATUS_KEY, 'invalid');
  directorySettingsAlert?.classList.remove('hidden');
}

function updateDirectoryFlow(openSettings = false) {
  const validDirectory = hasValidDirectory();
  directorySettingsAlert?.classList.toggle('hidden', validDirectory);

  if (openSettings) {
    directorySettingsOpen = true;
    directorySettings?.classList.remove('hidden');
    quizPanel?.classList.add('hidden');
    directorySettingsButton?.setAttribute('aria-expanded', 'true');
    return;
  }

  if (validDirectory) {
    if (directorySettingsOpen) {
      directorySettings?.classList.remove('hidden');
      quizPanel?.classList.add('hidden');
      directorySettingsButton?.setAttribute('aria-expanded', 'true');
      return;
    }

    directorySettings?.classList.add('hidden');
    quizPanel?.classList.remove('hidden');
    directorySettingsButton?.setAttribute('aria-expanded', 'false');
    return;
  }

  directorySettings?.classList.remove('hidden');
  directorySettingsOpen = true;
  directorySettingsButton?.setAttribute('aria-expanded', 'true');
  if (!validDirectory) {
    quizPanel?.classList.add('hidden');
  }
}

function loadDirectoryPreference() {
  const saved = localStorage.getItem(DIRECTORY_KEY);
  catalogPrefixInput.value = localStorage.getItem(CATALOG_PREFIX_KEY) || '';
  const savedPrefix = localStorage.getItem(TRAINING_PREFIX_KEY);
  if (saved) {
    directoryInput.value = saved;
    rememberDirectory.checked = true;
  }
  if (savedPrefix) {
    trainingFilePrefixInput.value = savedPrefix;
  }
}

function saveDirectoryPreference() {
  const directoryValue = directoryInput.value.trim();
  if (!directoryValue) {
    directoryValidationResult.innerHTML = '<strong>Falta el directori.</strong><br />Indica una URL o ID de Google Drive.';
    showWarning(directoryValidationResult.innerText || directoryValidationResult.textContent);
    setDirectoryStatus(false);
    updateDirectoryFlow(true);
    return;
  }

  if (rememberDirectory.checked) {
    localStorage.setItem(DIRECTORY_KEY, directoryValue);
    localStorage.setItem(CATALOG_PREFIX_KEY, catalogPrefix());
    localStorage.setItem(TRAINING_PREFIX_KEY, trainingFilePrefixInput.value.trim() || 'entrenament');
  } else {
    localStorage.removeItem(DIRECTORY_KEY);
    localStorage.removeItem(CATALOG_PREFIX_KEY);
    localStorage.removeItem(TRAINING_PREFIX_KEY);
    localStorage.removeItem(TRAINING_FILE_KEY);
  }

  validateDriveDirectory(directoryValue);
}

function toggleModeFields() {
  const mode = document.querySelector('input[name="mode"]:checked')?.value || 'propio';
  proposedFields.classList.toggle('hidden', mode === 'propio');
  generatedWorkoutCountFields?.classList.toggle('hidden', mode !== 'auto-generat');
  togglePainFields();
  updateWorkoutAllocationFields();
  if (catalogExercises.length) updateCatalogZones(catalogExercises);
  if (mode === 'auto-generat') void refreshMonthlyEntry();
  else { monthlyEntryRequest++; syncMonthlyEntryUi(); }
}

function trainingCalendar(date = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en', {
    timeZone: 'Europe/Madrid', year: 'numeric', month: 'numeric', day: 'numeric'
  }).formatToParts(date).map(part => [part.type, part.value]));
  const year = Number(parts.year), month = Number(parts.month), day = Number(parts.day);
  return { year, month, day, key: `${year}.${String(month).padStart(2, '0')}`,
    remaining: new Date(Date.UTC(year, month, 0)).getUTCDate() - day + 1 };
}

function monthlyAllocationCounts(formData) {
  const integer = (name, defaultZero = false) => {
    const raw = formData.get(name);
    if (raw === null && defaultZero) return 0;
    const value = Number(raw);
    if (raw === null || String(raw).trim() === '' || !Number.isInteger(value) || value < 0 || value > 31)
      throw new Error('Indica un nombre enter de dies entre 0 i 31 a tots els camps.');
    return value;
  };
  const total = integer('generatedWorkoutCount');
  if (total < 1) throw new Error('Cal demanar almenys un dia d’entrenament.');
  const types = { forca: integer('daysForca'), mobilitat: integer('daysMobilitat'), cardio: integer('daysCardio') };
  const zones = types.forca ? {
    superior: integer('daysSuperior'), inferior: integer('daysInferior'), core: integer('daysCore'), fullbody: integer('daysFullbody'),
    superiorInferior: integer('daysSuperiorInferior', true), superiorCore: integer('daysSuperiorCore', true), inferiorCore: integer('daysInferiorCore', true)
  } : {};
  return { total, types, zones, typeDays: Object.values(types).reduce((sum, days) => sum + days, 0),
    strengthDays: Object.values(zones).reduce((sum, days) => sum + days, 0) };
}

// Build a repeating cycle. Temporary gaps represent unavoidable overlaps:
// each is removed once the order has been found, never added to the plan.
function orderMonthlyRoutines(routines) {
  if (routines.length < 3) return routines;
  const bits = { superior: 1, inferior: 2, core: 4, fullbody: 7 };
  const mask = routine => routine.focus.reduce((value, zone) => value | bits[zone], 0);
  const counts = Array(8).fill(0);
  for (const routine of routines) counts[mask(routine)]++;
  // Each set contains mutually conflicting days (one shared zone, or
  // any two multi-zone days). All need distinct separators in a cycle.
  const conflicts = [[1,3,5,7], [2,3,6,7], [4,5,6,7], [3,5,6,7]];
  const total = group => group.reduce((sum, type) => sum + counts[type], 0);
  // A two-zone day can only border the complementary single zone
  // or a day with no assigned strength zone. Full-body needs the latter.
  const pairs = [[3,4], [5,2], [6,1]];
  const needed = counts[7] + pairs.reduce((n,[pair,single]) => n + Math.max(0, counts[pair] - counts[single]), 0);
  const size = routines.length;
  const first = mask(routines[0]);
  const priority = [...new Set([...routines.map(mask), 0])];
  const minGaps = Math.max(0, needed - counts[0], 2 * Math.max(...conflicts.map(total)) - size);
  for (let gaps = minGaps; gaps <= size; gaps++) {
    counts[0] += gaps;
    counts[first]--;
    const path = [first], failed = new Set();
    function arrange(left) {
      const last = path.at(-1);
      if (!left) return !(last & first);
      // Each remaining day needs two neighbours, the two ends only one.
      // An equal pair/single block needs an outside link to avoid a subcycle.
      const degree = i => 2 * counts[i] + Number(first === i) + Number(last === i);
      const demand = degree(7) + pairs.reduce((n,[pair,single]) => {
        const a = degree(pair), b = degree(single);
        const isolated = a && a === b && a+b < 2*(left+1);
        return n + (isolated ? 1 : Math.max(0,a-b));
      }, 0);
      if (demand > degree(0)) return false;
      const key = last + ':' + counts.join(',');
      if (failed.has(key)) return false;
      for (const group of conflicts) {
        const ends = Number(group.includes(first)) + Number(group.includes(last));
        if (2 * total(group) + ends > left + 1) return false;
      }
      // Prefer the least recently visited zones among compatible days.
      const choices = priority.filter(i => counts[i] && !(last & i));
      choices.sort((a,b) => path.lastIndexOf(a) - path.lastIndexOf(b));
      for (const next of choices) {
        counts[next]--;
        path.push(next);
        if (arrange(left - 1)) return true;
        path.pop();
        counts[next]++;
      }
      failed.add(key);
      return false;
    }
    if (arrange(size + gaps - 1)) {
      const remaining = [...routines];
      const result = path.map(type => {
        const i = remaining.findIndex(routine => mask(routine) === type);
        return i < 0 ? null : remaining.splice(i, 1)[0];
      });
      const boundary = result.lastIndexOf(null) + 1;
      return result.slice(boundary).concat(result.slice(0, boundary)).filter(Boolean);
    }
    counts[first]++;
    counts[0] -= gaps;
  }
  return routines;
}

function monthlyPlanSpec(formData, date, checkCapacity = true) {
  const calendar = trainingCalendar(date);
  const { total, types, zones, typeDays, strengthDays } = monthlyAllocationCounts(formData);
  if (checkCapacity && total > calendar.remaining)
    throw new Error(`Només queden ${calendar.remaining} dies disponibles aquest mes, inclòs avui. No es poden generar ${total} entrenaments.`);
  if (typeDays !== total)
    throw new Error(`Els dies de força, mobilitat i càrdio han de sumar ${total}.`);
  if (strengthDays !== types.forca)
    throw new Error(`Els dies de les zones corporals han de sumar ${types.forca}, el total de dies de força.`);
  const routines = [];
  const combinations = { superiorInferior: ['superior', 'inferior'], superiorCore: ['superior', 'core'], inferiorCore: ['inferior', 'core'] };
  for (const [zone, count] of Object.entries(zones)) for (let i = 0; i < count; i++) routines.push({ trainingType: 'forca', focus: combinations[zone] || [zone] });
  for (const type of ['mobilitat', 'cardio']) for (let i = 0; i < types[type]; i++) routines.push({ trainingType: type, focus: [] });
  return { month: calendar.key, total, types, zones, routines: orderMonthlyRoutines(routines),
    duration: Number(formData.get('duration') || 30), hasEquipment: formData.get('hasEquipment') === 'si',
    painZones: formData.get('hasPain') === 'si' ? formData.getAll('painZone').sort() : [] };
}

function monthlyPlanSignature(spec) {
  if (!spec) return '';
  // New zero-day options must not invalidate an existing single-zone plan.
  const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object'
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
  // The ordering is derived. Keep existing files and their logged day numbers intact.
  const { generationId, routines, ...settings } = spec;
  return JSON.stringify(canonical({ ...settings, zones: Object.fromEntries(Object.entries(spec.zones).filter(([, days]) => days > 0)) }));
}

function updateWorkoutAllocationFields() {
  const form = document.getElementById('trainer-form');
  if (!form) return;
  syncMonthlyEntryUi();
  const monthly = form.elements.mode.value === 'auto-generat';
  const existing = monthly && monthlyEntryOwnsForm();
  form.querySelector('button[type="submit"]').classList.toggle('hidden', existing);
  if (existing) {
    proposedFields.classList.add('hidden');
    proposedFields.querySelectorAll('input').forEach(input => input.disabled = true);
    return;
  }
  proposedFields.classList.toggle('hidden', form.elements.mode.value === 'propio');
  proposedFields.querySelectorAll('input').forEach(input => input.disabled = false);
  const single = form.elements.mode.value === 'pim-pam';
  const strength = single && form.elements.trainingType.value === 'forca';
  const show = (id, visible) => {
    const element = document.getElementById(id);
    if (!element) return;
    element.classList.toggle('hidden', !visible);
    element.querySelectorAll('input').forEach(input => input.disabled = !visible);
  };
  show('generated-workout-count-fields', monthly);
  show('monthly-type-fields', monthly);
  show('single-type-fields', single);
  show('monthly-strength-fields', monthly && Number(form.elements.daysForca.value) > 0);
  show('single-strength-fields', strength);
  const calendar = trainingCalendar();
  document.getElementById('generated-workout-count').max = calendar.remaining;
  document.getElementById('monthly-days-notice').textContent = `Mes ${calendar.key}: queden ${calendar.remaining} dies, inclòs avui. El pla caduca en acabar el mes.`;
  const status = document.getElementById('allocation-status');
  let valid = true;
  if (monthly) {
    const typeStatus = document.getElementById('monthly-type-total');
    const strengthStatus = document.getElementById('monthly-strength-total');
    typeStatus.textContent = ''; strengthStatus.textContent = '';
    try {
      const data = new FormData(form);
      const counts = monthlyAllocationCounts(data);
      typeStatus.textContent = `Modalitats: ${counts.typeDays} de ${counts.total} dies totals.`;
      strengthStatus.textContent = `Zones de força: ${counts.strengthDays} de ${counts.types.forca} dies de força.`;
      typeStatus.classList.toggle('allocation-error', counts.typeDays !== counts.total);
      strengthStatus.classList.toggle('allocation-error', counts.strengthDays !== counts.types.forca);
      document.getElementById('monthly-type-fields').querySelectorAll('input').forEach(input => input.max = counts.total);
      document.getElementById('monthly-strength-fields').querySelectorAll('input').forEach(input => input.max = counts.types.forca);
      const spec = monthlyPlanSpec(data, undefined, false);
      const existing = monthlyPlanSignature(spec) === monthlyPlanSignature(loadedMonthlySpec);
      if (!existing) monthlyPlanSpec(data);
      document.getElementById('generated-workout-count').max = existing ? Math.max(calendar.remaining, spec.total) : calendar.remaining;
      status.textContent = existing ? `Pla d’aquest mes ja creat: ${spec.total} dies.` : `Distribució correcta: ${spec.total} dies.`;
    }
    catch (error) { status.textContent = error.message; valid = false; }
  } else status.textContent = '';
  form.querySelector('button[type="submit"]').disabled = !valid;
}

function strengthExerciseRegion(exercise) {
  return normalizeBodyRegion((!exercise.catalogRegionInferred && exercise['Zona corporal']) || exercise.bodyRegion || inferCatalogRegion(catalogGroups(exercise, 'forca')));
}

function isAlternatingStrength(criteria) {
  return criteria.trainingType === 'forca' && (criteria.focus.length > 1 || criteria.focus.includes('fullbody'));
}

function routineExerciseSignature(items, trainingType) {
  return `${trainingType}:` + items.map(item => item.exercise.ID).sort().join('|');
}

function* exerciseCombinations(items, count, start = 0, chosen = []) {
  if (chosen.length === count) { yield [...chosen]; return; }
  for (let i = start; i <= items.length - (count - chosen.length); i++) {
    chosen.push(items[i]);
    yield* exerciseCombinations(items, count, i + 1, chosen);
    chosen.pop();
  }
}

function exerciseMinutes(exercise) {
  const level = normalizeColumnName(exercise.Dificultat || '');
  if (['facil', 'inicial'].includes(level)) return 3;
  if (['dificil', 'avancat'].includes(level)) return 7;
  return 5;
}

function exerciseLevel(exercise) {
  return { 3: 'Fàcil', 5: 'Intermedi', 7: 'Difícil' }[exerciseMinutes(exercise)];
}

function catalogPhase(exercise) {
  const tags = normalizeColumnName([exercise.Fase, exercise.Etiquetes].join(' '));
  if (/estir|cool|tornada/.test(tags)) return 'Estiraments';
  if (/escalf|warm|activacio/.test(tags) && exerciseMinutes(exercise) === 3) return 'Escalfament';
  return 'Entrenament principal';
}

function phaseOrder(exercise) {
  return { Escalfament: 0, 'Entrenament principal': 1, Estiraments: 2 }[catalogPhase(exercise)];
}

// Search costs, not exercise permutations. A 15-minute block has at most
// four slots; equal-cost exercises in a zone are interchangeable for timing.
function timedSlots(buckets, duration, offset) {
  const slots = [];
  const counts = new Map();
  for (let block = 1; block <= duration / 15; block++) {
    let best = [], bestMinutes = 0, bestRank = Infinity;
    const path = [];
    function explore(minutes, easy, rank) {
      // Treat 14 and 15 minutes alike so the ranking can favour 3 easy + 1 intermediate.
      const filled = easy === 3 && minutes === 14 ? 15 : minutes;
      if (filled > bestMinutes || (filled === bestMinutes && rank < bestRank)) {
        bestMinutes = filled;
        bestRank = rank;
        best = [...path];
      }
      const zone = buckets[(offset + slots.length + path.length) % buckets.length];
      for (const [cost, group] of zone) {
        if (minutes + cost > 15 || (cost === 3 && easy === 3)) continue;
        const index = counts.get(group) || 0;
        if (index >= group.length) continue;
        counts.set(group, index + 1);
        path.push({ group, block });
        explore(minutes + cost, easy + Number(cost === 3), rank + group[index].rank);
        path.pop();
        counts.set(group, index);
      }
    }
    explore(0, 0, 0);
    if (!best.length) break;
    for (const slot of best) {
      counts.set(slot.group, (counts.get(slot.group) || 0) + 1);
      slots.push(slot);
    }
  }
  return slots;
}

function spaceMuscleGroups(items) {
  const muscles = new Map(items.map(({ exercise }) => [exercise,
    new Set((exercise['Grups musculars'] || exercise['Zones principals'] || '')
      .split(/[;,]/).map(name => normalizeColumnName(name)).filter(Boolean))
  ]));
  // Compare successive visits to this region, including across block boundaries.
  function repeats() {
    let total = 0;
    for (let i = 1; i < items.length; i++) {
      const previous = muscles.get(items[i - 1].exercise);
      for (const muscle of muscles.get(items[i].exercise)) {
        if (previous.has(muscle)) total++;
      }
    }
    return total;
  }
  function swap(a, b) {
    [a.exercise, b.exercise] = [b.exercise, a.exercise];
  }
  let score = repeats();
  while (score) {
    let best = null;
    for (let i = 0; i < items.length; i++) {
      const a = items[i];
      for (let j = i + 1; j < items.length; j++) {
        const b = items[j];
        if (a.phase !== b.phase) continue;
        if (a.block !== b.block && exerciseMinutes(a.exercise) !== exerciseMinutes(b.exercise)) continue;
        swap(a, b);
        const candidate = repeats();
        swap(a, b);
        if (candidate < score) {
          score = candidate;
          best = [a, b];
        }
      }
    }
    if (!best) break;
    swap(...best);
  }
}

function selectTimedRoutine(pool, duration, zones, used, trainingType) {
  const buckets = zones.map(zone => {
    const groups = new Map();
    pool.forEach((exercise, rank) => {
      if (zone && strengthExerciseRegion(exercise) !== zone) return;
      const cost = exerciseMinutes(exercise);
      if (!groups.has(cost)) groups.set(cost, []);
      groups.get(cost).push({ exercise, rank, assignedRegion: zone });
    });
    return groups;
  });
  const missing = zones.filter((zone, i) => !buckets[i].size);
  if (missing.length) throw new Error(`Falten exercicis de força de ${missing.map(zone => focusMap[zone]).join(' i ')} amb els filtres indicats. No es poden alternar les zones.`);
  const options = zones.map((_, offset) => timedSlots(buckets, duration, offset));
  const minutes = slots => slots.reduce((sum, slot) => sum + exerciseMinutes(slot.group[0].exercise), 0);
  options.sort((a,b) => minutes(b) - minutes(a));
  for (const slots of options) {
    if (!slots.length || slots.length < zones.length) continue;
    const groups = [...new Set(slots.map(slot => slot.group))];
    const chosen = new Map();
    function select(index) {
      if (index < groups.length) {
        const group = groups[index];
        const count = slots.filter(slot => slot.group === group).length;
        for (const items of exerciseCombinations(group, count)) {
          // Within one cost and region, phases can move across blocks.
          chosen.set(group, items.sort((a,b) => phaseOrder(a.exercise) - phaseOrder(b.exercise)));
          const result = select(index + 1);
          if (result) return result;
        }
        return null;
      }
      const positions = new Map();
      const result = slots.map(({ group, block }) => {
        const position = positions.get(group) || 0;
        positions.set(group, position + 1);
        const { exercise, assignedRegion } = chosen.get(group)[position];
        return { exercise, assignedRegion, block, phase: catalogPhase(exercise) };
      });
      if (used.has(routineExerciseSignature(result, trainingType))) return null;
      // Reorder only within a time block and assigned region, keeping alternation.
      for (const block of new Set(result.map(item => item.block))) {
        for (const zone of zones) {
          const indices = result.flatMap((item,i) => item.block === block && item.assignedRegion === zone ? [i] : []);
          const sorted = indices.map(i => result[i]).sort((a,b) => phaseOrder(a.exercise) - phaseOrder(b.exercise));
          indices.forEach((i,j) => { result[i] = sorted[j]; });
        }
      }
      // Dual-purpose activation exercises are main work after the initial warm-up.
      let started = false;
      for (const item of result) {
        if (item.phase !== 'Escalfament') started = true;
        if (started && item.phase === 'Escalfament' && /entrenament|principal/.test(normalizeColumnName(item.exercise.Fase)))
          item.phase = 'Entrenament principal';
      }
      for (const zone of zones) {
        spaceMuscleGroups(result.filter(item => item.assignedRegion === zone));
      }
      return result;
    }
    const result = select(0);
    if (result) return result;
  }
  throw new Error('El catàleg no permet generar més entrenaments diferents amb aquesta distribució. Redueix els dies o amplia el catàleg.');
}

function chooseAlternatingExercises(pool, duration, focus, used = new Set()) {
  const zones = focus.includes('fullbody') ? ['superior', 'inferior', 'core'] : [...new Set(focus)];
  const eligible = preferenceOrder(pool.filter(item => zones.includes(strengthExerciseRegion(item))));
  const result = selectTimedRoutine(eligible, duration, zones, used, 'forca');
  if (result.length < eligible.length && result.at(-1).block < duration / 15)
    throw new Error('No hi ha prou exercicis de cada zona per mantenir l’alternança amb aquesta durada. Redueix la durada o amplia el catàleg.');
  return result;
}

function monthlyPlanRows(catalog, spec, repetitions) {
  const headers = ['Numero', 'Tipus', 'Exercici', 'Sèries', 'Repeticions', 'Pes', 'Material', 'Material opcional', 'Descripció', 'Link', 'Exercici ID', 'Zona corporal', 'Zones principals', 'Zones secundàries', 'Fase', 'Modalitat', 'Grups musculars', 'Grups articulars', 'Modalitat assignada', 'Zona assignada', 'Mes del pla', 'Configuració del pla', 'Zona de l’exercici', 'Dificultat', 'Bloc de 15 min'];
  const rows = [], used = new Set();
  spec.routines.forEach((routine, index) => {
    const criteria = { ...routine, hasEquipment: spec.hasEquipment, painZones: spec.painZones };
    const pool = catalog.filter(exercise => canSuggest(exercise) && exerciseMatchesCriteria(exercise, criteria));
    if (!pool.length) throw new Error(`No hi ha exercicis per al dia ${index + 1}: ${trainingMap[routine.trainingType].label}${routine.focus.length ? ` (${routine.focus.map(zone => focusMap[zone]).join(' + ')})` : ''}, amb els filtres indicats.`);
    const selected = isAlternatingStrength(criteria)
      ? chooseAlternatingExercises(pool, spec.duration, routine.focus, used)
      : chooseWorkoutExercises(pool, spec.duration, false, used, routine.trainingType);
    used.add(routineExerciseSignature(selected, routine.trainingType));
    selected.forEach(({ exercise, phase, assignedRegion, block }) => {
      const mapped = applyCurrentRepetition({ id: exercise.ID, nameCa: exercise['Nom CA'] }, repetitions.rows, repetitions.headers);
      rows.push([index + 1, `${phase} - ${trainingMap[routine.trainingType].label}`, exercise['Nom CA'], mapped.totalSeries || 1, mapped.reps || '', mapped.weight || '', exercise['Material requerit'], exercise['Material opcional'] || '', exercise['Instruccions CA'], exercise.Link, exercise.ID, inferCatalogRegion(catalogGroups(exercise, routine.trainingType)), catalogGroups(exercise, routine.trainingType), exercise['Zones secundàries'] || '', phase, exercise.Modalitat, exercise['Grups musculars'], exercise['Grups articulars'], routine.trainingType, routine.focus.join(';'), spec.month, JSON.stringify(spec), assignedRegion || '', exerciseLevel(exercise), block]);
    });
  });
  return [headers, ...rows];
}

async function restoreMonthlyPlanSettings(files) {
  loadedMonthlySpec = null;
  const file = files.find(item => item.name === getCurrentMonthAutoFileName());
  if (!file) return;
  const rows = await readSpreadsheetRows(file);
  const column = rows[0]?.indexOf('Configuració del pla');
  if (!(column >= 0) || !rows[1]?.[column]) return;
  const spec = JSON.parse(rows[1][column]);
  if (spec.month !== trainingCalendar().key || !spec.types || !spec.zones) return;
  const form = document.getElementById('trainer-form');
  const values = { generatedWorkoutCount: spec.total, daysForca: spec.types.forca, daysMobilitat: spec.types.mobilitat, daysCardio: spec.types.cardio,
    daysSuperior: spec.zones.superior || 0, daysInferior: spec.zones.inferior || 0, daysCore: spec.zones.core || 0, daysFullbody: spec.zones.fullbody || 0,
    daysSuperiorInferior: spec.zones.superiorInferior || 0, daysSuperiorCore: spec.zones.superiorCore || 0, daysInferiorCore: spec.zones.inferiorCore || 0,
    duration: spec.duration, hasEquipment: spec.hasEquipment ? 'si' : 'no', hasPain: spec.painZones.length ? 'si' : 'no' };
  for (const [name, value] of Object.entries(values)) form.elements[name].value = String(value);
  if (!catalogExercises.length) catalogExercises = await loadExerciseCatalog();
  updateCatalogZones(catalogExercises, Object.keys(spec.types).filter(type => spec.types[type] > 0));
  form.querySelectorAll('[name="painZone"]').forEach(input => input.checked = spec.painZones.some(zone => normalizeColumnName(zone) === normalizeColumnName(input.value)));
  loadedMonthlySpec = spec;
  togglePainFields();
  updateWorkoutAllocationFields();
}

function togglePainFields() {
  const hasPain = document.querySelector('input[name="hasPain"]:checked')?.value === 'si';
  painFields?.classList.toggle('hidden', !hasPain);
}

function updateCatalogZones(exercises, requestedTypes) {
  const form = document.getElementById('trainer-form');
  const monthly = form?.elements.mode.value === 'auto-generat';
  const types = requestedTypes || (monthly
    ? [['forca', 'daysForca'], ['mobilitat', 'daysMobilitat'], ['cardio', 'daysCardio']].filter(([, name]) => Number(form.elements[name].value) > 0).map(([type]) => type)
    : [form?.elements.trainingType.value || 'forca']);
  const container = document.getElementById('catalog-zones');
  if (!container) return;
  const checked = new Set([...container.querySelectorAll('input:checked')].map(input => normalizeColumnName(input.value)));
  const zones = new Set(exercises.flatMap(exercise => types.flatMap(type => catalogGroups(exercise, type).split(/[;,/]/).map(zone => zone.trim()).filter(Boolean))));
  container.replaceChildren();
  [...zones].sort().forEach(zone => {
    const label = document.createElement('label');label.className = 'option-card';
    const input = document.createElement('input');input.type = 'checkbox';input.name = 'painZone';input.value = zone.toLocaleLowerCase();input.checked = checked.has(normalizeColumnName(zone));
    const span = document.createElement('span');span.textContent = zone;label.append(input, span);container.append(label);
  });
}

function downloadSpreadsheetTemplate(type) {
  if (!window.XLSX) {
    showWarning('La llibreria Excel encara no està disponible. Torna-ho a provar en uns segons.');
    directoryValidationResult.innerHTML = '<strong>La llibreria Excel encara no està disponible.</strong><br />Torna-ho a provar en uns segons.';
    return;
  }

  const ownHeaders = ['Numero', 'Tipus', 'Exercici', 'Sèries', 'Repeticions', 'Descans', 'Pes', 'Material', 'Descripció', 'Link'];
  const catalogHeaders = ['ID', 'Nom CA', 'Nom EN', 'Modalitat', 'Grups musculars', 'Grups articulars', 'Patró de moviment', 'Material', 'Lateralitat', 'Mètriques de registre', 'Instruccions', 'Vídeo / enllaç', 'Dificultat', 'Fase'];
  const headers = type === 'propi' ? ownHeaders : catalogHeaders;
  const example = type === 'propi'
    ? [1, 'Força', 'Exemple d’exercici', 3, '8-10', '60"', 60, 'Material', 'Descriu aquí com fer-lo.', 'https://...']
    : ['EX001', 'Exemple d’exercici', 'Example exercise', 'Força', 'Pectorals', '', 'Empenta', 'Sense material', 'Bilateral', 'Sèries; repeticions', 'Descriu aquí com fer-lo.', 'https://...', 'Intermedi', 'Entrenament'];
  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([headers, example]);
  XLSX.utils.book_append_sheet(workbook, sheet, type === 'propi' ? 'Entrenament propi' : 'Catàleg');
  XLSX.writeFile(workbook, type === 'propi' ? 'plantilla-entrenament-propi.xlsx' : 'plantilla-cataleg-exercicis.xlsx');
}

function normalizeColumnName(value) {
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function getColumnValue(row, aliases) {
  const normalizedRow = new Map(Object.entries(row).map(([key, value]) => [normalizeColumnName(key), value]));
  for (const alias of aliases) {
    const value = normalizedRow.get(normalizeColumnName(alias));
    if (value !== undefined && String(value).trim() !== '') return value;
  }
  return '';
}

function parseSeriesCount(value) {
  const match = String(value || '').match(/\d+/);
  return match ? Math.max(1, Number(match[0])) : 1;
}

function getExerciseSeries(exercise) {
  return Math.max(1, Number(exercise.totalSeries || parseSeriesCount(exercise.sets)) || 1);
}

function getExerciseDay(exercise) {
  const value = String(exercise.day || '').trim();
  const match = value.match(/\d+/);
  return match ? match[0] : value;
}

function getCurrentMonthAutoFileName(date) {
  return `Entrenament auto-generat ${trainingCalendar(date).key}.xlsx`;
}

function getExerciseRepetitionKey(exercise) {
  return String(exercise.id || exercise.nameCa || '').trim().toLocaleLowerCase();
}

async function readCurrentRepetitions() {
  const file = (window.driveFiles || []).find((item) => item.name === CURRENT_REPETITIONS_FILE_NAME);
  if (!file) return { file: null, rows: [], headers: ['Exercici ID', 'Exercici', 'Sèries', 'Repeticions', 'Pes (kg)'] };
  const rows = await readSpreadsheetRows(file);
  const headers = rows.shift()?.map((header) => String(header).trim()) || [];
  return { file, rows, headers };
}

function applyCurrentRepetition(exercise, repetitionRows, headers) {
  const idIndex = headers.findIndex((header) => ['exerciciid', 'id'].includes(normalizeColumnName(header)));
  const nameIndex = headers.findIndex((header) => ['exercici', 'nom'].includes(normalizeColumnName(header)));
  const match = repetitionRows.find((row) => (
    (exercise.id && String(row[idIndex] || '').trim() === String(exercise.id).trim())
    || (!exercise.id && String(row[nameIndex] || '').trim().toLocaleLowerCase() === String(exercise.nameCa).trim().toLocaleLowerCase())
  ));
  if (!match) return exercise;
  return {
    ...exercise,
    totalSeries: parseSeriesCount(match[headers.findIndex((header) => normalizeColumnName(header) === 'series')]),
    sets: match[headers.findIndex((header) => normalizeColumnName(header) === 'series')] || exercise.sets,
    reps: String(match[headers.findIndex((header) => normalizeColumnName(header) === 'repeticions')] ?? '').trim() || exercise.reps,
    weight: String(match[headers.findIndex((header) => ['pes', 'peskg'].includes(normalizeColumnName(header)))] ?? '').trim() || exercise.weight
  };
}

async function updateCurrentRepetitions(updates) {
  if (!accessToken || !window.XLSX) return;
  const directoryId = extractGoogleId(directoryInput.value.trim());
  if (!directoryId) return;
  const current = await readCurrentRepetitions();
  const headers = current.headers.length ? current.headers : ['Exercici ID', 'Exercici', 'Sèries', 'Repeticions', 'Pes (kg)'];
  const idIndex = headers.findIndex((header) => ['exerciciid', 'id'].includes(normalizeColumnName(header)));
  const nameIndex = headers.findIndex((header) => ['exercici', 'nom'].includes(normalizeColumnName(header)));
  for (const update of updates) mergeRepetitions(current.rows, headers, idIndex, nameIndex, update);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([headers, ...current.rows]), 'Repeticions actuals');
  const content = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  const uploadedFile = await uploadSpreadsheet(CURRENT_REPETITIONS_FILE_NAME, content, current.file?.id || null, directoryId);
  window.driveFiles = [...(window.driveFiles || []).filter(file => file.name !== CURRENT_REPETITIONS_FILE_NAME), uploadedFile];
}

function mergeRepetitions(rows, headers, idIndex, nameIndex, { exercise, reps, weight }) {
  const row = headers.map((header) => {
    const normalized = normalizeColumnName(header);
    if (normalized === 'exerciciid' || normalized === 'id') return exercise.id || '';
    if (normalized === 'exercici' || normalized === 'nom') return exercise.nameCa || '';
    if (normalized === 'series' || normalized === 'serie') return getExerciseSeries(exercise);
    if (normalized === 'repeticions' || normalized === 'reps') return reps || exercise.reps || '';
    if (normalized === 'pes' || normalized === 'peskg') return weight || exercise.weight || '';
    return '';
  });
  const existingIndex = rows.findIndex((item) => (
    (exercise.id && String(item[idIndex] || '').trim() === String(exercise.id).trim())
    || (!exercise.id && String(item[nameIndex] || '').trim().toLocaleLowerCase() === String(exercise.nameCa).trim().toLocaleLowerCase())
  ));
  if (existingIndex >= 0) rows[existingIndex] = row;
  else rows.push(row);
}

function stageRepetitions(exercise, reps, weight) {
  draftRepetitions['exercise:' + (exercise.id || exercise.nameCa)] = { exercise: { ...exercise }, reps, weight };
}

function seriesDefaults(exercise) {
  // Only reuse a completed set of this occurrence, never a skipped or replaced exercise.
  const previous = draftRows.findLast(row => row.order === currentExerciseIndex + 1
    && row.completed && row.setNumber <= currentSeriesIndex
    && getExerciseRepetitionKey(row.exercise) === getExerciseRepetitionKey(exercise));
  const value = field => String(previous?.data[field] ?? '').trim()
    || String(exercise.prescribed?.[field] ?? '').trim() || String(exercise[field] ?? '').trim();
  return { reps: value('reps'), weight: value('weight') };
}

function maybeUpdateCurrentRepetitions(exercise, reps, weight) {
  if (!reps && !weight) return;
  const currentReps = String(exercise.reps ?? '').trim();
  const nextReps = String(reps || '').trim();
  // A decision about future workouts must not prevent prefilling today's sets.
  if (currentReps && nextReps && currentReps !== nextReps) {
    exercise.repetitionChoices ??= {};
    if (!Object.hasOwn(exercise.repetitionChoices, nextReps)) {
      exercise.repetitionChoices[nextReps] = window.confirm(`Has fet ${nextReps} repeticions i en constaven ${currentReps}. Vols actualitzar Repeticions actuals?`);
    }
    if (!exercise.repetitionChoices[nextReps]) return;
  }
  stageRepetitions(exercise, nextReps, String(weight || '').trim());
}

async function ensureAutoGeneratedTrainingFile(formData) {
  const spec = monthlyPlanSpec(formData, undefined, false);
  const directoryId = extractGoogleId(directoryInput.value.trim());
  if (!directoryId) throw new Error('Cal indicar el directori de Google Drive.');
  const files = await collectDriveFiles(directoryId);
  const fileName = getCurrentMonthAutoFileName();
  const existingFile = files.find(file => file.name === fileName);
  if (existingFile) {
    const rows = await readSpreadsheetRows(existingFile);
    const configColumn = rows[0].indexOf('Configuració del pla');
    if (configColumn >= 0 && rows[1]?.[configColumn] && monthlyPlanSignature(JSON.parse(rows[1][configColumn])) === monthlyPlanSignature(spec)) {
      await confirmMonthlyReplacements(existingFile, await loadExerciseCatalog(), null);
      loadedMonthlySpec = spec;
      return existingFile;
    }
    monthlyPlanSpec(formData);
    if (!window.confirm('La distribució del pla mensual ha canviat. Vols substituir les rutines futures? El registre dels entrenaments fets es conserva.')) throw new Error('Es conserva el pla mensual anterior.');
  }
  monthlyPlanSpec(formData);
  const catalog = await loadExerciseCatalog();
  spec.generationId = crypto.randomUUID();
  const rows = monthlyPlanRows(catalog, spec, await readCurrentRepetitions());
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), 'Entrenament auto-generat');
  const content = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  const uploadedFile = await uploadSpreadsheet(fileName, content, existingFile?.id || null, directoryId);
  loadedMonthlySpec = spec;
  window.driveFiles = [...files.filter(file => file.id !== uploadedFile.id), uploadedFile];
  return uploadedFile;
}

async function chooseNextOwnTrainingDay(availableDays, mode = 'propio') {
  if (mode === 'auto-generat') return nextSavedMonthlyDay(availableDays);
  const orderedDays = [...availableDays].sort((first, second) => Number(first) - Number(second));
  const directoryId = extractGoogleId(directoryInput.value.trim());
  if (!directoryId) return orderedDays[0];
  const files = await collectDriveFiles(directoryId);
  const now = new Date();
  const monthFileName = `${String(now.getMonth() + 1).padStart(2, '0')}.${now.getFullYear()} - Log entrenament.xlsx`;
  const logFile = files.find((file) => file.name === monthFileName);
  if (!logFile) return orderedDays[0];
  try {
    const rows = await readSpreadsheetRows(logFile);
    const headers = rows.shift()?.map((header) => String(header).trim()) || [];
    const dayIndex = headers.findIndex((header) => ['diaentrenament', 'numentrenament', 'numero'].includes(normalizeColumnName(header)));
    const typeIndex = headers.findIndex((header) => normalizeColumnName(header) === normalizeColumnName('Tipus entrenament'));
    const completedIndex = headers.findIndex((header) => normalizeColumnName(header) === normalizeColumnName('Completat'));
    const completedDays = rows
      .filter((row) => (mode === 'auto-generat' ? ['auto-generat'] : ['propi', 'entrenament propi']).includes(String(row[typeIndex] || '').toLocaleLowerCase())
        && ['sí', 'si', 'yes', 'completat'].includes(String(row[completedIndex] || '').toLocaleLowerCase()))
      .map((row) => String(row[dayIndex] || '').trim())
      .filter(Boolean);
    const lastDay = completedDays.at(-1);
    const lastIndex = orderedDays.indexOf(lastDay);
    return orderedDays[(lastIndex + 1) % orderedDays.length] || orderedDays[0];
  } catch {
    return orderedDays[0];
  }
}

async function createWorkoutExercises(formData) {
  workoutDay = '';
  const mode = formData.get('mode');
  workoutCriteria = { trainingType: formData.get('trainingType') || 'forca', focus: formData.getAll('focus'), painZones: formData.getAll('painZone'), hasEquipment: formData.get('hasEquipment') === 'si' };
  if (mode === 'propio' || mode === 'auto-generat') {
    const selectedTrainingFile = mode === 'auto-generat'
      ? await monthlyFileForTraining(formData)
      : JSON.parse(localStorage.getItem(TRAINING_FILE_KEY) || 'null');
    if (!selectedTrainingFile?.id) {
      workoutSetupMessage = 'No s’ha trobat el fitxer d’entrenament propi. Comprova el prefix i els permisos de Drive.';
      return [];
    }

    try {
      const rows = await readSpreadsheetRows({ ...selectedTrainingFile, cacheBust: Date.now() });
      if (rows.length < 2) throw new Error('El fitxer d’entrenament no conté files d’exercicis.');
      const headers = rows.shift().map((header) => String(header).trim());
      const exerciseColumnAliases = ['Exercici', 'Nom CA', 'Nom de l’exercici', 'Nom de l\'exercici', 'Nom exercici', 'Nom'];
      if (!headers.some((header) => exerciseColumnAliases.some((alias) => normalizeColumnName(alias) === normalizeColumnName(header)))) {
        throw new Error(`No s’ha trobat cap columna d’exercici. Columnes detectades: ${headers.join(', ')}`);
      }
      let activeDay = '';
      const exercises = rows
        .map((row) => {
          const exercise = Object.fromEntries(headers.map((header, columnIndex) => [header, row[columnIndex] ?? '']));
          const rowDay = getColumnValue(exercise, ['Dia', 'Day', 'Dia entrenament', 'Dia d’entrenament']);
          if (String(rowDay).trim()) activeDay = rowDay;
          return { ...exercise, Dia: activeDay };
        })
        .filter((exercise) => getColumnValue(exercise, ['Exercici', 'Nom CA', 'Nom de l’exercici', 'Nom de l\'exercici', 'Nom exercici', 'Nom']))
        .map((exercise, index) => ({
          day: getColumnValue(exercise, ['Numero', 'Número', 'Dia', 'Day', 'Dia entrenament', 'Dia d’entrenament']),
          type: getColumnValue(exercise, ['Tipus', 'Modalitat', 'Type']) || 'Entrenament propi',
          videoUrl: getColumnValue(exercise, ['Vídeo / enllaç', 'Link', 'Enllaç vídeo', 'Enllaç video', 'Vídeo', 'Video', 'Video URL']),
          nameCa: getColumnValue(exercise, ['Exercici', 'Nom CA', 'Nom de l’exercici', 'Nom de l\'exercici', 'Nom exercici', 'Exercici CA', 'Nom', 'Exercise']) || `Exercici ${index + 1}`,
          nameEn: getColumnValue(exercise, ['Nom EN', 'Name', 'English name']) || '',
          sets: getColumnValue(exercise, ['Sèries', 'Series', 'Sets']),
          totalSeries: parseSeriesCount(getColumnValue(exercise, ['Sèries', 'Series', 'Sets'])),
          reps: getColumnValue(exercise, ['Repeticions', 'Reps', 'Repetitions']),
          weight: getColumnValue(exercise, ['Pes', 'Pes (kg)', 'Weight', 'Expected weight']),
          equipment: getColumnValue(exercise, ['Material', 'Material requerit', 'Equipment']) || 'Encara no especificat',
          optionalEquipment: getColumnValue(exercise, ['Material opcional', 'Optional equipment']),
          description: getColumnValue(exercise, ['Descripció', 'Instruccions', 'Instruccions CA', 'Notes', 'Description']),
          label: getColumnValue(exercise, ['Exercici', 'Nom CA', 'Nom de l’exercici', 'Nom de l\'exercici', 'Nom exercici', 'Nom', 'Exercise']) || `Exercici ${index + 1}`,
          id: getColumnValue(exercise, ['ID', 'Exercise ID', 'Exercici ID']),
          bodyRegion: getColumnValue(exercise, ['Zona corporal', 'Segment corporal']),
          muscles: getColumnValue(exercise, ['Grups musculars']),
          primaryZones: getColumnValue(exercise, ['Zones principals', 'Grups articulars']),
          secondaryZones: getColumnValue(exercise, ['Zones secundàries']),
          zones: `${getColumnValue(exercise, ['Zones principals'])};${getColumnValue(exercise, ['Zones secundàries'])}`,
          modality: getColumnValue(exercise, ['Modalitat']),
          assignedModality: getColumnValue(exercise, ['Modalitat assignada']),
          assignedZone: getColumnValue(exercise, ['Zona assignada']),
          assignedRegion: getColumnValue(exercise, ['Zona de l’exercici']),
          planMonth: getColumnValue(exercise, ['Mes del pla']) || (mode === 'auto-generat' && selectedTrainingFile.name === getCurrentMonthAutoFileName() ? trainingCalendar().key : ''),
          phase: getColumnValue(exercise, ['Fase']),
          Dificultat: getColumnValue(exercise, ['Dificultat']),
          block: getColumnValue(exercise, ['Bloc de 15 min']),
          source: 'propi',
        }));
      // Monthly rows are snapshots of history, not explicit targets from a personal plan.
      if (mode === 'propio') {
        for (const exercise of exercises) exercise.prescribed = { reps: exercise.reps, weight: exercise.weight };
      }
      if (!exercises.length) throw new Error('El fitxer d’entrenament no conté cap exercici vàlid.');
      if (mode === 'auto-generat') workoutCriteria.generationId = monthlyEntry.plan?.spec?.generationId || '';
      let currentCatalog = [];
      if (findCatalogFile()) {
        try { currentCatalog = await loadExerciseCatalog(); }
        catch (error) {
          if (mode === 'auto-generat') throw error;
          console.warn('Catàleg no disponible', error);
        }
      }
      catalogExercises = currentCatalog;
      const rejectedIds = new Set(currentCatalog.filter((item) => !isCatalogAvailable(item)).map((item) => item.ID));
      const applicableExercises = mode === 'auto-generat'
        ? exercises.filter((exercise) => !rejectedIds.has(String(exercise.id)) && exercise.planMonth === trainingCalendar().key)
        : exercises;
      if (!applicableExercises.length) {
        throw new Error('El fitxer auto-generat no té exercicis que coincideixin amb la zona, el tipus d’entrenament i el material seleccionats.');
      }
      const availableDays = [...new Set(applicableExercises.map(getExerciseDay).filter(Boolean))];
      if (availableDays.length) {
        const chosen = mode === 'auto-generat' && formData.get('chosenDay');
        if (chosen && !availableDays.includes(chosen)) throw new Error('La rutina triada no té exercicis disponibles.');
        workoutDay = chosen || await chooseNextOwnTrainingDay(availableDays, mode);
        const selectedExercises = applicableExercises.filter((exercise) => getExerciseDay(exercise) === workoutDay);
        if (!selectedExercises.length) throw new Error(`No hi ha exercicis per al dia ${workoutDay}.`);
        const repetitions = await readCurrentRepetitions();
        return selectedExercises.map((exercise) => applyCurrentRepetition(exercise, repetitions.rows, repetitions.headers));
      }
      workoutDay = '';
      const repetitions = await readCurrentRepetitions();
      return applicableExercises.map((exercise) => applyCurrentRepetition(exercise, repetitions.rows, repetitions.headers));
    } catch (error) {
      workoutSetupMessage = `No s’ha pogut obrir l’entrenament. ${error.message}`;
      return [];
    }
  }

  try {
    const catalogFile = findCatalogFile();
    if (!catalogFile) {
      workoutSetupMessage = 'No s’ha trobat el catàleg. Comprova el nom i els permisos de Drive.';
      return [];
    }

    const rows = await readSpreadsheetRows(catalogFile);
    const exercises = parseExerciseCatalog(rows).filter(canSuggest);
    catalogExercises = exercises;
    updateCatalogZones(exercises);
    const trainingType = formData.get('trainingType') || 'forca';
    const focus = trainingType === 'forca' ? formData.getAll('focus') : [];
    const hasEquipment = formData.get('hasEquipment') === 'si';
    const painZones = formData.get('hasPain') === 'si' ? formData.getAll('painZone') : [];
    workoutCriteria = { trainingType, focus, hasEquipment, painZones };
    const selected = exercises.filter((exercise) => exerciseMatchesCriteria(exercise, workoutCriteria));
    if (!selected.length) {
      throw new Error('No hi ha exercicis actius que coincideixin amb la zona corporal, les zones de molèstia, el tipus d’entrenament i el material seleccionats.');
    }
    const duration = Number(formData.get('duration') || 15);
    const source = isAlternatingStrength(workoutCriteria) ? chooseAlternatingExercises(selected, duration, workoutCriteria.focus) : chooseWorkoutExercises(selected, duration);

    const result = source.map(({ exercise, phase, assignedRegion, block }, index) => ({
      Dificultat: exerciseLevel(exercise), block,
      assignedRegion: assignedRegion || '',
      type: `${phase} - ${exercise.Modalitat || 'Entrenament'}`,
      phase,
      videoUrl: exercise.Link || exercise['Enllaç vídeo'] || exercise['Vídeo'] || '',
      nameCa: exercise['Nom CA'] || 'Exercici sense nom',
      nameEn: exercise['Nom EN'] || 'Exercise without name',
      sets: '', reps: '', weight: '',
      equipment: exercise['Material requerit'] || 'Cap',
      optionalEquipment: exercise['Material opcional'] || '',
      description: exercise['Instruccions CA'] || '',
      label: exercise['Nom CA'] || `Exercici ${index + 1}`,
      id: exercise.ID || '',
      source: 'catalog',
      muscles: exercise['Grups musculars'],
      secondaryZones: exercise['Zones secundàries'],
      zones: catalogGroups(exercise, workoutCriteria?.trainingType)
    }));
    const repetitions = await readCurrentRepetitions();
    return result.map((exercise) => applyCurrentRepetition(exercise, repetitions.rows, repetitions.headers));
  } catch (error) {
    console.warn('No s’ha pogut llegir el catàleg d’exercicis.', error);
    workoutSetupMessage = `No s’ha pogut llegir el catàleg. ${error.message}`;
    return [];
  }
}

function chooseWorkoutExercises(exercises, duration, rotate = true, used = new Set(), trainingType = '') {
  const state = !rotate ? { sessions: 0, recent: [] } : JSON.parse(localStorage.getItem('fitflow-proposal-state') || '{"sessions":0,"recent":[]}');
  const recentIds = new Set(state.recent || []);
  const repeatSession = state.sessions % 2 === 1;
  const ordered = [...exercises].sort((first, second) => {
    if (repeatSession) {
      return Number(recentIds.has(second.ID)) - Number(recentIds.has(first.ID));
    }
    return Number(recentIds.has(first.ID)) - Number(recentIds.has(second.ID));
  });
  const selected = selectTimedRoutine(preferenceOrder(ordered), duration, [''], used, trainingType);
  if (rotate) localStorage.setItem('fitflow-proposal-state', JSON.stringify({
    sessions: state.sessions + 1,
    recent: selected.map(({ exercise }) => exercise.ID).filter(Boolean)
  }));
  return selected;
}

function getZoneTokens(value) {
  return String(value || '')
    .toLocaleLowerCase()
    .split(/[;,/]/)
    .map((zone) => normalizeColumnName(zone))
    .filter(Boolean);
}

function normalizeBodyRegion(value) {
  const region = normalizeColumnName(value);
  if (['superior', 'troncsuperior', 'upper', 'upperbody'].includes(region)) return 'superior';
  if (['inferior', 'troncinferior', 'lower', 'lowerbody'].includes(region)) return 'inferior';
  if (region === 'core') return 'core';
  if (['fullbody', 'cossencer', 'coscomplet', 'totelcos'].includes(region)) return 'fullbody';
  return '';
}

function exerciseMatchesCriteria(exercise, criteria) {
  const modality = normalizeColumnName(exercise.Modalitat || exercise.modality || exercise.type || '');
  const typeMatches = criteria.trainingType === 'mobilitat'
    ? modality.includes('mobilitat')
    : criteria.trainingType === 'cardio'
      ? modality.includes('cardio') || modality.includes('condicionament')
    : criteria.trainingType === 'forcaMobilitat'
      ? modality.includes('forca') || modality.includes('mobilitat')
      : modality.includes('forca');
  const groups = catalogGroups(exercise, criteria.trainingType);
  const bodyRegion = normalizeBodyRegion((!exercise.catalogRegionInferred && exercise['Zona corporal']) || exercise.bodyRegion || inferCatalogRegion(groups));
  const focusMatches = !criteria.focus.length || criteria.focus.some((focus) => (
    normalizeBodyRegion(focus) === 'fullbody' || bodyRegion === 'fullbody' || normalizeBodyRegion(focus) === bodyRegion
  ));
  const zones = groups;
  const zoneTokens = getZoneTokens(zones);
  const painMatches = !criteria.painZones.length || criteria.painZones.some((zone) => (
    zoneTokens.includes(normalizeColumnName(zone))
  ));
  const requiredMaterial = normalizeColumnName(
    exercise['Material requerit'] || exercise.Material || exercise.equipment
  );
  const noRequiredMaterial = ['cap', 'capmaterial', 'sensematerial', 'none', 'nomaterial', 'pescorporal', 'bodyweight']
    .includes(requiredMaterial);
  const equipmentMatches = criteria.hasEquipment || noRequiredMaterial;
  return typeMatches && focusMatches && painMatches && equipmentMatches;
}

function getCatalogUsage() {
  try {
    return JSON.parse(localStorage.getItem('fitflow-catalog-usage') || '{}');
  } catch {
    return {};
  }
}

function recordCatalogUsage(exerciseId) {
  if (!exerciseId) return;
  const usage = getCatalogUsage();
  usage[exerciseId] = Number(usage[exerciseId] || 0) + 1;
  localStorage.setItem('fitflow-catalog-usage', JSON.stringify(usage));
}

function findReplacementExercise(currentExercise) {
  if (!workoutCriteria || !catalogExercises.length) return null;
  const currentId = currentExercise.id;
  const currentZones = getZoneTokens(currentExercise.zones);
  const usage = getCatalogUsage();
  const candidates = catalogExercises.filter((exercise) => {
    if (!canSuggest(exercise) || exercise.ID === currentId) return false;
    if (currentExercise.block && exerciseMinutes(exercise) !== exerciseMinutes(currentExercise)) return false;
    if (currentExercise.assignedRegion && strengthExerciseRegion(exercise) !== currentExercise.assignedRegion) return false;
    const candidateZones = getZoneTokens(catalogGroups(exercise, workoutCriteria.trainingType));
    const sharesZone = !currentZones.length || currentZones.some((zone) => candidateZones.includes(zone));
    return sharesZone && exerciseMatchesCriteria(exercise, workoutCriteria);
  });
  return [...candidates]
    .filter((exercise) => !excludedReplacementIds.has(exercise.ID))
    .filter((exercise) => !workoutExercises.some((item) => item.id === exercise.ID))
    .sort((first, second) => {
      const firstZones = getZoneTokens(catalogGroups(first, workoutCriteria.trainingType));
      const secondZones = getZoneTokens(catalogGroups(second, workoutCriteria.trainingType));
      const firstMatch = currentZones.filter((zone) => firstZones.includes(zone)).length;
      const secondMatch = currentZones.filter((zone) => secondZones.includes(zone)).length;
      return secondMatch - firstMatch || Number(preferenceOf(second) === 'like') - Number(preferenceOf(first) === 'like') || Number(usage[first.ID] || 0) - Number(usage[second.ID] || 0);
    })[0] || null;
}

function findCatalogFile() {
  return (window.driveFiles || []).find((file) => file.mimeType !== 'application/vnd.google-apps.folder'
    && file.name.toLocaleLowerCase().startsWith(catalogPrefix().toLocaleLowerCase()));
}

async function readSpreadsheetRows(file) {
  const fileId = typeof file === 'string' ? file : file.id;
  const mimeType = typeof file === 'string' ? '' : file.mimeType;
  const cacheBust = `&_fitflow=${Date.now()}`;
  if (!window.XLSX) throw new Error('La llibreria Excel encara no està disponible.');

  if (mimeType === 'application/vnd.google-apps.spreadsheet') {
    const response = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/export?mimeType=application/vnd.openxmlformats-officedocument.spreadsheetml.sheet${cacheBust}`, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (!response.ok) throw new Error(`Drive ha rebutjat l’exportació del Google Sheet (${response.status}).`);
    const workbook = XLSX.read(await response.arrayBuffer(), { type: 'array' });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    return XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' })
      .filter((row, index) => index === 0 || row.some((cell) => String(cell).trim() !== ''));
  }

  const response = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media${cacheBust}`, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  if (!response.ok) throw new Error(`Drive ha rebutjat la descàrrega del fitxer (${response.status}).`);
  const workbook = XLSX.read(await response.arrayBuffer(), { type: 'array' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  return XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' })
    .filter((row, index) => index === 0 || row.some((cell) => String(cell).trim() !== ''));
}

async function ensureMonthlyTrainingLog() {
  if (!accessToken || !window.XLSX) throw new Error('Cal connectar Google Drive.');

  const directoryId = extractGoogleId(directoryInput.value.trim());
  if (!directoryId) throw new Error('Cal validar la carpeta de Drive.');

  const calendar = trainingCalendar();
  const month = String(calendar.month).padStart(2, '0');
  const year = calendar.year;
  const fileName = `${month}.${year} - Log entrenament.xlsx`;
  const files = await collectDriveFiles(directoryId);
  const existingFile = files.find((file) => file.name === fileName);
  workoutLogFile = existingFile || null;
  const templateFile = files.find((file) => file.name.toLocaleLowerCase().startsWith('plantilla log entrenament'));
  const defaultHeaders = [
    'Sessió ID', 'Núm. entrenament', 'Data', 'Origen entrenament', 'Tipus entrenament',
    'Material disponible', 'Ordre exercici', 'Exercici ID', 'Exercici', 'Origen / motiu exercici',
    'Objectiu correctiu', 'Sèrie', 'Costat', 'Repeticions', 'Pes (kg)', 'Temps (s)',
    'Distància (m)', 'Descans (s)', 'Esforç RPE (1–10)', 'Completat', 'Molèsties',
    'Zona molèstia', 'Intensitat molèstia (0–10)', 'Descripció molèstia / què ha passat',
    'Adaptació feta', 'Observacions'
  ];
  let headers;
  if (existingFile) {
    const rows = await readSpreadsheetRows(existingFile);
    headers = rows.shift()?.map((header) => String(header).trim()) || defaultHeaders;
  } else {
    const templateRows = templateFile ? await readSpreadsheetRows(templateFile) : [];
    headers = templateRows.shift()?.map((header) => String(header).trim()) || defaultHeaders;
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([headers]), 'Log entrenament');
    const content = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    workoutLogFile = await uploadSpreadsheet(fileName, content, null, directoryId);
    window.driveFiles = [...files, workoutLogFile];
  }
  workoutLogFile = workoutLogFile || existingFile;
  workoutLogHeaders = headers;

}

function logValue(headers, values, aliases) {
  const header = headers.find((item) => aliases.some((alias) => normalizeColumnName(alias) === normalizeColumnName(item)));
  return header ? values[header] ?? '' : '';
}

function appendWorkoutLogRow(exercise, setNumber, completed, data = {}) {
  return writeWorkoutRows([{ exercise, setNumber, completed, data }]);
}

async function writeWorkoutRows(entries) {
  if (!ensureWorkoutMonth()) throw new Error('Ha canviat el mes del pla.');
  if (!workoutLogFile || !workoutLogHeaders.length || !accessToken) throw new Error('Cal tornar a connectar Google Drive.');
  const rows = await readSpreadsheetRows({ ...workoutLogFile, cacheBust: Date.now() });
  const headers = rows.shift()?.map(header => String(header).trim()) || [...workoutLogHeaders];
  // A retry after a lost response must not append the same session twice.
  const sessionColumn = headers.findIndex(header => normalizeColumnName(header) === 'sessioid');
  if (entries[0]?.order && workoutSessionId && rows.some(row => row[sessionColumn] === workoutSessionId)) return;
  const newRows = entries.map(entry => workoutLogRow(headers, entry));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([headers, ...rows, ...newRows]), 'Log entrenament');
  const content = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  const uploaded = await uploadSpreadsheet(workoutLogFile.name, content, workoutLogFile.id, extractGoogleId(directoryInput.value.trim()));
  workoutLogFile = { ...workoutLogFile, ...uploaded };
  window.driveFiles = (window.driveFiles || []).map(file => file.id === workoutLogFile.id ? workoutLogFile : file);
}

function workoutLogRow(headers, { exercise, setNumber, completed, data, order }) {
  for (const [name, aliases] of [
    ['Sessió ID', ['sessioid']], ['Tipus entrenament', ['tipusentrenament', 'tipus']],
    ['Núm. entrenament', ['numentrenament', 'diaentrenament', 'dia']], ['Data', ['data']]
  ]) if (!headers.some(header => aliases.includes(normalizeColumnName(header)))) headers.push(name);
  const planId = (data.sessionMode || workoutMode) === 'auto-generat' ? workoutCriteria?.generationId : '';
  if (planId && !headers.includes('ID del pla')) headers.push('ID del pla');
  if (exercise.assignedRegion && !headers.includes('Zona de l’exercici')) headers.push('Zona de l’exercici');
  if ((data.sessionCompleted || data.partial) && !headers.some(header => normalizeColumnName(header) === 'sessiocompletada')) headers.push('Sessió completada');
  const values = {
    'ID del pla': planId || '',
    'Sessió ID': data.sessionId || workoutSessionId,
    'Sessió completada': data.sessionCompleted ? 'Sí' : data.partial ? 'Parcial' : '',
    Data: `${trainingCalendar().year}-${String(trainingCalendar().month).padStart(2, '0')}-${String(trainingCalendar().day).padStart(2, '0')}`,
    'Dia entrenament': workoutDay,
    'Núm. entrenament': workoutDay,
    Dia: workoutDay,
    'Tipus entrenament': (data.sessionMode || workoutMode) === 'auto-generat' ? 'Auto-generat' : exercise.source === 'catalog' ? 'Pim pam' : 'Entrenament propi',
    'Origen entrenament': exercise.source === 'catalog' ? 'Catàleg exercicis' : 'Fitxer d’entrenament',
    'Ordre exercici': order ?? currentExerciseIndex + 1,
    'Exercici ID': exercise.id || '',
    Exercici: exercise.nameCa || '',
    'Zona de l’exercici': focusMap[exercise.assignedRegion] || '',
    'Origen / motiu exercici': exercise.source === 'catalog' ? 'Catàleg d’exercicis' : 'Fitxer propi',
    Sèrie: `${setNumber}/${getExerciseSeries(exercise)}`,
    Repeticions: data.reps || exercise.reps || '',
    'Pes (kg)': data.weight || exercise.weight || '',
    Completat: completed ? 'Sí' : 'No',
    Molèsties: data.discomfort || '',
    Observacions: data.notes || ''
  };
  const row = headers.map((header) => {
    const normalized = normalizeColumnName(header);
    if (['dia', 'diaentrenament', 'numentrenament'].includes(normalized)) return data.sessionDay ?? workoutDay;
    if (normalized === 'origenentrenament') return values['Origen entrenament'];
    if (normalized === 'sessioid') return values['Sessió ID'];
    if (normalized === 'sessiocompletada') return values['Sessió completada'];
    if (['tipus', 'tipusentrenament'].includes(normalized)) return values['Tipus entrenament'];
    if (normalized === 'data') return values.Data;
    if (normalized === 'exercici') return values.Exercici;
    if (['series', 'serie'].includes(normalized)) return values.Sèrie;
    if (normalized === 'repeticions' || normalized === 'reps') return values.Repeticions;
    if (normalized === 'pes' || normalized === 'peskg') return values['Pes (kg)'];
    if (normalized === 'observacions') return values.Observacions;
    return values[header] ?? '';
  });
  return row;
}

async function uploadSpreadsheet(fileName, content, fileId, parentId) {
  const boundary = `fitflow-${Date.now()}`;
  const metadata = {
    name: fileName,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  };
  if (!fileId) metadata.parents = [parentId];
  const body = new Blob([
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`,
    `--${boundary}\r\nContent-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet\r\n\r\n`,
    new Uint8Array(content),
    `\r\n--${boundary}--`
  ]);
  const endpoint = fileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(fileId)}?uploadType=multipart`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';
  const response = await fetch(endpoint, {
    method: fileId ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`
    },
    body
  });
  if (!response.ok) {
    let details = '';
    try {
      const errorData = await response.json();
      details = errorData.error?.message || '';
    } catch {
      details = response.statusText;
    }
    throw new Error(`Drive ha rebutjat el log (${response.status}). ${details}`);
  }
  return response.json();
}

function formatElapsedTime(seconds) {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, '0');
  const remainingSeconds = (seconds % 60).toString().padStart(2, '0');
  return `${minutes}:${remainingSeconds}`;
}

function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

let workoutElapsedMs = 0;
let workoutActive = false;
let workoutSaving = false;
let returningToMenu = false;
let draftRows = [];
let draftRepetitions = {};

function elapsedWorkoutMs() {
  return workoutElapsedMs + (workoutStartedAt === null ? 0 : Date.now() - workoutStartedAt);
}

function drawWorkoutTime() {
  document.getElementById('elapsed-time').textContent = formatElapsedTime(Math.floor(elapsedWorkoutMs() / 1000));
}

function pauseWorkoutClock() {
  if (workoutStartedAt === null) return;
  workoutElapsedMs = elapsedWorkoutMs();
  workoutStartedAt = null;
  clearInterval(workoutTimer);
  workoutTimer = null;
  drawWorkoutTime();
  if (workoutActive) saveWorkoutState();
}

function syncWorkoutClock() {
  if (!workoutActive || workoutSaving || finishDialog.open) {
    pauseWorkoutClock();
    return;
  }
  if (!ensureWorkoutMonth()) return;
  if (workoutStartedAt !== null) return drawWorkoutTime();
  workoutStartedAt = Date.now();
  drawWorkoutTime();
  workoutTimer = setInterval(() => {
    if (ensureWorkoutMonth()) drawWorkoutTime();
  }, 250);
}

function beginWorkout(state = {}) {
  workoutElapsedMs = Number(state.elapsedMs) || 0;
  workoutStartedAt = null;
  draftRows = state.draftRows || [];
  draftRepetitions = state.draftRepetitions || {};
  workoutSessionId = state.sessionId || crypto.randomUUID();
  workoutActive = true;
  if (!history.state?.fitFlowWorkout) history.pushState({ fitFlowWorkout: true }, '');
  drawWorkoutTime();
  syncWorkoutClock();
  saveWorkoutState();
}

function stopWorkout() {
  workoutActive = false;
  pauseWorkoutClock();
  finishDialog.close();
  if (history.state?.fitFlowWorkout && !returningToMenu) {
    returningToMenu = true;
    history.back();
  }
  draftRows = [];
  draftRepetitions = {};
  clearWorkoutState();
}

function requestWorkoutExit() {
  if (!workoutActive || workoutSaving || finishDialog.open) return;
  if (!draftRows.some(row => row.completed)) {
    finishWorkout(false);
    return;
  }
  pauseWorkoutClock();
  finishDialog.showModal();
}

function setupWorkoutExit() {
  document.getElementById('finish-workout-button').addEventListener('click', requestWorkoutExit);
  const continueWorkout = () => {
    finishDialog.close();
    syncWorkoutClock();
  };
  document.getElementById('cancel-finish-button').addEventListener('click', continueWorkout);
  document.getElementById('discard-finish-button').addEventListener('click', () => {
    if (!workoutSaving) finishWorkout(false);
  });
  finishDialog.addEventListener('close', syncWorkoutClock);
  finishDialog.addEventListener('click', event => {
    if (event.target !== finishDialog) return;
    const rect = finishDialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) continueWorkout();
  });
  submitAction(document.getElementById('finish-form'), () => saveAndExit(false));
  window.addEventListener('popstate', () => {
    // A previous session may finish navigating after the next one has opened.
    if (returningToMenu) {
      returningToMenu = false;
      if (workoutActive && !history.state?.fitFlowWorkout) history.pushState({ fitFlowWorkout: true }, '');
      return;
    }
    if (!workoutActive || history.state?.fitFlowWorkout) return;
    if (draftRows.some(row => row.completed) || workoutSaving) history.pushState({ fitFlowWorkout: true }, '');
    if (finishDialog.open) finishDialog.close();
    else requestWorkoutExit();
  });
  document.addEventListener('visibilitychange', syncWorkoutClock);
  window.addEventListener('pagehide', () => { if (workoutActive) saveWorkoutState(); });
  window.addEventListener('pageshow', syncWorkoutClock);
}

function saveWorkoutState() {
  if (!workoutExercises.length) return;

  localStorage.setItem(WORKOUT_STATE_KEY, JSON.stringify({
    date: getLocalDateKey(),
    exercises: workoutExercises,
    currentExerciseIndex,
    currentSeriesIndex,
    workoutDay,
    mode: workoutMode,
    planMonth: workoutPlanMonth,
    totalSeconds: workoutTotalSeconds,
    criteria: workoutCriteria,
    elapsedMs: elapsedWorkoutMs(),
    sessionId: workoutSessionId,
    draftRows,
    draftRepetitions
  }));
}

function clearWorkoutState() {
  localStorage.removeItem(WORKOUT_STATE_KEY);
}

function getPendingWorkoutState() {
  try {
    const state = JSON.parse(localStorage.getItem(WORKOUT_STATE_KEY) || 'null');
    if (!state || state.date !== getLocalDateKey() || !Array.isArray(state.exercises) || !state.exercises.length) {
      clearWorkoutState();
      return null;
    }
    return state;
  } catch {
    clearWorkoutState();
    return null;
  }
}

async function resumeWorkout(state) {
  if (state.mode === 'auto-generat' && state.planMonth !== trainingCalendar().key) {
    clearWorkoutState();
    showWorkoutFormError('El pla del mes anterior ha caducat. Genera un pla per al mes actual.');
    return;
  }
  if (state.mode === 'auto-generat') {
    const current = await loadSavedMonthlyPlan();
    if (!current || (current.spec?.generationId || '') !== (state.criteria?.generationId || '')) {
      clearWorkoutState();
      showWorkoutFormError('El pla ha canviat. Tria un entrenament del pla actual.');
      return;
    }
  }
  workoutMode = state.mode || 'propio';
  workoutPlanMonth = state.planMonth || '';
  workoutExercises = state.exercises;
  workoutCriteria = state.criteria || null;
  currentExerciseIndex = Math.min(Math.max(Number(state.currentExerciseIndex) || 0, 0), workoutExercises.length - 1);
  currentSeriesIndex = Math.max(Number(state.currentSeriesIndex) || 0, 0);
  workoutDay = state.workoutDay || '';
  workoutTotalSeconds = Number(state.totalSeconds) || 1800;
  workoutSetupMessage = '';
  beginWorkout(state);
  quizPanel.classList.add('hidden');
  workoutScreen.classList.remove('hidden');
  appScreen.classList.add('workout-active');
  calendarPanel.classList.add('hidden');
  document.getElementById('workout-complete-notice').classList.add('hidden');
  showWarning(workoutSetupMessage);
  document.getElementById('workout-setup-message').textContent = workoutSetupMessage;
  document.getElementById('workout-setup-notice').classList.toggle('hidden', !workoutSetupMessage);
  document.getElementById('total-time').textContent = formatElapsedTime(workoutTotalSeconds);
  renderCurrentExercise();
}

function offerWorkoutResume() {
  const state = getPendingWorkoutState();
  if (!state || !resumeWorkoutDialog?.showModal) return;
  resumeWorkoutDialog.showModal();
}

function formatMonthLabel(date) {
  return new Intl.DateTimeFormat('ca-ES', { month: 'long', year: 'numeric' }).format(date);
}

async function getTrainedDaysForMonth(date) {
  const directoryId = extractGoogleId(directoryInput.value.trim());
  if (!directoryId) return new Set();
  const monthFileName = `${String(date.getMonth() + 1).padStart(2, '0')}.${date.getFullYear()} - Log entrenament.xlsx`;
  const files = await collectDriveFiles(directoryId);
  const logFile = files.find((file) => file.name === monthFileName);
  if (!logFile) return new Set();
  const rows = await readSpreadsheetRows(logFile);
  const headers = rows.shift()?.map((header) => String(header).trim()) || [];
  const dateIndex = headers.findIndex((header) => ['data', 'dia'].includes(normalizeColumnName(header)));
  const completedIndex = headers.findIndex((header) => normalizeColumnName(header) === normalizeColumnName('Completat'));
  const days = new Set();
  rows.forEach((row) => {
    const completed = String(row[completedIndex] || '').toLocaleLowerCase();
    if (!['sí', 'si', 'yes', 'completat'].includes(completed)) return;
    const value = String(row[dateIndex] || '');
    const isoMatch = value.match(/^\d{4}[-/]\d{1,2}[-/](\d{1,2})/);
    const dayMatch = value.match(/^\d{1,2}$/);
    if (isoMatch) days.add(Number(isoMatch[1]));
    else if (dayMatch) days.add(Number(dayMatch[0]));
  });
  return days;
}

async function renderCalendar() {
  const grid = document.getElementById('calendar-grid');
  if (!grid) return;
  document.getElementById('calendar-month-label').textContent = formatMonthLabel(calendarMonth);
  grid.innerHTML = [...['Dl', 'Dt', 'Dc', 'Dj', 'Dv', 'Ds', 'Dg']]
    .map((day) => `<div class="calendar-weekday">${day}</div>`).join('');
  let trainedDays = new Set();
  try {
    trainedDays = await getTrainedDaysForMonth(calendarMonth);
  } catch (error) {
    console.warn('No s’han pogut carregar els dies entrenats.', error);
  }
  const firstDay = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
  const offset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0).getDate();
  const todayKey = getLocalDateKey();
  for (let index = 0; index < offset; index += 1) grid.insertAdjacentHTML('beforeend', '<div></div>');
  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateKey = getLocalDateKey(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), day));
    const classes = ['calendar-day'];
    if (dateKey === todayKey) classes.push('today');
    if (trainedDays.has(day)) classes.push('trained');
    grid.insertAdjacentHTML('beforeend', `<div class="${classes.join(' ')}">${day}</div>`);
  }
}

function renderCurrentExercise() {
  if (!ensureWorkoutMonth()) return;
  const exercise = workoutExercises[currentExerciseIndex];
  if (!exercise) return;

  document.getElementById('exercise-type').textContent = exercise.Dificultat
    ? `${exercise.type} · ${exerciseLevel(exercise)} · ~${exerciseMinutes(exercise)} min` : exercise.type;
  document.getElementById('exercise-name-ca').textContent = exercise.nameCa || 'Nom de l’exercici pendent';
  const english = document.getElementById('exercise-name-en');
  english.textContent = exercise.nameEn || catalogMatch(exercise)?.['Nom EN'] || '';
  english.classList.toggle('hidden', !english.textContent);
  const seriesButton = document.getElementById('exercise-sets');
  const seriesEditor = document.getElementById('exercise-series-editor');
  const totalSeries = getExerciseSeries(exercise);
  seriesButton.textContent = `${Math.min(currentSeriesIndex + 1, totalSeries)}/${totalSeries}`;
  seriesEditor.value = totalSeries;
  seriesEditor.min = Math.min(currentSeriesIndex + 1, totalSeries);
  const defaults = seriesDefaults(exercise);
  document.getElementById('exercise-reps').textContent = defaults.reps || '-';
  document.getElementById('exercise-weight').textContent = defaults.weight || '-';
  document.getElementById('exercise-equipment').textContent = exercise.equipment || 'Encara no especificat';
  const optionalEquipment = document.getElementById('exercise-optional-equipment');
  optionalEquipment.textContent = exercise.optionalEquipment ? `Material opcional: ${exercise.optionalEquipment}` : '';
  optionalEquipment.classList.toggle('hidden', !exercise.optionalEquipment);
  document.getElementById('exercise-description').textContent = exercise.description || 'La descripció apareixerà quan el catàleg la proporcioni.';
  document.getElementById('exercise-zone').textContent = focusMap[exercise.assignedRegion] || '';
  document.getElementById('exercise-zone-info').classList.toggle('hidden', !exercise.assignedRegion);
  document.getElementById('exercise-step').textContent = currentExerciseIndex + 1;
  document.getElementById('current-exercise-number').textContent = currentExerciseIndex + 1;
  document.getElementById('total-exercises').textContent = workoutExercises.length;
  document.getElementById('workout-percent').textContent = `${Math.round((currentExerciseIndex / workoutExercises.length) * 100)}%`;
  document.getElementById('workout-progress-bar').style.width = `${(currentExerciseIndex / workoutExercises.length) * 100}%`;
  document.getElementById('replace-exercise-button').classList.toggle('hidden', exercise.source === 'propi');

  renderVoteButton(exercise);
  document.getElementById('active-muscles').replaceChildren(muscleMap(exercise));
  const video = document.getElementById('exercise-video');
  const videoSourceLabel = exercise.source === 'propi' ? 'fitxer d’entrenament propi' : 'catàleg';
  video.innerHTML = /^https?:\/\//i.test(exercise.videoUrl)
    ? `<span>Vídeo</span><a href="${escapeMarkup(exercise.videoUrl)}" target="_blank" rel="noopener">Obrir</a>`
    : `<span>Vídeo</span><small>Sense link</small>`;
}

async function commitSeriesChange() {
  const exercise = workoutExercises[currentExerciseIndex];
  const editor = document.getElementById('exercise-series-editor');
  const minimum = currentSeriesIndex + 1;
  const requested = Number(editor.value);
  if (!exercise || !Number.isInteger(requested) || requested < minimum) {
    editor.value = getExerciseSeries(exercise);
    editor.classList.add('hidden');
    document.getElementById('exercise-sets').classList.remove('hidden');
    return;
  }
  exercise.totalSeries = requested;
  exercise.sets = requested;
  editor.classList.add('hidden');
  document.getElementById('exercise-sets').classList.remove('hidden');
  const pending = draftRepetitions['exercise:' + (exercise.id || exercise.nameCa)];
  stageRepetitions(exercise, pending?.reps ?? exercise.reps, pending?.weight ?? exercise.weight);
  saveWorkoutState();
  renderCurrentExercise();
}

function showWorkoutSetupError(message) {
  showWarning(message);
  const notice = document.getElementById('workout-setup-notice');
  document.getElementById('workout-setup-message').textContent = message;
  notice.classList.remove('hidden');
}

function showWorkoutFormError(message) {
  showWarning(message);
  document.getElementById('monthly-review-panel')?.classList.add('hidden');
  const error = document.getElementById('workout-form-error');
  error.textContent = message;
  error.classList.remove('hidden');
  quizPanel.classList.remove('hidden');
  workoutScreen.classList.add('hidden');
  appScreen.classList.remove('workout-active');
}

function ensureWorkoutMonth(date) {
  if (workoutMode !== 'auto-generat' || workoutPlanMonth === trainingCalendar(date).key) return true;
  stopWorkout();
  showWorkoutFormError('El pla del mes anterior ha caducat. Genera nous entrenaments per al mes actual.');
  updateWorkoutAllocationFields();
  return false;
}

async function startWorkout(formData) {
  document.getElementById('monthly-review-panel')?.classList.add('hidden');
  workoutSetupMessage = '';
  excludedReplacementIds = new Set();
  workoutMode = formData.get('mode');
  workoutPlanMonth = workoutMode === 'auto-generat' ? trainingCalendar().key : '';
  try {
    workoutExercises = await createWorkoutExercises(formData);
  } catch (error) {
    workoutExercises = [];
    workoutSetupMessage = error.message;
  }
  if (!workoutExercises.length) {
    const formError = document.getElementById('workout-form-error');
    formError.textContent = workoutSetupMessage || 'No s’ha pogut preparar l’entrenament propi.';
    showWarning(formError.textContent);
    formError.classList.remove('hidden');
    quizPanel.classList.remove('hidden');
    workoutScreen.classList.add('hidden');
    return;
  }
  document.getElementById('workout-form-error')?.classList.add('hidden');
  currentExerciseIndex = 0;
  currentSeriesIndex = 0;
  workoutTotalSeconds = Number(formData.get('duration') || 30) * 60;
  beginWorkout();
  quizPanel.classList.add('hidden');
  workoutScreen.classList.remove('hidden');
  appScreen.classList.add('workout-active');
  calendarPanel.classList.add('hidden');
  document.getElementById('workout-complete-notice').classList.add('hidden');
  const setupNotice = document.getElementById('workout-setup-notice');
  showWarning(workoutSetupMessage);
  document.getElementById('workout-setup-message').textContent = workoutSetupMessage;
  setupNotice.classList.toggle('hidden', !workoutSetupMessage);
  document.getElementById('total-time').textContent = formatElapsedTime(workoutTotalSeconds);
  renderCurrentExercise();
}

function stageSeries(completed, data = {}) {
  const exercise = workoutExercises[currentExerciseIndex];
  const order = currentExerciseIndex + 1;
  const setNumber = currentSeriesIndex + 1;
  if (completed) exercise.performed = true;
  // A retry after a failed final upload replaces the same set.
  draftRows = draftRows.filter(row => row.order !== order || row.setNumber !== setNumber);
  draftRows.push({ exercise: { ...exercise }, setNumber, order, completed, data });
  saveWorkoutState();
}

async function saveAndExit(completed) {
  if (workoutSaving || !workoutActive) return;
  if (!draftRows.some(row => row.completed)) return finishWorkout(false);
  workoutSaving = true;
  pauseWorkoutClock();
  try {
    await ensureMonthlyTrainingLog();
    const entries = draftRows.map(row => ({
      ...row, data: { ...row.data, partial: !completed }
    }));
    if (completed && workoutMode === 'auto-generat') {
      entries.push({ exercise: { id: '', nameCa: 'Entrenament acabat', source: 'propi' },
        setNumber: 0, completed: true, data: { sessionCompleted: true } });
    }
    await writeWorkoutRows(entries);
    const updates = Object.values(draftRepetitions);
    const performed = draftRows.filter(row => row.completed).map(row => row.exercise);
    finishWorkout(completed);
    try {
      for (const exercise of performed) if (exercise.source === 'catalog') recordCatalogUsage(exercise.id);
      if (updates.length) await updateCurrentRepetitions(updates);
    } catch (error) {
      showWarning('El log s’ha desat, però no s’han pogut actualitzar totes les preferències. ' + error.message);
    }
    await reviewTriedExercises(performed);
  } catch (error) {
    showWarning('No s’ha pogut desar la sessió. ' + error.message);
  } finally {
    workoutSaving = false;
    syncWorkoutClock();
  }
}

function finishWorkout(completed = false) {
  stopWorkout();
  workoutScreen.classList.add('hidden');
  quizPanel.classList.remove('hidden');
  appScreen.classList.remove('workout-active');
  document.getElementById('workout-complete-notice').classList.toggle('hidden', !completed);
  currentExerciseIndex = 0;
  if (workoutMode === 'auto-generat') void refreshMonthlyEntry();
}

function advanceExercise() {
  if (!ensureWorkoutMonth()) return;
  const exercise = workoutExercises[currentExerciseIndex];
  if (currentSeriesIndex + 1 < getExerciseSeries(exercise)) {
    currentSeriesIndex += 1;
    saveWorkoutState();
    renderCurrentExercise();
    return;
  }

  if (currentExerciseIndex >= workoutExercises.length - 1) {
    return saveAndExit(true);
  }

  currentExerciseIndex += 1;
  currentSeriesIndex = 0;
  saveWorkoutState();
  renderCurrentExercise();
}

function extractGoogleId(value) {
  if (!value) return null;

  const normalized = value.trim();
  const patterns = [
    /[?&]id=([^&#]+)/,
    /[?&]folderid=([^&#]+)/i,
    /drive\.google\.com\/drive\/folders\/([A-Za-z0-9_-]+)/i,
    /drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)/i,
    /docs\.google\.com\/spreadsheets\/d\/([A-Za-z0-9_-]+)/i,
    /[A-Za-z0-9_-]{10,}/
  ];

  for (const pattern of patterns) {
    const match = normalized.match(pattern);
    if (match) {
      return match[1] || match[0];
    }
  }

  return null;
}

const driveSessionKey = 'fitflow-drive-session';

function restoreDriveSession(user) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(driveSessionKey));
    if (saved?.email === user.email && saved.client === GOOGLE_CLIENT_ID &&
        saved.expires > Date.now() + 60000 && saved.token) {
      accessToken = saved.token;
      setAccessStatus(true);
      if (directoryInput.value.trim()) validateDriveDirectory(directoryInput.value);
      return true;
    }
  } catch (error) { console.warn('Sessió no disponible', error); }
  return false;
}

function requestDriveAccess(prompt = '') {
  if (!tokenClient) {
    console.warn('Google token client no està preparat.');
    return;
  }

  const user = JSON.parse(localStorage.getItem(USER_KEY) || 'null');
  tokenClient.requestAccessToken({ prompt, hint: user?.email });
}

function setupGoogleAuth() {
  if (!window.google || !window.google.accounts) {
    console.warn('Google Identity Services encara no està disponible.');
    return;
  }

  tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: GOOGLE_CLIENT_ID,
    scope: 'https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/spreadsheets',
    callback: (response) => {
      sessionStorage.removeItem(driveSessionKey);
      accessToken = response.access_token || null;
      if (!accessToken) {
        setAccessStatus(false);
        googleLoginHeader?.classList.remove('hidden');
        showWarning('No s’ha autoritzat l’accés a Drive. Torna a connectar el compte de Google.');
        return;
      }
      const user = JSON.parse(localStorage.getItem(USER_KEY) || 'null');
      if (user && response.expires_in) {
        sessionStorage.setItem(driveSessionKey, JSON.stringify({
          email: user.email, client: GOOGLE_CLIENT_ID, token: accessToken,
          expires: Date.now() + Number(response.expires_in) * 1000
        }));
      }
      if (accessToken) {
        setAccessStatus(true);
        googleLoginHeader?.classList.add('hidden');
        const savedDirectory = localStorage.getItem(DIRECTORY_KEY) || directoryInput?.value.trim();
        if (savedDirectory) {
          validateDriveDirectory(savedDirectory);
        }
      }
    },
    error_callback: () => {
      sessionStorage.removeItem(driveSessionKey);
      accessToken = null;
      setAccessStatus(false);
      googleLoginHeader?.classList.remove('hidden');
    }
  });

  google.accounts.id.initialize({
    client_id: GOOGLE_CLIENT_ID,
    callback: handleCredentialResponse,
    auto_select: false,
    context: 'signin'
  });

  google.accounts.id.renderButton(document.getElementById('google-login-btn'), {
    theme: 'outline',
    size: 'large',
    width: '100%',
    text: 'continue_with'
  });

  if (googleLoginHeader) {
    google.accounts.id.renderButton(googleLoginHeader, {
      theme: 'outline',
      size: 'large',
      width: '180',
      text: 'continue_with'
    });
  }
}

function handleCredentialResponse(response) {
  if (!response.credential) {
    return;
  }

  const payload = JSON.parse(
    atob(response.credential.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))
  );

  const user = {
    name: payload.name || payload.given_name || 'Usuari',
    email: payload.email || 'sense-email@google.com'
  };

  setUser(user);
  sessionStorage.removeItem(driveSessionKey);
  requestDriveAccess();
  showApp();
  loadDirectoryPreference();
  updateDirectoryFlow();
}

function validateDriveDirectory(rawUrl) {
  return withProgress(() => checkDriveDirectory(rawUrl));
}

async function checkDriveDirectory(rawUrl) {
  const resultBox = directoryValidationResult;
  const url = rawUrl.trim();
  const id = extractGoogleId(url);

  if (!url || !id) {
    resultBox.innerHTML = '<strong>Directori no vàlid.</strong><br />Indica una URL o ID de Google Drive vàlid.';
    showWarning(directoryValidationResult.innerText || directoryValidationResult.textContent);
    setDirectoryStatus(false);
    updateDirectoryFlow(true);
    return;
  }

  if (!accessToken) {
    resultBox.innerHTML = `
      <strong>Primer has d’iniciar sessió amb Google.</strong><br />
      Necessitem autoritzar l’accés a Google Drive per poder llegir el directori o full compartit.
    `;
    showWarning(directoryValidationResult.innerText || directoryValidationResult.textContent);
    setDirectoryStatus(false);
    updateDirectoryFlow(true);
    return;
  }

  try {
    const files = await collectDriveFiles(id);
    await checkMonthlyEntry(files);
    try { await restoreMonthlyPlanSettings(files); }
    catch (error) { console.warn('No s’ha pogut recuperar la configuració del pla mensual.', error); }
    const carpetes = files.filter((item) => item.mimeType === 'application/vnd.google-apps.folder').length;
    const fitxers = files.filter((item) => item.mimeType !== 'application/vnd.google-apps.folder').length;
    const prefix = trainingFilePrefixInput.value.trim() || 'entrenament';
    const normalizedPrefix = prefix.toLocaleLowerCase();
    const matchingFiles = files.filter((item) => (
      item.mimeType !== 'application/vnd.google-apps.folder'
      && !/^Entrenament auto-generat \d{4}\.\d{2}\.xlsx$/i.test(item.name)
      && item.name.toLocaleLowerCase().startsWith(normalizedPrefix)
    ));
    const selectedTrainingFile = selectLatestTrainingFile(matchingFiles, prefix);

    if (selectedTrainingFile) {
      localStorage.setItem(TRAINING_FILE_KEY, JSON.stringify(selectedTrainingFile));
    } else {
      localStorage.removeItem(TRAINING_FILE_KEY);
    }

    resultBox.innerHTML = `
      <strong>Validació correcta.</strong><br />
      <strong>ID:</strong> ${escapeMarkup(id)}<br />
      <strong>Fitxers:</strong> ${fitxers}<br />
      <strong>Carpetes:</strong> ${carpetes}<br />
      <strong>Fitxer d'entrenament:</strong> ${escapeMarkup(selectedTrainingFile?.name || `No s'ha trobat cap fitxer amb el prefix "${prefix}"`)}<br />
      ${selectedTrainingFile?.path ? `<strong>Ubicació:</strong> ${escapeMarkup(selectedTrainingFile.path)}<br />` : ''}
      <strong>Accés:</strong> autoritzat amb Google OAuth.
    `;
    const catalogInfo = document.createElement('p');
    catalogInfo.textContent = 'Catàleg: ' + (findCatalogFile()?.name || 'Cap coincidència amb «' + catalogPrefix() + '»');
    resultBox.append(catalogInfo);
    setDirectoryStatus(true);
    setAccessStatus(true);
    updateDirectoryFlow();
  } catch (error) {
    resultBox.innerHTML = `
      <strong>No s’ha pogut validar el directori.</strong><br />
      Pot passar perquè el link no és accessible per aquest compte, perquè la carpeta no està compartida correctament o perquè falta autorització.
      <small>Error ${error.status || ''}: ${escapeMarkup(error.message)}</small>
    `;
    showWarning(directoryValidationResult.innerText || directoryValidationResult.textContent);
    setDirectoryStatus(false);
    updateDirectoryFlow(true);
    if (error.status === 401) {
      sessionStorage.removeItem(driveSessionKey);
      accessToken = null;
      setAccessStatus(false);
      googleLoginHeader?.classList.remove('hidden');
    }
  }
}

async function collectDriveFiles(rootId) {
  const files = [];
  const foldersToVisit = [{ id: rootId, path: '' }];
  const visitedFolders = new Set();

  while (foldersToVisit.length) {
    const currentFolder = foldersToVisit.shift();
    if (visitedFolders.has(currentFolder.id)) continue;
    visitedFolders.add(currentFolder.id);

    const children = await fetchDriveChildren(currentFolder.id);
    for (const child of children) {
      const childPath = currentFolder.path ? `${currentFolder.path}/${child.name}` : child.name;
      const fileWithPath = { ...child, path: childPath };
      files.push(fileWithPath);

      if (child.mimeType === 'application/vnd.google-apps.folder') {
        foldersToVisit.push({ id: child.id, path: childPath });
      }
    }
  }

  window.driveFiles = files;
  return files;
}

async function fetchDriveChildren(parentId) {
  const children = [];
  let pageToken = '';

  do {
    const query = encodeURIComponent(`'${parentId}' in parents and trashed=false`);
    const tokenQuery = pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '';
    const response = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,mimeType,modifiedTime),nextPageToken&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true${tokenQuery}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${accessToken}`
        }
      }
    );

    if (!response.ok) {
      let details = '';
      try {
        const errorData = await response.json();
        details = errorData.error?.message || '';
      } catch {
        details = response.statusText;
      }

      const error = new Error(details || 'Google Drive ha rebutjat la petició.');
      error.status = response.status;
      throw error;
    }

    const data = await response.json();
    children.push(...(data.files || []));
    pageToken = data.nextPageToken || '';
  } while (pageToken);

  return children;
}

function selectLatestTrainingFile(files, prefix) {
  if (!files.length) return null;

  const normalizedPrefix = prefix.toLocaleLowerCase();
  const getVersion = (file) => {
    const suffix = file.name.slice(normalizedPrefix.length);
    const dateMatch = suffix.match(/(20\d{2})[-_.]?(\d{2})[-_.]?(\d{2})/);
    if (dateMatch) {
      return { type: 'date', value: Number(`${dateMatch[1]}${dateMatch[2]}${dateMatch[3]}`) };
    }

    const numberMatch = suffix.match(/(?:^|[-_.\s])([0-9]+)(?:\D*)$/);
    return { type: 'number', value: numberMatch ? Number(numberMatch[1]) : 0 };
  };

  return [...files].sort((first, second) => {
    const firstVersion = getVersion(first);
    const secondVersion = getVersion(second);
    if (firstVersion.value !== secondVersion.value) {
      return secondVersion.value - firstVersion.value;
    }
    return new Date(second.modifiedTime || 0) - new Date(first.modifiedTime || 0);
  })[0];
}

function escapeMarkup(value) {
  const element = document.createElement('span');
  element.textContent = value;
  return element.innerHTML.replaceAll('"', '&quot;');
}

function showWarning(message) {
  if (!message) return;
  const dialog = document.getElementById('action-warning');
  const copy = document.getElementById('warning-text');
  copy.textContent = dialog.open ? copy.textContent + '\n\n' + message : message;
  dialog.oncancel = event => event.preventDefault();
  dialog.querySelector('button').onclick = () => dialog.close();
  if (!dialog.open) dialog.showModal();
}

let pendingActions = 0;
async function withProgress(action) {
  const progress = document.getElementById('action-progress');
  if (++pendingActions === 1) {
    progress.oncancel = event => event.preventDefault();
    progress.showModal();
  }
  try {
    return await action();
  } finally {
    if (--pendingActions === 0) progress.close();
  }
}

function submitAction(form, action) {
  form?.addEventListener('submit', event => {
    event.preventDefault();
    if (form.dataset.pending) return;
    form.dataset.pending = 'true';
    withProgress(() => action(event))
      .catch(error => showWarning(error.message))
      .finally(() => delete form.dataset.pending);
  });
}

function initApp() {
  setupMonthlyHub();
  setupPreferenceDialog();
  const directoryForm = document.getElementById('directory-form');
  const trainerForm = document.getElementById('trainer-form');

  if (directoryForm) {
    directoryForm.addEventListener('submit', (event) => {
      event.preventDefault();
      saveDirectoryPreference();
    });
  }

  document.getElementById('download-own-template')?.addEventListener('click', () => downloadSpreadsheetTemplate('propi'));
  document.getElementById('download-catalog-template')?.addEventListener('click', () => downloadSpreadsheetTemplate('catalog'));

  directorySettingsButton?.addEventListener('click', () => {
    if (directorySettings?.classList.contains('hidden')) {
      updateDirectoryFlow(true);
      return;
    }

    if (hasValidDirectory()) {
      updateDirectoryFlow();
    }
  });

  closeDirectorySettings?.addEventListener('click', () => {
    if (hasValidDirectory()) {
      directorySettingsOpen = false;
      updateDirectoryFlow();
    }
  });

  directoryInput?.addEventListener('input', () => {
    setDirectoryStatus(false);
  });

  catalogPrefixInput.addEventListener('input', () => {
    catalogExercises = [];
    setDirectoryStatus(false);
  });

  trainingFilePrefixInput?.addEventListener('input', () => {
    setDirectoryStatus(false);
  });

  if (trainerForm) {
    trainerForm.addEventListener('focusin', ({ target }) => {
      if (target.matches('input[type="number"][min="0"]') && target.value === '0') target.value = '';
    });
    trainerForm.addEventListener('focusout', ({ target }) => {
      if (target.matches('input[type="number"][min="0"]') && !target.value && !target.validity.badInput) target.value = '0';
    });
    trainerForm.addEventListener('input', updateWorkoutAllocationFields);
    trainerForm.addEventListener('change', updateWorkoutAllocationFields);
    trainerForm.addEventListener('change', event => {
      if (['daysForca', 'daysMobilitat', 'daysCardio'].includes(event.target.name)) updateCatalogZones(catalogExercises);
    });
    trainerForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const formData = new FormData(event.currentTarget);
      const action = formData.get('mode') === 'auto-generat' ? generateMonthlyPlan : startWorkout;
      void withProgress(() => action(formData)).catch(error => showWarning(error.message));
    });
  }

  document.querySelectorAll('input[name="mode"]').forEach((input) => {
    input.addEventListener('change', toggleModeFields);
  });
  document.querySelectorAll('input[name="hasPain"]').forEach((input) => {
    input.addEventListener('change', togglePainFields);
  });
  document.querySelectorAll('input[name="trainingType"]').forEach((input) => {
    input.addEventListener('change', () => updateCatalogZones(catalogExercises));
  });

  for (const id of ['completed-reps', 'completed-weight']) {
    const input = document.getElementById(id);
    input.addEventListener('input', () => {
      input.value = id === 'completed-reps'
        ? input.value.replace(/\D/g, '')
        : input.value.replace(/[^\d.,]/g, '').replace(/([.,])([\d.,]*)/, (_, separator, tail) => separator + tail.replace(/\D/g, ''));
    });
  }

  document.getElementById('complete-exercise-button')?.addEventListener('click', () => {
    const exercise = workoutExercises[currentExerciseIndex];
    const defaults = seriesDefaults(exercise);
    document.getElementById('completed-reps').value = /^\d+$/.test(defaults.reps) ? defaults.reps : '';
    document.getElementById('completed-weight').value = /^\d+([.,]\d+)?$/.test(defaults.weight) ? defaults.weight : '';
    document.getElementById('completed-discomfort').value = '';
    exerciseDialog.showModal();
  });
  document.getElementById('exercise-sets')?.addEventListener('click', () => {
    const editor = document.getElementById('exercise-series-editor');
    const button = document.getElementById('exercise-sets');
    editor.classList.remove('hidden');
    button.classList.add('hidden');
    editor.focus();
    editor.select();
  });
  document.getElementById('exercise-series-editor')?.addEventListener('blur', () => withProgress(commitSeriesChange));
  document.getElementById('cancel-exercise-button')?.addEventListener('click', () => exerciseDialog.close());
  submitAction(document.getElementById('exercise-log-form'), async (event) => {
    exerciseDialog.close();
    const hasLoggedData = ['completed-reps', 'completed-weight', 'completed-discomfort']
      .some((id) => document.getElementById(id).value.trim());
    if (!hasLoggedData) {
      emptyExerciseDialog.showModal();
      return;
    }
    const data = {
      reps: document.getElementById('completed-reps').value.trim(),
      weight: document.getElementById('completed-weight').value.trim(),
      discomfort: document.getElementById('completed-discomfort').value.trim()
    };
    maybeUpdateCurrentRepetitions(workoutExercises[currentExerciseIndex], data.reps, data.weight);
    stageSeries(true, data);
    return advanceExercise();
  });
  document.getElementById('cancel-empty-exercise-button')?.addEventListener('click', () => emptyExerciseDialog.close());
  submitAction(document.getElementById('empty-exercise-form'), async (event) => {
    emptyExerciseDialog.close();
    stageSeries(true);
    return advanceExercise();
  });
  document.getElementById('replace-exercise-button')?.addEventListener('click', () => replaceExerciseDialog.showModal());
  document.getElementById('cancel-replace-button')?.addEventListener('click', () => replaceExerciseDialog.close());
  submitAction(document.getElementById('replace-exercise-form'), async (event) => {
    const currentExercise = workoutExercises[currentExerciseIndex];
    const reason = new FormData(event.currentTarget).get('replaceReason');
    const replacement = findReplacementExercise(currentExercise);
    replaceExerciseDialog.close();
    currentExercise.status = 'Descartat';
    currentExercise.discardReason = reason;
    if (currentExercise.id) excludedReplacementIds.add(currentExercise.id);
    if (replacement) {
      const repetitions = await readCurrentRepetitions();
      const replacementData = applyCurrentRepetition({
        id: replacement.ID,
        nameCa: replacement['Nom CA'],
        reps: '',
        weight: '',
        totalSeries: 1
      }, repetitions.rows, repetitions.headers);
      workoutExercises[currentExerciseIndex] = {
        type: `${catalogPhase(replacement)} - ${replacement.Modalitat || 'Entrenament'}`,
        Dificultat: exerciseLevel(replacement), block: currentExercise.block, phase: catalogPhase(replacement),
        videoUrl: replacement.Link || replacement['Enllaç vídeo'] || replacement['Vídeo'] || '',
        nameCa: replacement['Nom CA'] || 'Exercici sense nom',
        nameEn: replacement['Nom EN'] || 'Exercise without name',
        sets: replacementData.sets || '', reps: replacementData.reps || '', weight: replacementData.weight || '',
        totalSeries: replacementData.totalSeries || 1,
        equipment: replacement['Material requerit'] || 'Cap',
        optionalEquipment: replacement['Material opcional'] || '',
        description: replacement['Instruccions CA'] || '',
        id: replacement.ID || '',
        source: 'catalog',
        assignedRegion: currentExercise.assignedRegion || '',
        zones: catalogGroups(replacement, workoutCriteria?.trainingType),
        status: 'Previst'
      };
      saveWorkoutState();
      renderCurrentExercise();
    } else {
      const setupNotice = document.getElementById('workout-setup-notice');
      document.getElementById('workout-setup-message').textContent = 'No hi ha cap altre exercici del mateix tipus disponible. Et quedes en aquest exercici.';
      showWarning(document.getElementById('workout-setup-message').textContent);
      setupNotice.classList.remove('hidden');
    }
  });
  document.getElementById('skip-exercise-button')?.addEventListener('click', () => skipExerciseDialog.showModal());
  document.getElementById('cancel-skip-button')?.addEventListener('click', () => skipExerciseDialog.close());
  submitAction(document.getElementById('skip-exercise-form'), async (event) => {
    workoutExercises[currentExerciseIndex].status = 'Saltat';
    stageSeries(false, { notes: 'Saltat' });
    skipExerciseDialog.close();
    return advanceExercise();
  });
  document.getElementById('resume-workout-form')?.addEventListener('submit', (event) => {
    event.preventDefault();
    const state = getPendingWorkoutState();
    resumeWorkoutDialog.close();
    if (state) void withProgress(() => resumeWorkout(state)).catch(error => showWarning(error.message));
  });
  document.getElementById('discard-resume-button')?.addEventListener('click', () => {
    clearWorkoutState();
    resumeWorkoutDialog.close();
  });
  setupWorkoutExit();
  const openCalendar = () => {
    calendarPanel.classList.remove('hidden');
    quizPanel.classList.add('hidden');
    workoutScreen.classList.add('hidden');
    void withProgress(renderCalendar).catch(error => showWarning(error.message));
  };
  document.getElementById('home-calendar-button')?.addEventListener('click', openCalendar);
  document.getElementById('close-calendar-button')?.addEventListener('click', () => {
    calendarPanel.classList.add('hidden');
    quizPanel.classList.remove('hidden');
  });
  document.getElementById('calendar-previous-button')?.addEventListener('click', () => {
    calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1);
    void withProgress(renderCalendar).catch(error => showWarning(error.message));
  });
  document.getElementById('calendar-next-button')?.addEventListener('click', () => {
    const currentMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const nextMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1);
    if (nextMonth <= currentMonth) {
      calendarMonth = nextMonth;
      void withProgress(renderCalendar).catch(error => showWarning(error.message));
    }
  });
  document.getElementById('close-workout-setup-notice')?.addEventListener('click', () => {
    document.getElementById('workout-setup-notice').classList.add('hidden');
  });

  const savedUser = JSON.parse(localStorage.getItem(USER_KEY) || 'null');
  if (savedUser) {
    setUser(savedUser);
    showApp();
  } else {
    showLogin();
  }

  loadDirectoryPreference();
  toggleModeFields();
  updateDirectoryFlow();
  setupGoogleAuth();

  if (savedUser) {
    if (!window.FITFLOW_CATALOG_PREVIEW && !restoreDriveSession(savedUser)) requestDriveAccess();
    offerWorkoutResume();
  }

  document.getElementById('logout-btn').addEventListener('click', () => {
    clearUser();
    monthlyEntryRequest++;
    monthlyEntry = { status: 'idle', month: '', file: null, plan: null };
    loadedMonthlySpec = null;
    document.querySelector('[name="mode"][value="propio"]').checked = true;
    updateWorkoutAllocationFields();
    clearWorkoutState();
    directoryInput.value = '';
    catalogPrefixInput.value = '';
    trainingFilePrefixInput.value = '';
    localStorage.removeItem(DIRECTORY_KEY);
    localStorage.removeItem(DIRECTORY_STATUS_KEY);
    localStorage.removeItem(CATALOG_PREFIX_KEY);
    localStorage.removeItem(TRAINING_PREFIX_KEY);
    localStorage.removeItem(TRAINING_FILE_KEY);
    if (google && google.accounts && google.accounts.id) {
      google.accounts.id.disableAutoSelect();
    }
  });
}

if (!window.FITFLOW_CATALOG_PREVIEW) initApp();
