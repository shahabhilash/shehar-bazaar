// Lightweight 384-dim semantic embedding using Indian marketplace synonym expansion,
// word tokens, bigrams, and character trigrams (L2-normalized for pgvector cosine distance).

const DIM = 384;

const SYNONYM_GROUPS = [
  ['bullet', 'royal', 'enfield', 'classic', 'meteor', 'cruiser', 'bike', 'motorcycle'],
  ['scooty', 'scooter', 'activa', 'jupiter', 'access', 'ntorq', 'dio', 'ather', 'ola'],
  ['bike', 'motorcycle', 'two-wheeler', 'pulsar', 'apache', 'splendor', 'duke', 'r15', 'fz'],
  ['cycle', 'bicycle', 'ecicle', 'electric', 'hybrid'],
  ['car', 'hatchback', 'sedan', 'suv', 'swift', 'i20', 'city', 'nexon', 'maruti', 'hyundai'],
  ['phone', 'mobile', 'smartphone', 'iphone', 'android', 'samsung', 'oneplus', 'xiaomi', 'tablet'],
  ['laptop', 'notebook', 'macbook', 'ultrabook', 'pc', 'computer', 'dell', 'hp', 'lenovo'],
  ['ac', 'air', 'conditioner', 'cooling', 'split', 'window', 'fridge', 'refrigerator'],
  ['repair', 'service', 'fix', 'mechanic', 'technician', 'plumber', 'electrician', 'carpenter'],
  ['sofa', 'couch', 'settee', 'bed', 'mattress', 'furniture'],
  ['table', 'desk', 'chair', 'study', 'dining', 'furniture'],
  ['flat', 'apartment', 'house', 'home', 'room', 'bhk', 'rent', 'sale', 'property'],
];

const SYNONYM_MAP = new Map();
for (const group of SYNONYM_GROUPS) {
  for (const term of group) {
    const existing = SYNONYM_MAP.get(term) || new Set();
    group.forEach((g) => existing.add(g));
    SYNONYM_MAP.set(term, existing);
  }
}

function fnv1a(str, seed = 2166136261) {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function addFeature(vec, feature, weight) {
  const h1 = fnv1a(feature, 2166136261);
  const h2 = fnv1a(feature, 2166136267);
  const idx = h1 % DIM;
  const sign = (h2 & 1) === 0 ? 1 : -1;
  vec[idx] += sign * weight;
}

export function embedText(text) {
  const vec = new Float32Array(DIM);
  const cleaned = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .trim();

  if (!cleaned) {
    vec[0] = 1;
    return Array.from(vec);
  }

  const tokens = cleaned.split(/\s+/).filter((t) => t.length >= 2);

  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i];
    addFeature(vec, `w:${tok}`, 2.0);

    // Synonym expansion
    const syns = SYNONYM_MAP.get(tok);
    if (syns) {
      for (const syn of syns) {
        if (syn !== tok) addFeature(vec, `w:${syn}`, 0.9);
      }
    }

    // Word bigrams
    if (i + 1 < tokens.length) {
      addFeature(vec, `b:${tok}_${tokens[i + 1]}`, 1.4);
    }

    // Character trigrams for typo/prefix tolerance
    const padded = `^${tok}$`;
    for (let j = 0; j <= padded.length - 3; j += 1) {
      addFeature(vec, `c:${padded.slice(j, j + 3)}`, 0.45);
    }
  }

  let norm = 0;
  for (let i = 0; i < DIM; i += 1) norm += vec[i] * vec[i];
  norm = Math.sqrt(norm) || 1;

  const result = new Array(DIM);
  for (let i = 0; i < DIM; i += 1) {
    result[i] = Number((vec[i] / norm).toFixed(6));
  }
  return result;
}

export function toPgVector(vec) {
  return `[${vec.join(',')}]`;
}
