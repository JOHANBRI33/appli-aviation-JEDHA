/**
 * lib/qualite-photo.js — qualité d'une photo, calculée dans le navigateur
 *
 * Aide l'utilisateur à choisir parmi plusieurs photos du même avion, sans
 * jamais en écarter une : l'appli montre, l'utilisateur décide.
 *
 * Chaque photo est décodée (createImageBitmap) puis dessinée sur un <canvas>
 * réduit à ANALYSIS_SIZE px de côté, en niveaux de gris. Trois mesures :
 *
 *   - netteté : variance du Laplacien. Le Laplacien (noyau 3×3 : 4 au
 *     centre, -1 en haut, bas, gauche, droite) réagit aux changements brusques
 *     de luminosité, c'est-à-dire aux contours. Photo nette = contours francs
 *     = valeurs très dispersées = variance élevée. Photo floue = variance
 *     faible. C'est la SEULE mesure qui décide « La plus nette » (décision
 *     d'équipe du 07/12/2026). La valeur dépend du sujet : on ne compare que
 *     des photos d'une même série, jamais à un seuil absolu.
 *   - exposition : luminosité moyenne et part de pixels presque noirs ou
 *     presque blancs → indice « Sombre » ou « Surexposée ».
 *   - taille de l'avion : part de l'image qui se détache du fond. Le fond
 *     est estimé sur le bord de l'image (souvent du ciel) ; un pixel qui en
 *     diffère nettement est compté comme « sujet ». APPROXIMATION : marche
 *     bien sur fond de ciel, mal sur le tarmac ou devant des arbres. Sert
 *     seulement à l'indice « Avion petit ».
 *
 * Navigateur uniquement (canvas). Aucune dépendance.
 */

const ANALYSIS_SIZE = 512;     // côté maximal du canvas d'analyse, en px
const THUMB_SIZE = 240;        // côté maximal des miniatures, en px

// Seuils des indices (luminosité de 0 à 255)
const DARK_MEAN = 60;
const BRIGHT_MEAN = 200;
const CLIPPED_SHARE = 0.25;    // part de pixels brûlés ou bouchés au-delà de laquelle on prévient
const SUBJECT_DIFF = 40;       // écart au fond pour qu'un pixel compte comme « sujet »
const SMALL_SUBJECT = 0.04;    // sujet sous 4 % de l'image → « Avion petit »

/**
 * Analyse une photo.
 * @param {File|Blob} file
 * @returns {Promise<{
 *   readable: boolean,          // false : le navigateur ne sait pas la lire (HEIC hors Safari…)
 *   sharpness: number,          // variance du Laplacien (0 si illisible)
 *   exposure: 'ok' | 'dark' | 'bright',
 *   subjectShare: number,       // part de l'image occupée par le sujet, de 0 à 1
 *   small: boolean,             // indice « Avion petit »
 *   thumbUrl: string | null,    // miniature JPEG (URL blob, à libérer avec URL.revokeObjectURL)
 * }>}
 */
export async function analysePhoto(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return { readable: false, sharpness: 0, exposure: 'ok', subjectShare: 0, small: false, thumbUrl: null };
  }

  try {
    const gray = toGray(bitmap, ANALYSIS_SIZE);
    const sharpness = laplacianVariance(gray);
    const { exposure } = measureExposure(gray);
    const subjectShare = measureSubject(gray);
    const thumbUrl = await makeThumb(bitmap, THUMB_SIZE);
    return { readable: true, sharpness, exposure, subjectShare, small: subjectShare < SMALL_SUBJECT, thumbUrl };
  } finally {
    bitmap.close?.();
  }
}

/**
 * Indice de la photo la plus nette d'une série (netteté seule), ou -1 si
 * aucune n'est lisible.
 * @param {Array<{ quality?: { readable: boolean, sharpness: number } }>} items
 */
