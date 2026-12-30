import { agora, type Banco, type Linha } from "./banco.ts";
import { ErroRegra, salvar } from "./crud.ts";
import { normalizar, semelhanca } from "./texto.ts";

/** Mesmo endereço escrito de formas diferentes: protocolo, www, barra final, âncora e parâmetros de campanha. */
export function chaveUrl(url: string): string {
  try {
    const u = new URL(url);
    for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid|mc_)/i.test(k)) u.searchParams.delete(k);
    u.searchParams.sort();
    return `${u.hostname.replace(/^www\./, "")}${u.pathname.replace(/\/+$/, "")}${u.search}`.toLowerCase();
  } catch { return url.toLowerCase(); }
}

const societarias = new Set(["ltda", "sa", "s", "a", "eireli", "me", "epp", "cia", "companhia", "e", "do", "da", "de", "dos", "das"]);
const nucleo = (n: string) => normalizar(n.replace(/\(.*?\)/g, " ")).split(" ").filter((x) => x && !societarias.has(x));
/** O SALIC usa a razão social; o cadastro, o nome usual. É a mesma quando todas as palavras do nome usual estão na razão social. */
export function mesmaEmpresa(cadastro: string, razao: string): boolean {
  const a = nucleo(cadastro), b = new Set(nucleo(razao));
  return a.length > 0 && a.every((x) => b.has(x));
}

const numeros = (s: string) => (s.match(/\d+/g) ?? []).map(Number).sort((a, b) => a - b).join(",");
/** "Edital 27/2026" e "Edital 28/2026" são parecidos no texto, mas são editais diferentes. */
export const titulosEquivalentes = (a: string, b: string) => numeros(a) === numeros(b) && semelhanca(a, b) >= 0.6;

export type NovoAchado = { tipo?: "edital" | "empresa" | "norma"; titulo: string; url: string; resumo?: string | null; origem: string; dados?: unknown; base?: boolean };

/** Inclui um achado na triagem se ainda não for conhecido. Devolve o id quando é novo. */
export function registrarAchado(db: Banco, a: NovoAchado): number | null {
  const tipo = a.tipo ?? "edital", chave = tipo === "empresa" ? `empresa:${nucleo(a.titulo).join(" ")}` : chaveUrl(a.url);
  if (db.prepare("SELECT 1 FROM achados WHERE chave = ? OR url = ?").get(chave, a.url)) return null;
  let semelhante: string | null = null;
  if (tipo === "edital") {
    for (const e of db.prepare("SELECT nome, link_oficial, regulamento, fonte_url FROM editais").all() as Linha[]) {
      if ([e.link_oficial, e.regulamento, e.fonte_url].some((u) => u && chaveUrl(u) === chave)) return null;
      if (titulosEquivalentes(e.nome, a.titulo)) semelhante = e.nome;
    }
    semelhante ??= (db.prepare("SELECT titulo FROM achados WHERE tipo = 'edital' AND situacao = 'novo'").all() as Linha[]).find((x) => titulosEquivalentes(x.titulo, a.titulo))?.titulo ?? null;
  }
  if (tipo === "norma" && (db.prepare("SELECT link_oficial FROM normas").all() as Linha[]).some((n) => chaveUrl(n.link_oficial) === chave)) return null;
  if (tipo === "empresa" && (db.prepare("SELECT nome FROM empresas").all() as Linha[]).some((e) => mesmaEmpresa(e.nome, a.titulo))) return null;
  return Number(db.prepare("INSERT INTO achados (tipo, chave, titulo, url, resumo, origem, dados, semelhante, situacao, criado_em) VALUES (?,?,?,?,?,?,?,?,?,?)")
    .run(tipo, chave, a.titulo.slice(0, 300), a.url, a.resumo ?? null, a.origem, a.dados ? JSON.stringify(a.dados) : null, semelhante, a.base ? "base" : "novo", agora()).lastInsertRowid);
}

/** Cadastra uma empresa descoberta no SALIC, com os apoios e a fonte de cada um. */
export function incluirEmpresa(db: Banco, id: number, usuario: string): Linha {
  return db.transaction(() => {
    const a = db.prepare("SELECT * FROM achados WHERE id = ?").get(id) as Linha | undefined;
    if (!a || a.tipo !== "empresa" || !a.dados) throw new ErroRegra("Empresa não encontrada na triagem.", 404);
    if (a.situacao !== "novo") throw new ErroRegra("Este item já foi tratado.", 409);
    const p = JSON.parse(a.dados) as Linha;
    const e = salvar(db, usuario, "empresas", { nome: a.titulo, canal: "sem_canal", confianca: "nao_confirmado", mecanismos: ["rouanet"], areas: [], fonte_url: p.projetos[0].fonte, observacoes: "Incluída a partir de patrocínios registrados no SALIC. Falta pesquisar site, contato e forma de recebimento de propostas." });
    for (const x of p.projetos) salvar(db, usuario, "apoios", { empresa_id: e.id, projeto_apoiado: `${x.nome} (PRONAC ${x.pronac})`, ano: x.ano, mecanismo: "rouanet", descricao: `R$ ${Number(x.valor).toLocaleString("pt-BR", { minimumFractionDigits: 2 })} registrados no SALIC.`, fonte_url: x.fonte });
    db.prepare("UPDATE achados SET situacao = 'cadastrado' WHERE id = ?").run(id);
    return e;
  })();
}
