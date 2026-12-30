// Symmetrical paths for the interactive front and back body map.
// Coordinates describe the right half of each figure, relative to its centre.
const bodyOutline = 'M0 2 Q10 2 9 14 L8 19 5 23 5 28 20 34 Q26 36 27 47 L30 61 34 71 38 90 42 100 40 110 37 108 36 101 34 103 34 94 25 77 19 57 15 73 18 95 Q21 108 15 133 L14 141 Q18 153 12 171 L11 185 16 192 14 195 5 195 4 184 3 163 4 144 2 134 0 106 Z';
const commonMuscles = {
  forearm: 'M24 70 L30 67 Q35 76 37 90 L34 92 Q28 83 24 70Z',
  ankle: 'M5 176 L11 176 10 186 5 187Z',
  knee: 'M4 132 L14 132 13 141 5 142Z'
};
const frontMuscles = {
  ...commonMuscles,
  shoulder: 'M13 33 Q25 31 26 48 L20 45Z',
  chest: 'M1 38 Q9 33 14 36 L19 46 Q13 55 1 50Z',
  biceps: 'M20 47 L26 50 Q30 60 28 66 L23 68 Q19 57 20 47Z',
  abs: 'M1 53 L8 54 7 80 1 91Z',
  oblique: 'M10 54 L18 51 14 72 9 79Z',
  hip: 'M9 81 L15 75 17 89 9 94 2 91Z',
  quad: 'M10 94 L17 90 Q21 109 13 130 L7 129 5 113Z',
  inner: 'M1 93 L9 95 4 117 2 111Z',
  shin: 'M5 144 L14 143 11 174 7 174Z'
};
const backMuscles = {
  ...commonMuscles,
  traps: 'M1 26 L15 34 9 39 1 57Z',
  rearShoulder: 'M14 37 Q24 30 26 48 L19 46Z',
  triceps: 'M20 48 L26 50 30 65 23 68 19 57Z',
  upperBack: 'M3 56 L11 39 18 47 15 56 7 60Z',
  lats: 'M3 59 L18 54 14 71 7 77Z',
  lumbar: 'M1 60 L6 79 14 74 16 83 1 87Z',
  outer: 'M11 85 L16 84 18 99 15 102Z',
  glutes: 'M1 89 Q14 80 15 102 Q7 107 1 102Z',
  hamstrings: 'M2 105 Q11 108 18 103 L14 129 5 131Z',
  calves: 'M5 144 L14 143 Q17 157 10 174 L6 174 4 159Z'
};

function muscleKeys(groups) {
  const keys = new Set();
  const rules = [
    [/pectoral|pit/, 'chest'], [/biceps/, 'biceps'], [/triceps/, 'triceps'],
    [/avantbrac|canell/, 'forearm'], [/deltoideposterior|maneguet|infraespinos|rotadorsdespatlla/, 'rearShoulder'],
    [/espatll|deltoide(?!posterior)/, 'shoulder rearShoulder'],
    [/trapezi/, 'traps'], [/dorsal/, 'lats'], [/esquenaalta|escapul|toracic|romboide/, 'upperBack traps'],
    [/^esquena$/, 'upperBack lats lumbar'], [/abdomin/, 'abs'], [/oblic/, 'oblique'],
    [/lumbar|coreposterior|erectorsespinals|multifid/, 'lumbar'], [/^core$|tronc/, 'abs oblique lumbar'],
    [/gluti|glute/, 'glutes'], [/maluc|pelvis/, 'hip'], [/adductor/, 'inner'],
    [/abductor|glutimitja/, 'outer'], [/quadriceps/, 'quad'], [/isquio/, 'hamstrings'],
    [/bessons?|soli|panxell|gastrocnemi/, 'calves'], [/tibial|peroneal/, 'shin'], [/turmell/, 'ankle'],
    [/genoll/, 'knee'], [/^cames?$/, 'quad hamstrings calves shin'],
    [/cossencer|fullbody/, 'chest shoulder biceps triceps abs oblique upperBack lats glutes quad hamstrings calves']
  ];
  for (const token of getZoneTokens(groups)) {
    for (const [pattern, names] of rules) if (pattern.test(token)) names.split(' ').forEach(name => keys.add(name));
  }
  return keys;
}

function muscleMap(exercise) {
  const record = exercise.record || {};
  const catalog = catalogMatch(exercise);
  const primary = exercise.muscles || record['Grups musculars'] || catalog?.['Grups musculars'] ||
    exercise.primaryZones || record['Zones principals'] || catalog?.['Grups articulars'] || exercise.zones || '';
  const secondary = exercise.secondaryZones || record['Zones secundàries'] || catalog?.['Zones secundàries'] || '';
  const main = muscleKeys(primary), other = muscleKeys(secondary);
  const panel = document.createElement('div');
  panel.className = 'muscle-map';
  if (!main.size && !other.size) {
    panel.textContent = primary || 'Zona muscular no indicada';
    return panel;
  }
  const figure = (offset, paths) => {
    const regions = Object.entries(paths).map(([key,path]) => {
      const tone = main.has(key) ? 'primary-zone' : other.has(key) ? 'secondary-zone' : '';
      return `<path class="${tone}" d="${path}"/>`;
    }).join('');
    const half = `<path class="outline" d="${bodyOutline}"/>${regions}`;
    return `<g transform="translate(${offset} 0)">${half}<g transform="scale(-1 1)">${half}</g></g>`;
  };
  // Only fixed path data enters the SVG. Spreadsheet labels are plain text.
  panel.innerHTML = `<svg aria-hidden="true" viewBox="0 0 182 198">${figure(44,frontMuscles)}${figure(138,backMuscles)}</svg>`;
  const legend = document.createElement('div');
  for (const [label, groups, color] of [['Zona principal', primary, 'primary-zone'], ['Secundària', secondary, 'secondary-zone']]) {
    if (!groups) continue;
    const title = document.createElement('strong');
    title.className = color;
    title.textContent = label;
    const text = document.createElement('p');
    text.textContent = String(groups).split(/[;,]/).map(g=>g.trim()).filter(Boolean).join(' · ');
    legend.append(title,text);
  }
  panel.append(legend);
  return panel;
}
