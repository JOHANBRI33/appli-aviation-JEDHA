#!/usr/bin/env node
/**
 * scripts/import-musees/run.js — musées d'aviation de France depuis Wikidata
 *
 * 1. Demande à Wikidata (SPARQL) les musées situés en France qui ont une
 *    position, et qui sont :
 *      - soit d'un type « musée d'aviation » (aviation museum, aerospace
 *        museum, air museum…, sous-types compris) ;
 *      - soit des musées dont le nom parle d'aviation (« aéro », « avia »,
 *        « de l'air », « hélico », « hydravion », « ailes »…).
 *    La 2e règle ramène des faux amis (« Musée de l'air pur »…) : c'est pour
 *    ça que l'équipe relit la liste.
 * 2. Fusionne avec scripts/import-musees/musees.json : un musée déjà présent
 *    garde la case `include` choisie par l'équipe ; un nouveau musée trouvé
 *    par son type est inclus d'office, un musée trouvé seulement par son nom
 *    est mis de côté (`include: false`) jusqu'à relecture.
 * 3. Photo Wikimedia Commons de chaque musée inclus, avec auteur et licence.
 * 4. Écrit supabase/seed/museums.sql (musées inclus, verified = true) et
 *    scripts/import-musees/apercu.md (liste à relire).
 *
 * Relire : ouvrir musees.json, passer `include` à false pour un musée qui
 * n'est pas un musée d'aviation (ou à true pour en garder un), relancer le
 * script, puis exécuter supabase/seed/museums.sql dans Supabase.
 *
 * Usage : npm run import:musees [-- --rafraichir]
 */

import fs from 'fs';
import path from 'path';
import { fetchCommonsImagesInfo } from '../../lib/wikidata.js';
import { fetchCached, readCache, writeCache, ROOT, sleep } from '../import-catalogue/outils.js';

const USER_AGENT = 'FlightHunter/1.0 (https://github.com/JOHANBRI33/appli-aviation-JEDHA; projet de formation Jedha)';
const DIR = path.join(ROOT, 'scripts', 'import-musees');
const LIST_FILE = path.join(DIR, 'musees.json');

// Libellés anglais des types Wikidata qui désignent un musée d'aviation
const MUSEUM_TYPE_LABELS = [
  'aviation museum', 'aerospace museum', 'air museum', 'aircraft museum',
  'aeronautical museum', 'military aviation museum', 'aviation heritage centre',
];

// Mots du nom français qui font penser à l'aviation (minuscules, sans accents
// pour « aero », avec les deux écritures pour les autres)
const NAME_PATTERN = "aéro|aero|avia|de l'air|de l’air|hélico|helico|hydravi|aérostat|aerostat|ailes |envol|aérien|aerien|planeur|concorde|caravelle|mermoz|saint-exup|blériot|bleriot";

// ─── 1. WIKIDATA (SPARQL) ─────────────────────────────────────────────────────

async function sparql(query) {
  const url = new URL('https://query.wikidata.org/sparql');
  url.searchParams.set('query', query);
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, 'Accept': 'application/sparql-results+json' },
  });
  if (!res.ok) throw new Error(`Wikidata SPARQL ${res.status}`);
  return (await res.json()).results.bindings;
}

/** Numéros Wikidata des types « musée d'aviation » (recherche par libellé exact). */
async function museumTypes() {
  const values = MUSEUM_TYPE_LABELS.map(l => `"${l}"@en`).join(' ');
  const rows = await sparql(`
SELECT DISTINCT ?type WHERE {
  VALUES ?label { ${values} }
  ?type rdfs:label ?label .
}`);
  return rows.map(r => r.type.value.split('/').pop());
}

