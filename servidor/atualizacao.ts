import { pesquisarOportunidades } from "./assistentes.ts";
import { agora, diasEntre, hoje, type Banco, type Linha } from "./banco.ts";
import { config, iaDisponivel } from "./config.ts";
import { br, ErroRegra, listar, salvar } from "./crud.ts";
import { lerPrazosInscricao, linhasRelevantes } from "./datas.ts";
import { emAtualizacao, novidade, registrarConsulta } from "./historico.ts";
import { verificarFonte, verificarPrazos } from "./monitoramento.ts";
import { verificarNorma } from "./norma/biblioteca.ts";
import { arquivoParaTexto, decodificarHtml, htmlParaTexto } from "./norma/interpretar.ts";
import { baixar, comNovaTentativa, linkInexistente, type Baixado } from "./rede.ts";
import { conferirProjeto, obterJson } from "./salic.ts";
import { normalizar, sha256 } from "./texto.ts";

/**
 * Uma atualização é uma pesquisa completa num conjunto de fontes, com andamento, resultado e histórico próprios.
 * Ela compara e sinaliza. Prazos e textos legais só mudam por decisão de uma pessoa.
 */
export const partes = ["editais", "patrocinadores", "normas"] as const;
export type Parte = (typeof partes)[number];
export type TipoAtualizacao = Parte | "completa";
type Obter = (u: string) => Promise<Baixado>;
export type Dependencias = { obter?: Obter; obterSalic?: (u: string) => Promise<unknown>; pesquisaWeb?: ((db: Banco) => Promise<{ novos: number }>) | null };
type Tarefa = { rotulo: string; servidor: string; executar: () => Promise<unknown> };

const AUTOR = "Atualização automática";
const SEM_SINAL = 3 * 60_000;
const canal = /inscri(cao|coes)|(envi\w+|submet\w+|submissao|cadastr\w+|inscrev\w+)\b.*\b(projeto|proposta)|(solicita\w*|formulario).*patrocin|patrocini/;