export function sharpestIndex(items) {
  let best = -1;
  items.forEach((item, index) => {
    const q = item.quality;
    if (q?.readable && (best === -1 || q.sharpness > items[best].quality.sharpness)) best = index;
  });
  return best;
}

// Une photo est « parmi les plus nettes » si sa netteté atteint au moins
// cette part de celle de la meilleure photo de la série
const SHARP_ENOUGH_SHARE = 0.5;

/**
 * Clés des photos les plus nettes d'une série, de la plus nette à la moins
 * nette : `max` au plus, et seulement celles dont la netteté atteint
 * SHARP_ENOUGH_SHARE de la meilleure (une photo floue n'est pas proposée).
 * Sert à pré-cocher les photos à garder ; l'utilisateur peut changer.
 * @param {Array<{ key: number, quality?: { readable: boolean, sharpness: number } }>} items
 * @param {number} max
 * @returns {number[]}
 */
export function sharpestKeys(items, max) {
  const readable = items
    .filter(item => item.quality?.readable)
    .sort((a, b) => b.quality.sharpness - a.quality.sharpness);
  if (readable.length === 0) return [];
  const best = readable[0].quality.sharpness;
  return readable
    .filter(item => item.quality.sharpness >= best * SHARP_ENOUGH_SHARE)
    .slice(0, max)
    .map(item => item.key);
}

// ─── Calculs ─────────────────────────────────────────────────────────────────

/** Dessine l'image réduite et renvoie ses pixels en niveaux de gris (0 à 255). */
function toGray(bitmap, maxSize) {
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(bitmap, 0, 0, width, height);
  const { data } = context.getImageData(0, 0, width, height);

  // Luminance (pondération habituelle de l'œil : le vert compte le plus)
  const pixels = new Float32Array(width * height);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    pixels[p] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  }
  return { pixels, width, height };
}

/** Variance du Laplacien (bords de l'image exclus). */
function laplacianVariance({ pixels, width, height }) {
  let sum = 0;
  let sumSquares = 0;
  let count = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const value = 4 * pixels[i] - pixels[i - 1] - pixels[i + 1] - pixels[i - width] - pixels[i + width];
      sum += value;
      sumSquares += value * value;
      count++;
    }
  }
  if (count === 0) return 0;
  const mean = sum / count;
  return sumSquares / count - mean * mean;
}

/** Luminosité moyenne et part de pixels presque noirs ou presque blancs. */
function measureExposure({ pixels }) {
  let sum = 0;
  let dark = 0;
  let bright = 0;
  for (const value of pixels) {
    sum += value;
    if (value < 16) dark++;
    else if (value > 240) bright++;
  }
  const mean = sum / pixels.length;
  let exposure = 'ok';
  if (mean < DARK_MEAN || dark / pixels.length > CLIPPED_SHARE) exposure = 'dark';
  else if (mean > BRIGHT_MEAN || bright / pixels.length > CLIPPED_SHARE) exposure = 'bright';
  return { exposure, mean };
}

/**
 * Part de l'image qui se détache du fond. Le fond = médiane des pixels du
 * bord (une bande de 4 % de chaque côté).
 */
function measureSubject({ pixels, width, height }) {
  const band = Math.max(1, Math.round(Math.min(width, height) * 0.04));
  const border = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x < band || y < band || x >= width - band || y >= height - band) border.push(pixels[y * width + x]);
    }
  }
  border.sort((a, b) => a - b);
  const background = border[Math.floor(border.length / 2)] ?? 0;

  let subject = 0;
  for (const value of pixels) {
    if (Math.abs(value - background) > SUBJECT_DIFF) subject++;
  }
  return subject / pixels.length;
}

/** Miniature JPEG (URL blob) : s'affiche même quand l'original est en HEIC. */
function makeThumb(bitmap, maxSize) {
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise(resolve => {
    canvas.toBlob(blob => resolve(blob ? URL.createObjectURL(blob) : null), 'image/jpeg', 0.8);
  });
}
