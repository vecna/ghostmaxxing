/**
 * @module research-match-threshold/tables
 * @description
 * The tables of `tutorials/research-match-threshold.md`, from results.json and
 * results-persons.json.
 * `run.mjs analyse` puts each one between its two marks in the text, thus no
 * number of a table is typed by hand.
 */

export const RATES = [['today', 'Today'], ['0.01', '1%'], ['0.001', '0.1%']];
const NAMES = { 'face-api': 'face-api', 'yunet-sface': 'SFace', 'scrfd-arcface': 'InsightFace' };
const percent = (value, digits = 1) => `${(100 * value).toFixed(digits)}%`;
const range = ([low, high], format = String) => `${format(low)} to ${format(high)}`;
/** An interval of Student can go out of the values that a share can have. */
const limits = ([low, high]) => [Math.max(0, low), Math.min(1, high)];
const points = (value) => `${value > 0 ? '+' : ''}${Math.round(100 * value)}`;
const line = (cells) => `| ${cells.join(' | ')} |`;
const table = (head, rows) => [line(head), line(head.map((_, i) => (i ? '---:' : '---'))), ...rows.map(line)].join('\n');

function thresholds(results) {
   return table(['Model', 'Threshold today', 'Pairs accepted today, of 4753', '1%', '0.1%', '0.01%'], Object.values(results).map((r) => [
      r.name, r.today.threshold, `${r.today.matched}: ${percent(r.today.rate)} (${range(r.today.interval, percent)})`,
      ...r.calibration.map((c) => (c.threshold === null ? 'not calculated' : `${c.threshold} (${range(c.interval)})`)),
   ]));
}

function turned(results) {
   return table(['Model', 'Comparisons', ...RATES.map(([, label]) => `Accepted: ${label}`)], Object.values(results).map((r) => [
      r.name, r.turned.comparisons, ...RATES.map(([key]) => `${r.turned.matched[key]}: ${percent(r.turned.matched[key] / r.turned.comparisons, 2)}`),
   ]));
}

/** The poses recognised, with the interval in poses. */
const poses = (at, probes) => `${at.recognised} (${range(at.interval, (v) => Math.round(v * probes))})`;

const EFFECTS = ['all rates', '1% and 0.1%', '0.1% only', '1% only', 'none'];

/** The rates where a pattern has an effect, in words. */
export function effectLabel({ effect }) {
   if (effect.length === RATES.length) return 'all rates';
   return { '0.01,0.001': '1% and 0.1%', '0.001': '0.1% only', '0.01': '1% only', '': 'none' }[effect.join()] ?? effect.join(', ');
}

/** One model: the row without paint, then each pattern. The strongest one with the threshold of today is first. */
function patterns(r) {
   const order = [...r.patterns].sort((a, b) => a.at.today.recognised - b.at.today.recognised || a.at['0.01'].recognised - b.at['0.01'].recognised || a.at['0.001'].recognised - b.at['0.001'].recognised || (a.id < b.id ? -1 : 1));
   return table(['Pattern', 'No face', ...RATES.map(([, label]) => label), 'Effect'], [
      ['No paint', r.cleanNoFace, ...RATES.map(([key]) => poses(r.clean[key], r.probes)), ''],
      ...order.map((p) => [`\`${p.id}\``, p.noFace, ...RATES.map(([key]) => poses(p.at[key], r.probes)), `${effectLabel(p)}${p.stable ? '' : ' *'}`]),
   ]);
}

/** The patterns with less than half of the poses that the model recognises without paint, at each rate. */
export const strongPatterns = (r) => r.patterns.filter((p) => RATES.every(([key]) => p.at[key].recognised < r.clean[key].recognised / 2)).map((p) => p.id);

/** The patterns that are strong with each model, on generated faces and on the persons. */
export function strongWithEachModel(results, persons) {
   const onPersons = Object.values(persons.engines).map((r) => strongPatterns({ patterns: r.patterns, clean: Object.fromEntries(Object.entries(r.rates).map(([key, at]) => [key, at.clean])) }));
   const inAll = (lists) => lists[0].filter((id) => lists.every((list) => list.includes(id)));
   return { generated: inAll(Object.values(results).map(strongPatterns)), persons: inAll(onPersons) };
}

function effects(results) {
   return table(['Model', ...EFFECTS.map((e) => e[0].toUpperCase() + e.slice(1)), 'Not stable (*)', 'Less than half of the poses, at each rate'], Object.values(results).map((r) => {
      const labels = r.patterns.map(effectLabel);
      if (labels.some((label) => !EFFECTS.includes(label))) throw new Error('a pattern has an effect that the table of effects does not count');
      return [r.name, ...EFFECTS.map((e) => labels.filter((label) => label === e).length), r.patterns.filter((p) => !p.stable).length, strongPatterns(r).length];
   }));
}