/** Lê uma página ligada a um edital ou empresa: link quebrado, mudança de conteúdo, prazo divergente e canal novo. */
export async function verificarPagina(db: Banco, alvo: "edital" | "empresa", l: Linha, url: string, obter: Obter = baixar): Promise<string> {
  const link = alvo === "edital" ? `/editais/${l.id}` : `/empresas/${l.id}`, dia = hoje();
  const antes = db.prepare("SELECT * FROM paginas WHERE url = ?").get(url) as Linha | undefined;
  const guardar = (estado: string, detalhe: string, x: Linha = {}) => db.prepare(`INSERT INTO paginas (url, estado, hash, texto, canais, verificada_em, detalhe) VALUES (@url,@estado,@hash,@texto,@canais,@em,@detalhe)
    ON CONFLICT(url) DO UPDATE SET estado = @estado, hash = COALESCE(@hash, hash), texto = COALESCE(@texto, texto), canais = COALESCE(@canais, canais), verificada_em = @em, detalhe = @detalhe`).run({ url, estado, detalhe, em: agora(), hash: null, texto: null, canais: null, ...x });
  let b: Baixado, texto: string;
  try {
    b = await obter(url); texto = await arquivoParaTexto(b.corpo, b.mime);
    if (normalizar(texto).length < 80) throw new Error("A página não tem texto legível (pode depender de JavaScript).");
  } catch (e: any) {
    const morto = linkInexistente(e);
    registrarConsulta(db, alvo, l.id, url, false, morto ? `Link indisponível: ${e.message}` : e.message);
    guardar(morto ? "indisponivel" : "sem_acesso", e.message);
    if (morto && antes?.estado !== "indisponivel") novidade(db, { chave: `link-${url}-${dia}`, categoria: "conferencia", titulo: `Link indisponível: ${l.nome}`, detalhe: `${e.message} Procure o novo endereço e corrija o cadastro.`, fonte_url: url, link, conferir: true, tipoAlerta: "verificacao" });
    throw e;
  }
  const hash = sha256(normalizar(texto)), mudou = Boolean(antes?.hash) && antes!.hash !== hash, avisos: string[] = [];

  if (alvo === "edital") {
    const prazos = lerPrazosInscricao(texto), fins = [...new Set(prazos.map((p) => p.encerramento).filter((x): x is string => Boolean(x)))].sort();
    const ultimo = fins.at(-1), atual = l.data_encerramento as string | null;
    // Prazo maior que o cadastrado, ou outro prazo ainda por vencer quando o cadastrado nem aparece na página.
    if (ultimo && ultimo !== atual && (atual ? ultimo > atual || (!fins.includes(atual) && ultimo >= dia) : ultimo >= dia)) {
      const p = prazos.find((x) => x.encerramento === ultimo)!, abertura = p.abertura ?? l.data_abertura;
      avisos.push("prazo divergente");
      novidade(db, {
        chave: `prazo-${l.id}-${atual}-${ultimo}`, categoria: "prazo", titulo: l.nome, detalhe: `Encerramento no Radar: ${br(atual)}. Na página: ${br(ultimo)}. Trecho: “${p.trecho}”`, fonte_url: url, link, conferir: true, tipoAlerta: "alteracao_prazo",
        // Datas incoerentes entre si são só sinalizadas: a pessoa corrige no cadastro.
        sugestao: abertura && abertura > ultimo ? undefined : { data_encerramento: ultimo, ...(p.abertura && p.abertura !== l.data_abertura ? { data_abertura: p.abertura } : {}) },
      });
    } else if (atual && ultimo === atual && url === l.link_oficial && l.confianca === "confirmado_oficial" && l.ultima_verificacao !== dia) {
      // A própria página oficial ainda traz a data que uma pessoa já havia confirmado.
      salvar(db, AUTOR, "editais", { ultima_verificacao: dia }, l.id);
      avisos.push("prazo reconfirmado");
    }
  }
  let canais: string[] | null = null;
  if (alvo === "empresa" && !b.mime.includes("pdf")) {
    const { links } = htmlParaTexto(decodificarHtml(b.corpo, b.mime)), achados = new Map<string, string>();
    for (const x of links) if (x.texto.length > 5 && canal.test(normalizar(x.texto))) try { const u = new URL(x.href, b.urlFinal); u.hash = ""; if (/^https?:/.test(u.protocol) && u.href !== b.urlFinal) achados.set(u.href, x.texto.slice(0, 120)); } catch { /* endereço inválido na página */ }
    canais = [...achados.keys()];
    const velhos = antes?.canais ? new Set(JSON.parse(antes.canais) as string[]) : null;
    const novos = velhos ? canais.filter((u) => !velhos.has(u)) : l.canal === "sem_canal" ? canais : [];
    for (const u of novos.slice(0, 3)) if (![l.canal_inscricao, l.regulamento, l.site].includes(u)) { avisos.push("possível canal"); novidade(db, { chave: `canal-${l.id}-${u}`, categoria: "canal", titulo: `${l.nome}: ${achados.get(u)}`, detalhe: "Link novo ou ainda não cadastrado na página da empresa. Abra e confira se recebe projetos.", fonte_url: u, link, conferir: true }); }
  }
  if (mudou) {
    const novas = linhasRelevantes(antes!.texto ?? "", texto).join(" … ").slice(0, 500), pdf = b.mime.includes("pdf");
    if (novas || pdf) { avisos.push("conteúdo alterado"); novidade(db, { chave: `pagina-${l.id}-${hash}`, categoria: "conferencia", titulo: `${url === l.regulamento ? "Regulamento alterado" : "Página alterada"}: ${l.nome}`, detalhe: novas || "O arquivo mudou.", fonte_url: url, link, conferir: true, tipoAlerta: "regulamento" }); }
  }
  guardar("ok", "Acessível", { hash, texto, canais: canais && JSON.stringify(canais) });
  const resumo = avisos.length ? `Conferir: ${[...new Set(avisos)].join(", ")}` : antes?.hash ? "Sem alteração relevante" : "Primeira leitura registrada";
  registrarConsulta(db, alvo, l.id, url, true, resumo);
  return resumo;
}