/** Musées de France : par type, ou par nom (voir le haut du fichier). */
async function findMuseums(types) {
  const byType = types.length === 0 ? '' : `
  {
    VALUES ?type { ${types.map(t => `wd:${t}`).join(' ')} }
    ?m wdt:P17 wd:Q142 ; wdt:P31/wdt:P279* ?type .
    BIND("type" AS ?match)
  } UNION`;

  const rows = await sparql(`
SELECT ?m ?name ?coord ?image ?site ?frwiki ?cityLabel ?dept ?match WHERE {
  ${byType}
  {
    ?m wdt:P17 wd:Q142 ; wdt:P31/wdt:P279* wd:Q33506 ; rdfs:label ?n .
    FILTER(LANG(?n) = "fr" && REGEX(LCASE(STR(?n)), "${NAME_PATTERN}"))
    BIND("nom" AS ?match)
  }
  ?m wdt:P17 wd:Q142 ; wdt:P625 ?coord .
  FILTER NOT EXISTS { ?m wdt:P576 ?fin }        # musée fermé (date de dissolution)
  OPTIONAL { ?m rdfs:label ?name . FILTER(LANG(?name) = "fr") }
  OPTIONAL { ?m wdt:P18 ?image }
  OPTIONAL { ?m wdt:P856 ?site }
  OPTIONAL { ?frwiki schema:about ?m ; schema:isPartOf <https://fr.wikipedia.org/> }
  OPTIONAL {
    ?m wdt:P131 ?city .
    OPTIONAL { ?city wdt:P131* ?d . ?d wdt:P2586 ?dept }   # numéro du département
  }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "fr,en". }
}`);

  // Une ligne par musée (Wikidata répète un musée s'il a 2 photos, 2 sites…)
  const museums = {};
  for (const r of rows) {
    const id = r.m.value.split('/').pop();
    const [lon, lat] = /Point\(([-\d.]+) ([-\d.]+)\)/.exec(r.coord.value)?.slice(1).map(Number) ?? [];
    if (lat === undefined) continue;
    const prev = museums[id];
    museums[id] = {
      id,
      name: prev?.name ?? r.name?.value ?? id,
      city: prev?.city ?? r.cityLabel?.value ?? null,
      department: prev?.department ?? r.dept?.value ?? null,
      lat: prev?.lat ?? round(lat),
      lon: prev?.lon ?? round(lon),
      url: prev?.url ?? r.site?.value ?? null,
      wikipedia_url: prev?.wikipedia_url ?? r.frwiki?.value ?? null,
      image_file: prev?.image_file ?? (r.image ? decodeURIComponent(r.image.value.split('/').pop()).replace(/_/g, ' ') : null),
      // « type » l'emporte sur « nom » : c'est la règle la plus sûre
      match: prev?.match === 'type' || r.match.value === 'type' ? 'type' : 'nom',
    };
  }
  return Object.values(museums);
}

const round = n => Math.round(n * 1e5) / 1e5; // ~1 m, largement assez

// ─── 2. LISTE RELUE PAR L'ÉQUIPE ──────────────────────────────────────────────

function mergeWithList(found) {
  const previous = fs.existsSync(LIST_FILE) ? JSON.parse(fs.readFileSync(LIST_FILE, 'utf8')) : [];
  const choices = Object.fromEntries(previous.map(m => [m.id, m]));

  const merged = found.map(m => ({
    ...m,
    include: choices[m.id]?.include ?? m.match === 'type',
    note: choices[m.id]?.note ?? '',
  }));
  // Les musées ajoutés à la main dans musees.json (absents de Wikidata) sont gardés
  for (const m of previous) {
    if (!merged.some(x => x.id === m.id) && m.id.startsWith('manuel-')) merged.push(m);
  }
  merged.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  fs.writeFileSync(LIST_FILE, JSON.stringify(merged, null, 2) + '\n');
  return merged;
}

// ─── 3 et 4. PHOTOS, SQL, RAPPORT ─────────────────────────────────────────────

function sqlValue(value) {
  if (value === null || value === undefined || value === '') return 'NULL';
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return `'${String(value).replace(/'/g, "''")}'`;
}

const COLUMNS = [
  'id', 'name', 'city', 'department', 'lat', 'lon', 'url', 'wikipedia_url',
  'image_url', 'image_author', 'image_license', 'image_license_url', 'image_source_url',
  'source', 'verified',
];

