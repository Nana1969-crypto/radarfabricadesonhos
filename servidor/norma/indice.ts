import type { Banco, Linha } from "../banco.ts";

/**
 * Índice semântico local (LSA): TF-IDF projetado em um subespaço de baixa dimensão por iteração de subespaço.
 * Aproxima textos que tratam do mesmo assunto com palavras diferentes, sem serviço externo.
 */
export type Indice = {
  ids: number[]; idf: Map<string, number>; idfPadrao: number;
  semelhantes(radicais: string[]): Map<number, number>;
};

const cache = new WeakMap<Banco, { marca: string; indice: Indice }>();

export function obterIndice(db: Banco): Indice {
  const marca = (db.prepare("SELECT group_concat(id) m FROM (SELECT id FROM norma_versoes WHERE estado = 'atual' ORDER BY id)").get() as Linha).m ?? "";
  const c = cache.get(db);
  if (c && c.marca === marca) return c.indice;
  const linhas = db.prepare("SELECT t.id, t.radicais FROM trechos t JOIN norma_versoes v ON v.id = t.versao_id WHERE v.estado = 'atual' ORDER BY t.id").all() as Linha[];
  const indice = construir(linhas.map((l) => ({ id: l.id, termos: l.radicais.split(" ").filter(Boolean) })));
  cache.set(db, { marca, indice });
  return indice;
}

export function construir(docs: { id: number; termos: string[] }[], dim = 80): Indice {
  const df = new Map<string, number>();
  for (const d of docs) for (const t of new Set(d.termos)) df.set(t, (df.get(t) ?? 0) + 1);
  const N = docs.length;
  const idf = new Map([...df].map(([t, n]) => [t, Math.log(1 + N / n)]));
  const idfPadrao = Math.log(1 + N);
  const vocab = new Map([...df].filter(([, n]) => n >= 2 && n < N * 0.6 + 2).map(([t], i) => [t, i]));
  const V = vocab.size, k = Math.min(dim, V, Math.max(1, N - 1));

  type Esparso = [number, number][];
  const vetor = (termos: string[]): Esparso => {
    const tf = new Map<number, number>();
    const inv: number[] = [];
    for (const t of termos) { const i = vocab.get(t); if (i !== undefined) { tf.set(i, (tf.get(i) ?? 0) + 1); inv[i] = idf.get(t)!; } }
    const v: Esparso = [...tf].map(([i, n]) => [i, (1 + Math.log(n)) * inv[i]]);
    const norma = Math.hypot(...v.map((x) => x[1])) || 1;
    return v.map(([i, x]) => [i, x / norma]);
  };
  const A = docs.map((d) => vetor(d.termos));

  let semente = 42;
  const rnd = () => { semente = (semente * 1664525 + 1013904223) >>> 0; return semente / 2 ** 32 - 0.5; };
  let Q = Array.from({ length: k }, () => Float64Array.from({ length: V }, rnd));
  const ortonormalizar = () => {
    for (let a = 0; a < k; a++) {
      for (let b = 0; b < a; b++) { let p = 0; for (let i = 0; i < V; i++) p += Q[a][i] * Q[b][i]; for (let i = 0; i < V; i++) Q[a][i] -= p * Q[b][i]; }
      let n = 0; for (let i = 0; i < V; i++) n += Q[a][i] ** 2; n = Math.sqrt(n) || 1;
      for (let i = 0; i < V; i++) Q[a][i] /= n;
    }
  };
  if (V && N > 1) {
    ortonormalizar();
    for (let it = 0; it < 5; it++) {
      Q = Q.map((q) => { const z = new Float64Array(V); for (const l of A) { let s = 0; for (const [i, x] of l) s += x * q[i]; if (s) for (const [i, x] of l) z[i] += s * x; } return z; });
      ortonormalizar();
    }
  }
  const projetar = (v: Esparso) => {
    const p = new Float64Array(k);
    for (let a = 0; a < k; a++) { let s = 0; for (const [i, x] of v) s += x * Q[a][i]; p[a] = s; }
    const n = Math.hypot(...p) || 1;
    return p.map((x) => x / n);
  };
  const D = V ? A.map(projetar) : [];
  return {
    ids: docs.map((d) => d.id), idf, idfPadrao,
    semelhantes(termos) {
      const v = vetor(termos), r = new Map<number, number>();
      if (!v.length || !D.length) return r;
      const q = projetar(v);
      D.forEach((d, j) => { let s = 0; for (let a = 0; a < k; a++) s += d[a] * q[a]; r.set(docs[j].id, s); });
      return r;
    },
  };
}