function montar(db: Banco, parte: Parte, d: Required<Omit<Dependencias, "pesquisaWeb">> & Pick<Dependencias, "pesquisaWeb">): Tarefa[] {
  const servidor = (u: string) => { try { return new URL(u).hostname; } catch { return u; } };
  const t: Tarefa[] = (db.prepare("SELECT id, nome, url FROM fontes WHERE ativa = 1 AND grupo = ? ORDER BY id").all(parte) as Linha[]).map((f) => ({ rotulo: f.nome, servidor: servidor(f.url), executar: () => verificarFonte(db, f.id, d.obter, d.obterSalic) }));
  const paginas = (alvo: "edital" | "empresa", l: Linha, urls: (string | null)[]) => { for (const u of new Set(urls)) if (u) t.push({ rotulo: l.nome, servidor: servidor(u), executar: () => verificarPagina(db, alvo, l, u, d.obter) }); };
  if (parte === "editais") {
    // Encerrados há pouco continuam na lista: prorrogação costuma sair no fim do prazo.
    for (const e of listar(db, "editais")) if (e.situacao !== "suspenso" && (e.situacao !== "encerrado" || diasEntre(e.data_encerramento, hoje()) <= 30)) paginas("edital", e, [e.link_oficial, e.regulamento]);
    for (const p of db.prepare("SELECT id, nome FROM projetos WHERE mecanismo = 'rouanet' AND pronac IS NOT NULL AND situacao <> 'encerrado'").all() as Linha[]) t.push({ rotulo: `SALIC: ${p.nome}`, servidor: "salic", executar: () => conferirProjeto(db, p.id, d.obterSalic) });
    if (d.pesquisaWeb) t.push({ rotulo: "Pesquisa na web com IA", servidor: "ia", executar: async () => {
      try { const r = await d.pesquisaWeb!(db); registrarConsulta(db, "ia", null, "Pesquisa na web com IA", true, `${r.novos} oportunidade(s) nova(s) para triagem`); }
      catch (e: any) { registrarConsulta(db, "ia", null, "Pesquisa na web com IA", false, e.message); throw e; }
    } });
  }
  if (parte === "patrocinadores") for (const e of listar(db, "empresas")) paginas("empresa", e, [e.site, e.canal_inscricao, e.regulamento]);
  if (parte === "normas") for (const n of db.prepare("SELECT id, nome, apelido, link_oficial FROM normas WHERE vigencia <> 'revogada' OR id NOT IN (SELECT norma_id FROM norma_versoes)").all() as Linha[]) t.push({ rotulo: n.apelido || n.nome, servidor: servidor(n.link_oficial), executar: async () => {
    try { await verificarNorma(db, n.id, "sistema", d.obter); }
    catch (e: any) {
      if (linkInexistente(e)) novidade(db, { chave: `link-norma-${n.id}-${n.link_oficial}`, categoria: "conferencia", titulo: `Link indisponível: ${n.apelido || n.nome}`, detalhe: `${e.message} Procure o novo endereço oficial ou envie o arquivo na Biblioteca.`, fonte_url: n.link_oficial, link: `/biblioteca/${n.id}`, conferir: true, tipoAlerta: "verificacao" });
      throw e;
    }
  } });
  return t;
}

const destaProcesso = new Set<number>();
/** Uma atualização sem sinal há minutos morreu com o processo: libera a vez e registra o ocorrido. */
function liberarTravadas(db: Banco) {
  const limite = new Date(Date.now() - SEM_SINAL).toISOString();
  db.prepare("UPDATE atualizacoes SET estado = 'interrompida', fim = ?, erro = 'O servidor parou durante a atualização.' WHERE estado = 'andamento' AND pulso < ?").run(agora(), limite);
}
export function interromperDesteProcesso(db: Banco) {
  for (const id of destaProcesso) db.prepare("UPDATE atualizacoes SET estado = 'interrompida', fim = ?, erro = 'O servidor foi reiniciado durante a atualização.' WHERE id = ? AND estado = 'andamento'").run(agora(), id);
}