function writeSql(rows) {
  if (rows.length === 0) {
    fs.writeFileSync(path.join(ROOT, 'supabase', 'seed', 'museums.sql'), '-- Aucun musée inclus : rien à importer.\n');
    return;
  }
  const updates = COLUMNS.filter(c => c !== 'id' && c !== 'verified')
    .map(c => `  ${c} = EXCLUDED.${c}`).join(',\n');
  const lines = [
    '-- supabase/seed/museums.sql',
    '-- Généré par npm run import:musees — NE PAS MODIFIER À LA MAIN',
    '-- (corriger scripts/import-musees/musees.json, puis relancer)',
    `-- ${new Date().toISOString().slice(0, 10)} : ${rows.length} musées`,
    '--',
    '-- À exécuter APRÈS supabase/migrations/015_museums.sql.',
    '-- Peut être relancé sans doublons. Un musée masqué à la main (visible = false)',
    '-- le reste. Sources : Wikidata (CC0), Wikimedia Commons (licence par photo).',
    '',
    'BEGIN;',
    '',
    `INSERT INTO public.museums (\n  ${COLUMNS.join(', ')}\n) VALUES`,
    rows.map(r => `  -- ${r.name}\n  (${COLUMNS.map(c => sqlValue(r[c])).join(', ')})`).join(',\n'),
    `ON CONFLICT (id) DO UPDATE SET\n${updates},\n  verified = true;`,
    '',
    'COMMIT;',
    '',
  ];
  fs.writeFileSync(path.join(ROOT, 'supabase', 'seed', 'museums.sql'), lines.join('\n'));
}

function writeApercu(list) {
  const kept = list.filter(m => m.include);
  const aside = list.filter(m => !m.include);
  const line = m => `| ${m.name} | ${m.city ?? '?'}${m.department ? ` (${m.department})` : ''} | ${m.match} | ${m.image_file ? 'oui' : 'non'} | ${m.url ? 'oui' : 'non'} | [${m.id}](https://www.wikidata.org/wiki/${m.id}) |`;
  const table = rows => ['| Musée | Ville | Trouvé par | Photo | Site | Wikidata |', '|---|---|---|---|---|---|', ...rows.map(line)].join('\n');
  const text = [
    '# Musées d\'aviation : aperçu de l\'import',
    '',
    `Généré le ${new Date().toISOString().slice(0, 10)} par \`npm run import:musees\`.`,
    `Inclus : ${kept.length}. Mis de côté : ${aside.length}.`,
    '',
    'Pour changer : `include` dans `musees.json`, puis relancer le script.',
    '',
    '## Inclus',
    '',
    table(kept),
    '',
    '## Mis de côté (trouvés seulement par leur nom, à vérifier)',
    '',
    table(aside),
    '',
  ].join('\n');
  fs.writeFileSync(path.join(DIR, 'apercu.md'), text);
}

async function main() {
  console.log('→ Types « musée d\'aviation » sur Wikidata');
  let found = readCache('musees-sparql').list;
  if (!found) {
    const types = await museumTypes();
    console.log(`  ${types.length} types : ${types.join(', ')}`);
    await sleep(1500);
    console.log('→ Musées de France (SPARQL)');
    found = await findMuseums(types);
    writeCache('musees-sparql', { list: found });
  }
  console.log(`  ${found.length} musées trouvés`);

  const list = mergeWithList(found);
  const kept = list.filter(m => m.include);

  console.log('→ Photos Commons');
  const files = kept.map(m => m.image_file).filter(Boolean);
  const images = await fetchCached('musees-commons', files, 50, fetchCommonsImagesInfo);

  const rows = kept.map(m => {
    const img = m.image_file ? images[m.image_file] : null;
    return {
      ...m,
      image_url: img?.thumbUrl ?? null,
      image_author: img?.author ?? null,
      image_license: img?.license ?? null,
      image_license_url: img?.licenseUrl ?? null,
      image_source_url: img?.sourceUrl ?? null,
      source: m.id.startsWith('manuel-') ? 'manuel' : 'wikidata',
      verified: true,
    };
  });

  writeSql(rows);
  writeApercu(list);
  console.log(`✓ supabase/seed/museums.sql : ${rows.length} musées`);
  console.log('✓ scripts/import-musees/apercu.md : liste à relire');
}

main().catch(err => {
  console.error('Erreur :', err.message);
  process.exit(1);
});
