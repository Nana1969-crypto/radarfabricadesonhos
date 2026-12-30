import type { Banco, Linha } from "../banco.ts";
import { normalizar, radicais, radical } from "../texto.ts";
import { obterIndice } from "./indice.ts";

/** Expressões equivalentes no vocabulário de incentivo à cultura. */
const equivalencias: string[][] = [
  ["prorrogacao", "prorrogar", "dilacao"], ["readequacao", "remanejamento", "alteracao", "ajuste"], ["limite", "teto", "maximo"],
  ["remuneracao", "pagamento", "honorarios"], ["cache", "remuneracao"], ["proponente", "beneficiario"], ["patrocinador", "incentivador", "doador"], ["patrocinio", "incentivo", "doacao"],
  ["prestacao", "comprovacao"], ["contas", "resultados"], ["gratuito", "gratuidade", "gratuita"], ["acessibilidade", "deficiencia"], ["crianca", "adolescente", "menor"],
  ["divulgacao", "comunicacao", "publicidade"], ["captador", "captacao"], ["abatimento", "deducao", "desconto"], ["imposto", "tributo"], ["prazo", "periodo", "vigencia"],
  ["multa", "penalidade", "sancao"], ["ingresso", "bilhete"], ["conta", "bancaria"], ["compra", "aquisicao"], ["professor", "instrutor", "oficineiro"], ["show", "apresentacao", "espetaculo"],
];
const mapaEq = new Map<string, Set<string>>();
for (const g of equivalencias) { const r = g.map(radical); for (const x of r) mapaEq.set(x, new Set([...(mapaEq.get(x) ?? []), ...r])); }

/** Palavras de pergunta, que não dizem o assunto. */
const genericas = new Set(["permitido", "permitida", "exigido", "exigida", "feito", "feita", "preciso", "posso"].map(radical));
/** O texto legal vigente vem antes de orientação administrativa e de norma revogada ou minuta. */
const precedencia = (l: Linha) => (l.vigencia === "revogada" || l.vigencia === "minuta" ? 0.5 : 1) * (["manual", "orientacao"].includes(l.tipo) ? 0.7 : 1);

export type Referencia = { artigo?: string; paragrafo?: string; inciso?: string; numeroNorma?: string };

/** Reconhece "art. 18, § 3º, II", "parágrafo único do artigo 5", "Lei 8.313", "IN 29/2026". */
export function lerReferencia(q: string): Referencia {
  const r: Referencia = {};
  let m = /\bart(?:igo)?s?\.?\s*(\d{1,4})\s*(?:[º°ªo]\b|[º°ª])?(?:\s*-\s*([A-Za-z])\b)?/i.exec(q);
  if (m) r.artigo = m[1] + (Number(m[1]) < 10 ? "º" : "") + (m[2] ? `-${m[2].toUpperCase()}` : "");
  if ((m = /(?:§|par[áa]grafo)\s*(\d{1,3})/i.exec(q))) r.paragrafo = m[1] + (Number(m[1]) < 10 ? "º" : "");
  else if (/par[áa]grafo [úu]nico/i.test(q)) r.paragrafo = "único";
  if ((m = /\binciso\s+([IVXLCDM]+)\b/i.exec(q)) || (r.artigo && (m = /,\s*([IVXLCDM]+)\b/.exec(q)))) r.inciso = m[1].toUpperCase();
  if ((m = /\b(?:lei(?: complementar)?|decreto|instru[çc][ãa]o normativa|in|portaria|resolu[çc][ãa]o)\s*(?:minc|sedac|federal|estadual)?\s*(?:n[º°o.]*\s*)?(\d{1,3}(?:\.\d{3})+|\d{1,5})\b/i.exec(q))) r.numeroNorma = m[1].replace(/\./g, "");
  return r;
}

export function detectarMecanismo(q: string): string[] {
  const n = normalizar(q), s: string[] = [];
  if (/\brouanet\b|\bpronac\b|\bsalic\b|\bminc\b|\b8313\b|\b8 313\b|\blei federal\b/.test(n)) s.push("rouanet");
  if (/\blic rs\b|\blic\b(?! poa)|\bpro cultura\b|\bicms\b|\blei estadual\b|\bsedac\b/.test(n)) s.push("lic_rs");
  if (/\bmunicipal\b|\blic poa\b|\bissqn?\b|\biptu\b/.test(n)) s.push("municipal_poa");
  return s;
}