export function iniciarAtualizacao(db: Banco, tipo: TipoAtualizacao, gatilho: "manual" | "automatica", usuario: string, dep: Dependencias = {}): { id: number; fim: Promise<Linha> } {
  if (tipo !== "completa" && !partes.includes(tipo)) throw new ErroRegra("Tipo de atualização desconhecido.", 404);
  liberarTravadas(db);
  let id: number;
  try { id = Number(db.prepare("INSERT INTO atualizacoes (tipo, gatilho, usuario, inicio, pulso, etapa) VALUES (?,?,?,?,?,'Preparando')").run(tipo, gatilho, usuario, agora(), agora()).lastInsertRowid); }
  catch (e: any) { if (e.code === "SQLITE_CONSTRAINT_UNIQUE") throw new ErroRegra("Já há uma atualização em andamento.", 409); throw e; }
  destaProcesso.add(id);
  const pulso = setInterval(() => { try { db.prepare("UPDATE atualizacoes SET pulso = ? WHERE id = ?").run(agora(), id); } catch { /* banco fechado no desligamento */ } }, 20_000).unref();
  const fim = emAtualizacao.run(id, async () => {
    let erro: string | null = null, falhasInternas = 0;
    try {
      // A mesma página citada em vários cadastros é baixada uma vez só.
      const baixadas = new Map<string, Promise<Baixado>>(), base = dep.obter ?? ((u: string) => comNovaTentativa(() => baixar(u)));
      const obter: Obter = (u) => { let p = baixadas.get(u); if (!p) { p = base(u); p.catch(() => {}); baixadas.set(u, p); } return p; };
      const web = dep.pesquisaWeb !== undefined ? dep.pesquisaWeb : iaDisponivel() && config.pesquisaIA ? pesquisarOportunidades : null;
      const d = { obter, obterSalic: dep.obterSalic ?? ((u: string) => comNovaTentativa(() => obterJson(u))), pesquisaWeb: web };
      const tarefas = (tipo === "completa" ? partes : [tipo]).flatMap((p) => montar(db, p, d));
      db.prepare("UPDATE atualizacoes SET total = ? WHERE id = ?").run(tarefas.length, id);
      // Um acesso por vez em cada site; até cinco sites ao mesmo tempo.
      const filas = new Map<string, Tarefa[]>();
      for (const t of tarefas) filas.set(t.servidor, [...(filas.get(t.servidor) ?? []), t]);
      const lista = [...filas.values()].sort((a, b) => b.length - a.length);
      await Promise.all(Array.from({ length: 5 }, async () => {
        for (let f = lista.shift(); f; f = lista.shift()) for (const t of f) {
          db.prepare("UPDATE atualizacoes SET etapa = ?, pulso = ? WHERE id = ?").run(t.rotulo, agora(), id);
          const antes = contar(db, id).falhas;
          try { await t.executar(); } catch (e) { if (contar(db, id).falhas === antes) { falhasInternas++; console.error(`Atualização ${id}, ${t.rotulo}:`, e); } }
          db.prepare("UPDATE atualizacoes SET feitos = feitos + 1 WHERE id = ?").run(id);
        }
      }));
      if (tipo === "completa" || tipo === "editais") verificarPrazos(db);
      if (falhasInternas) erro = `${falhasInternas} verificação(ões) não puderam ser concluídas.`;
    } catch (e: any) { erro = e.message; console.error("Atualização:", e); falhasInternas = -1; }
    finally { clearInterval(pulso); destaProcesso.delete(id); }
    const c = contar(db, id);
    const estado = falhasInternas < 0 || (c.falhas && !c.consultadas) ? "falhou" : c.falhas || falhasInternas ? "parcial" : "concluida";
    db.prepare("UPDATE atualizacoes SET estado = ?, fim = ?, etapa = NULL, erro = ? WHERE id = ? AND estado = 'andamento'").run(estado, agora(), erro, id);
    return resumir(db, db.prepare("SELECT * FROM atualizacoes WHERE id = ?").get(id) as Linha);
  });
  return { id, fim };
}

const contar = (db: Banco, id: number) => db.prepare("SELECT COALESCE(sum(ok), 0) consultadas, COALESCE(sum(1 - ok), 0) falhas FROM consultas WHERE atualizacao_id = ?").get(id) as { consultadas: number; falhas: number };
const resumir = (db: Banco, a: Linha): Linha => ({ ...a, ...contar(db, a.id), novidades: (db.prepare("SELECT count(*) n FROM novidades WHERE atualizacao_id = ?").get(a.id) as Linha).n });