function orders(results) {
   const label = Object.fromEntries(RATES);
   return table(['Model', 'From, to', 'Kendall tau-b', 'Comparisons of two patterns', 'Reversed', 'Reversed, with intervals without 0', 'Equal at one of the two rates only'], Object.values(results).flatMap((r) => r.orders.map((o) => [
      r.name, `${label[o.from]}, ${label[o.to]}`, `${o.tau} (${range(o.tauInterval)})`, o.comparisons, o.reversed, o.supported, o.tiedAtOne,
   ])));
}

/** The same thresholds on persons: the clean images, and the other persons that a model accepts. */
function personsClean({ engines }) {
   return table(['Model', 'Rate', 'Threshold', 'Different persons accepted', 'No paint: persons', 'No paint: generated faces', 'Difference, in points'], Object.entries(engines).flatMap(([id, r]) => RATES.map(([key, label]) => {
      const at = r.rates[key];
      return [NAMES[id], label, at.threshold, `${at.turned.accepted} of ${at.turned.comparisons}`, `${at.clean.recognised} of ${r.images}: ${percent(at.clean.recognised / r.images, 0)} (${range(limits(at.clean.interval), (v) => percent(v, 0))})`, `${at.clean.generated} of ${r.generatedImages}: ${percent(at.clean.generated / r.generatedImages, 0)}`, `${points(at.clean.difference)} (${range(at.clean.differenceInterval, points)})`];
   })));
}

function personsAgreement({ engines }) {
   const scale = ({ median, range: ends }, digits = 2) => { const short = (v) => Number(v.toFixed(digits)); return `${short(median)} (${range(ends, short)})`; };
   return table(['Model', 'Rate', 'Order: tau-b', 'Scale for tau-b', 'Near, of 45', 'Scale for near', 'Clearly more recognised', 'Clearly less recognised', 'Tau-b, two new persons only', 'Scale for two faces'], Object.entries(engines).flatMap(([id, r]) => RATES.map(([key, label]) => {
      const at = r.rates[key];
      return [NAMES[id], label, at.tau.toFixed(2), scale(at.small.tau), at.near, scale(at.small.near, 0), at.clearMore, at.clearLess, ...(at.groups.new?.small ? [at.groups.new.tau.toFixed(2), scale(at.groups.new.small)] : ['', ''])];
   })));
}

/** One row for each pattern, in percent: the persons, then the generated faces in brackets. */
function personsPatterns({ engines }) {
   const models = Object.entries(engines);
   const share = (at, images) => `${Math.round((100 * at.recognised) / images)} (${Math.round(100 * at.generated)})${at.clear ? ' !' : ''}`;
   const sum = (id) => models.reduce((s, [, r]) => s + RATES.reduce((t, [key]) => t + r.patterns.find((p) => p.id === id).at[key].recognised, 0), 0);
   const ids = models[0][1].patterns.map((p) => p.id).sort((a, b) => sum(a) - sum(b) || (a < b ? -1 : 1));
   return table(['Pattern', ...models.flatMap(([id]) => RATES.map(([, label]) => `${NAMES[id]}, ${label.toLowerCase()}`))], [
      ['No paint', ...models.flatMap(([, r]) => RATES.map(([key]) => `${Math.round((100 * r.rates[key].clean.recognised) / r.images)} (${Math.round((100 * r.rates[key].clean.generated) / r.generatedImages)})`))],
      ...ids.map((id) => [`\`${id}\``, ...models.flatMap(([, r]) => { const p = r.patterns.find((item) => item.id === id); return RATES.map(([key]) => share(p.at[key], r.images)); })]),
   ]);
}

export function makeTables(results, persons) {
   return {
      thresholds: thresholds(results), turned: turned(results), effects: effects(results), orders: orders(results),
      ...Object.fromEntries(Object.entries(results).map(([id, r]) => [id, patterns(r)])),
      'persons-clean': personsClean(persons), 'persons-agreement': personsAgreement(persons), 'persons-patterns': personsPatterns(persons),
   };
}

/** Put each table between `<!-- table:<name> -->` and `<!-- /table -->`. */
export function fillTables(text, results, persons) {
   const tables = makeTables(results, persons);
   const used = new Set();
   const filled = text.replace(/(<!-- table:([a-z-]+) -->)[\s\S]*?(<!-- \/table -->)/g, (_, start, name, end) => {
      if (!Object.hasOwn(tables, name)) throw new Error(`there is no table ${name}`);
      used.add(name);
      return `${start}\n\n${tables[name]}\n\n${end}`;
   });
   for (const name of Object.keys(tables)) if (!used.has(name)) throw new Error(`the report has no place for the table ${name}`);
   return filled;
}