export type Resultado = {
  trecho_id: number; norma_id: number; norma: string; apelido: string | null; tipo: string; mecanismo: string; rotulo: string; estrutura: string; artigo: string | null; texto: string;
  link: string; versao_id: number; versao: number; coletada_em: string; vigencia: string; vigencia_verificada_em: string | null; ultima_verificacao: string | null; cobertura: number; pontos: number;
};

const selecao = `SELECT t.id trecho_id, n.id norma_id, n.nome norma, n.apelido, n.tipo, n.mecanismo, n.numero, t.rotulo, t.estrutura, t.artigo, t.texto, t.radicais, n.link_oficial link,
  v.id versao_id, v.numero versao, v.coletada_em, n.vigencia, n.vigencia_verificada_em, n.ultima_verificacao
  FROM trechos t JOIN norma_versoes v ON v.id = t.versao_id AND v.estado = 'atual' JOIN normas n ON n.id = v.norma_id`;

export type FiltroBusca = { mecanismos?: string[]; normaId?: number; tipo?: string; limite?: number };

export function buscarTrechos(db: Banco, q: string, f: FiltroBusca = {}): Resultado[] {
  const ref = lerReferencia(q);
  const semRef = q.replace(/\bart(?:igo)?s?\.?\s*\d+\s*[º°ª]?(?:-[A-Z])?/gi, " ").replace(/(?:§|par[áa]grafo)\s*(?:\d+\s*[º°ª]?|[úu]nico)/gi, " ").replace(/\binciso\s+[IVXLCDM]+\b/gi, " ")
    .replace(/\b(?:lei(?: complementar)?|decreto|instru[çc][ãa]o normativa|in|portaria)\s*(?:minc|sedac)?\s*(?:n[º°o.]*\s*)?\d[\d./]*/gi, " ").replace(/\b(rouanet|pronac|lic\/rs)\b/gi, " ");
  const todos = [...new Set(radicais(semRef))], assunto = todos.filter((t) => !genericas.has(t)), termos = assunto.length ? assunto : todos;
  const { idf, idfPadrao, semelhantes } = obterIndice(db);
  const pesos = termos.map((t) => ({ grupo: mapaEq.get(t) ?? new Set([t]), t, w: Math.max(...[...(mapaEq.get(t) ?? [t])].map((x) => (x === t ? idf.get(x) ?? 0 : 0)), 0) || idfPadrao }));
  const total = pesos.reduce((s, p) => s + p.w, 0) || 1;

  const cond: string[] = [], par: unknown[] = [];
  if (f.mecanismos?.length) { cond.push(`n.mecanismo IN (${f.mecanismos.map(() => "?").join(",")})`); par.push(...f.mecanismos); }
  if (f.normaId) { cond.push("n.id = ?"); par.push(f.normaId); }
  if (f.tipo) { cond.push("n.tipo = ?"); par.push(f.tipo); }
  if (ref.numeroNorma) {
    const existe = db.prepare("SELECT 1 FROM normas WHERE replace(numero, '.', '') = ? OR replace(numero, '.', '') LIKE ?").get(ref.numeroNorma, `${ref.numeroNorma}/%`);
    if (!existe) return [];
    cond.push("(replace(n.numero, '.', '') = ? OR replace(n.numero, '.', '') LIKE ?)"); par.push(ref.numeroNorma, `${ref.numeroNorma}/%`);
  }
  if (ref.artigo) { cond.push("t.artigo = ?"); par.push(ref.artigo); }

  const pontos = new Map<number, number>();
  const somar = (ids: number[], peso: number) => ids.forEach((id, i) => pontos.set(id, (pontos.get(id) ?? 0) + peso / (20 + i)));
  const where = cond.length ? ` WHERE ${cond.join(" AND ")}` : "";
  const permitidos = new Map((db.prepare(selecao + where).all(...par) as Linha[]).map((l) => [l.trecho_id as number, l]));
  if (!permitidos.size) return [];
  if (termos.length) {
    const expandidos = [...new Set(pesos.flatMap((p) => [...p.grupo]))].map((t) => `"${t}"`).join(" OR ");
    const lex = db.prepare("SELECT rowid id FROM trechos_fts WHERE trechos_fts MATCH ? ORDER BY bm25(trechos_fts)").all(expandidos) as { id: number }[];
    somar(lex.map((l) => l.id).filter((id) => permitidos.has(id)).slice(0, 80), 1);
    somar([...semelhantes([...termos, ...pesos.flatMap((p) => [...p.grupo])])].filter(([id, s]) => s > 0.15 && permitidos.has(id)).sort((a, b) => b[1] - a[1]).slice(0, 80).map(([id]) => id), 0.6);
  }
  if (ref.artigo) for (const id of permitidos.keys()) pontos.set(id, (pontos.get(id) ?? 0) + 0.001);

  const achados = [...pontos].map(([id, p]) => {
    const l = permitidos.get(id)!;
    const tem = new Set<string>(l.radicais.split(" "));
    const cobertura = termos.length ? pesos.reduce((s, x) => s + (tem.has(x.t) ? x.w : [...x.grupo].some((g) => tem.has(g)) ? x.w * 0.8 : 0), 0) / total : 1;
    const { radicais: _r, numero: _n, ...resto } = l;
    // A cobertura desempata a favor de trechos que tratam de tudo o que foi perguntado.
    return { ...resto, cobertura, pontos: p * (0.4 + cobertura) * precedencia(l) } as Resultado;
  });
  // Quem cobre bem menos da pergunta que o melhor resultado só faz ruído.
  const melhor = Math.max(0, ...achados.map((a) => a.cobertura));
  return achados.filter((a) => a.cobertura >= melhor * 0.4 && (a.cobertura > 0 || !termos.length)).sort((a, b) => b.pontos - a.pontos).slice(0, f.limite ?? 10);
}