export function listarAtualizacoes(db: Banco, limite = 100): Linha[] {
  liberarTravadas(db);
  return (db.prepare("SELECT * FROM atualizacoes ORDER BY id DESC LIMIT ?").all(limite) as Linha[]).map((a) => resumir(db, a));
}
export function atualizacaoAtual(db: Banco) {
  liberarTravadas(db);
  const um = (w: string) => { const a = db.prepare(`SELECT * FROM atualizacoes WHERE ${w} ORDER BY id DESC LIMIT 1`).get() as Linha | undefined; return a ? resumir(db, a) : null; };
  return { andamento: um("estado = 'andamento'"), ultima: um("estado <> 'andamento'") };
}
export function detalharAtualizacao(db: Banco, id: number): Linha {
  const a = db.prepare("SELECT * FROM atualizacoes WHERE id = ?").get(id) as Linha | undefined;
  if (!a) throw new ErroRegra("Atualização não encontrada.", 404);
  const consultas = db.prepare(`SELECT c.*, COALESCE(CASE c.alvo WHEN 'fonte' THEN (SELECT nome FROM fontes WHERE id = c.alvo_id) WHEN 'norma' THEN (SELECT nome FROM normas WHERE id = c.alvo_id) WHEN 'edital' THEN (SELECT nome FROM editais WHERE id = c.alvo_id)
    WHEN 'empresa' THEN (SELECT nome FROM empresas WHERE id = c.alvo_id) WHEN 'salic' THEN (SELECT 'SALIC: ' || nome FROM projetos WHERE id = c.alvo_id) END, c.url) nome FROM consultas c WHERE atualizacao_id = ? ORDER BY ok, id`).all(id);
  return { ...resumir(db, a), lista: listarNovidades(db, { atualizacao: id }), consultas };
}

export function listarNovidades(db: Banco, f: { atualizacao?: number; categoria?: string; dias?: number; pendentes?: boolean } = {}): Linha[] {
  const cond: string[] = [], par: unknown[] = [];
  if (f.atualizacao) { cond.push("atualizacao_id = ?"); par.push(f.atualizacao); }
  if (f.categoria) { cond.push("categoria = ?"); par.push(f.categoria); }
  if (f.pendentes) cond.push("conferir = 1 AND conferida_em IS NULL");
  if (f.dias) { cond.push("em >= ?"); par.push(new Date(Date.now() - f.dias * 86_400_000).toISOString()); }
  return (db.prepare(`SELECT * FROM novidades ${cond.length ? `WHERE ${cond.join(" AND ")}` : ""} ORDER BY id DESC LIMIT 500`).all(...par) as Linha[]).map((n) => ({ ...n, sugestao: n.sugestao ? JSON.parse(n.sugestao) : null }));
}

/** Conferência humana. Aplicar um prazo sugerido exige que a pessoa declare ter aberto a fonte oficial. */
export function conferirNovidade(db: Banco, id: number, usuario: string, aplicar: boolean): Linha {
  return db.transaction(() => {
    const n = db.prepare("SELECT * FROM novidades WHERE id = ?").get(id) as Linha | undefined;
    if (!n) throw new ErroRegra("Novidade não encontrada.", 404);
    if (n.conferida_em) throw new ErroRegra("Esta novidade já foi conferida.", 409);
    if (aplicar) {
      const editalId = Number(/^\/editais\/(\d+)$/.exec(n.link ?? "")?.[1]), e = db.prepare("SELECT * FROM editais WHERE id = ?").get(editalId) as Linha | undefined;
      if (!n.sugestao || !e) throw new ErroRegra("Não há prazo para aplicar.", 409);
      const oficial = [e.link_oficial, e.regulamento].includes(n.fonte_url);
      salvar(db, usuario, "editais", { ...JSON.parse(n.sugestao), ...(oficial ? { confianca: "confirmado_oficial", ultima_verificacao: hoje() } : {}) }, editalId);
    }
    db.prepare("UPDATE novidades SET conferida_em = ?, conferida_por = ? WHERE id = ?").run(agora(), usuario, id);
    return { ok: true };
  })();
}
