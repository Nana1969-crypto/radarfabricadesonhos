import { normalizar } from "./texto.ts";

const meses = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const mes = `(?:${meses.join("|")})`;
const iso = (d: string, m: number, a: string): string | null => {
  const s = `${a}-${String(m).padStart(2, "0")}-${d.padStart(2, "0")}`, t = new Date(`${s}T00:00:00Z`);
  return Number.isNaN(t.getTime()) || t.toISOString().slice(0, 10) !== s ? null : s;
};
type Achada = { data: string; i: number; fim: number };

/** Datas completas do trecho. Em "de 1º a 31 de julho de 2026", o dia inicial herda mês e ano da data final. */
function datas(t: string): Achada[] {
  const r: Achada[] = [];
  const por = (d: string, m: number, a: string, i: number, fim: number) => { const data = iso(d, m, a); if (data) r.push({ data, i, fim }); };
  for (const x of t.matchAll(/(\d{1,2})[/.](\d{1,2})[/.](20\d{2})\b/g)) por(x[1], Number(x[2]), x[3], x.index, x.index + x[0].length);
  for (const x of t.matchAll(new RegExp(`(\\d{1,2})[ºo°]? de (${mes})(?: de)? (20\\d{2})\\b`, "g"))) por(x[1], meses.indexOf(x[2]) + 1, x[3], x.index, x.index + x[0].length);
  for (const x of t.matchAll(new RegExp(`(\\d{1,2})[ºo°]?(?: de (${mes}))? (?:a|ate|e) (?:o dia )?\\d{1,2}[ºo°]? de (${mes})(?: de)? (20\\d{2})\\b`, "g"))) por(x[1], meses.indexOf(x[2] ?? x[3]) + 1, x[4], x.index, x.index + x[1].length);
  for (const x of t.matchAll(/(\d{1,2})[/.](\d{1,2}) (?:a|ate|e) \d{1,2}[/.]\d{1,2}[/.](20\d{2})\b/g)) por(x[1], Number(x[2]), x[3], x.index, x.index + x[1].length + x[2].length + 1);
  return r.sort((a, b) => a.i - b.i);
}

export type PrazoLido = { abertura: string | null; encerramento: string | null; trecho: string };

/**
 * Procura prazos de inscrição em texto livre. Só considera datas ligadas a "inscrições" ou "envio de propostas";
 * o resultado é indício para comparação, nunca é gravado como prazo sem uma pessoa conferir.
 */
export function lerPrazosInscricao(texto: string): PrazoLido[] {
  const plano = texto.replace(/\[Página \d+\]/g, " ").replace(/\s+/g, " ");
  const t = plano.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const mesmoTamanho = t.length === plano.length;
  const saida: PrazoLido[] = [], vistos = new Set<string>();
  for (const x of t.matchAll(/\binscri(?:cao|coes|to|tos|tas)\b|\bsubmiss(?:ao|oes)\b|\benvio d[aeo]s? (?:propostas|projetos)\b/g)) {
    let j = t.slice(x.index, x.index + 240);
    // Datas de outras fases não são prazo de inscrição.
    const corte = j.slice(8).search(/\bresultado|\bdivulga|\bexecucao|\bhabilitacao|\brecursos?\b|\bhomologa|\bcaptacao|\binscri(?:cao|coes)\b|\.\s+[a-z]/);
    if (corte >= 0) j = j.slice(0, corte + 8);
    const ds = datas(j);
    if (!ds.length) continue;
    let abertura: string | null = null, encerramento: string | null = null;
    for (let k = 0; k < ds.length; k++) {
      const antes = j.slice(Math.max(0, ds[k].i - 45), ds[k].i), prox = ds[k + 1];
      if (prox && /^[ºo°]?(?: de [a-z]+)?\s*(?:\([^)]*\)\s*)?(?:,?\s*(?:as\s*)?\d{1,2}h\d{0,2}\s*)?(?:a|ate|e|-|–)\s*(?:o dia\s*|as [\dh:]+ d[eo] (?:dia )?)?$/.test(j.slice(ds[k].fim, prox.i))) { abertura = ds[k].data; encerramento = prox.data; k++; continue; }
      if (/\b(?:ate|encerra\w*|termina\w*|prorrogad\w*(?: para)?|prazo final|fim)\b[^\d]*(?:\d{1,2}[h:]\d{0,2}[^\d]*)?$/.test(antes)) encerramento = ds[k].data;
      else if (/\b(?:a partir|abert\w*|abre\w*|inicio|iniciam?|comeca\w*)\b[^\d]*$/.test(antes)) abertura = ds[k].data;
    }
    if (!abertura && !encerramento || (abertura && encerramento && abertura > encerramento)) continue;
    const k = `${abertura}|${encerramento}`;
    if (vistos.has(k)) continue;
    vistos.add(k);
    const fim = ds.at(-1)!.fim;
    saida.push({ abertura, encerramento, trecho: (mesmoTamanho ? plano : t).slice(Math.max(0, x.index - 30), x.index + fim + 20).trim() });
  }
  return saida;
}

/** Linhas novas de uma página que merecem atenção. Menus, contadores e banners mudam todo dia e são ignorados. */
export function linhasRelevantes(antes: string, depois: string, limite = 4): string[] {
  const velhas = new Set(antes.split("\n").map(normalizar));
  return depois.split("\n").filter((l) => {
    const n = normalizar(l);
    return l.length > 15 && !velhas.has(n) && /inscri|prazo|prorrog|edital|editais|regulament|retifica|cronograma|chamada|selecao|patrocin|suspens|cancelad/.test(n);
  }).slice(0, limite);
}