/** Dispositivo mais específico dentro do trecho, para citar a unidade certa e não o artigo inteiro. */
export function dispositivoMaisProximo(db: Banco, r: Resultado, q: string): { rotulo: string; texto: string } {
  if (!r.artigo) return { rotulo: r.rotulo, texto: r.texto };
  const ref = lerReferencia(q);
  const ds = (db.prepare("SELECT * FROM dispositivos WHERE versao_id = ? AND artigo = ? ORDER BY ordem").all(r.versao_id, r.artigo) as Linha[]).filter((d) => r.texto.includes(d.texto));
  const alvo = ds.filter((d) => (!ref.paragrafo || d.paragrafo === ref.paragrafo) && (!ref.inciso || d.inciso === ref.inciso));
  const base = (ref.paragrafo || ref.inciso) && alvo.length ? alvo : ds;
  if (!base.length) return { rotulo: r.rotulo, texto: r.texto };
  if (ref.paragrafo || ref.inciso) return { rotulo: base[0].rotulo, texto: base[0].texto };
  const { idf, idfPadrao } = obterIndice(db);
  const termos = new Set(radicais(q));
  const nota = (d: Linha) => { const t = new Set(radicais(d.texto)); let s = 0; for (const x of termos) if (t.has(x) || [...(mapaEq.get(x) ?? [])].some((g) => t.has(g))) s += idf.get(x) ?? idfPadrao; return s; };
  const melhor = base.map((d) => ({ d, n: nota(d) })).sort((a, b) => b.n - a.n || a.d.ordem - b.d.ordem)[0].d;
  return { rotulo: melhor.rotulo, texto: melhor.texto };
}

/** Consulta direta por artigo, parágrafo, inciso ou palavra, na tela da biblioteca. */
export function buscarDispositivos(db: Banco, f: { artigo?: string; paragrafo?: string; inciso?: string; normaId?: number }, limite = 60): Linha[] {
  const cond = ["v.estado = 'atual'"], par: unknown[] = [];
  const ord = (x: string) => x.replace(/[^\dA-Za-zú-]/g, "").replace(/^(\d)(?=$|-)/, "$1º");
  if (f.artigo) { cond.push("d.artigo = ?"); par.push(ord(f.artigo)); }
  if (f.paragrafo) { cond.push("d.paragrafo = ?"); par.push(/^[úu]nico$/i.test(f.paragrafo.trim()) ? "único" : ord(f.paragrafo)); }
  if (f.inciso) { cond.push("d.inciso = ?"); par.push(f.inciso.trim().toUpperCase()); }
  if (f.normaId) { cond.push("n.id = ?"); par.push(f.normaId); }
  return db.prepare(`SELECT d.id, d.rotulo, d.texto, d.estrutura, d.tipo, n.id norma_id, n.nome norma, n.vigencia, n.link_oficial link, v.numero versao
    FROM dispositivos d JOIN norma_versoes v ON v.id = d.versao_id JOIN normas n ON n.id = v.norma_id WHERE ${cond.join(" AND ")} ORDER BY n.id, d.ordem LIMIT ?`).all(...par, limite) as Linha[];
}
