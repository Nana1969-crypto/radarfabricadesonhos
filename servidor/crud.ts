import { agora, hoje, type Banco, type Linha } from "./banco.ts";
import { entidades, type Entidade } from "./entidades.ts";
import { alertar, registrar } from "./historico.ts";
import { enriquecerEdital, enriquecerProjeto, verificacaoVencida } from "./situacao.ts";
import { normalizar, semelhanca } from "./texto.ts";

export class ErroRegra extends Error {
  status: number;
  campo?: string;
  constructor(mensagem: string, status = 422, campo?: string) { super(mensagem); this.status = status; this.campo = campo; }
}

const reData = /^\d{4}-\d{2}-\d{2}$/;

function validar(ent: Entidade, corpo: Linha, parcial: boolean): Linha {
  const saida: Linha = {};
  for (const campo of ent.campos) {
    if (!(campo.nome in corpo)) {
      if (!parcial && campo.obrigatorio) throw new ErroRegra(`Preencha o campo “${campo.rotulo}”.`, 422, campo.nome);
      continue;
    }
    let x = corpo[campo.nome];
    if (typeof x === "string") x = x.trim();
    if (x === "" || x === undefined) x = null;
    const falha = (m: string) => { throw new ErroRegra(`${campo.rotulo}: ${m}`, 422, campo.nome); };
    if (campo.tipo === "booleano") { saida[campo.nome] = x ? 1 : 0; continue; }
    if (campo.tipo === "opcoes") {
      const l = x == null ? [] : x;
      if (!Array.isArray(l) || l.some((i) => !campo.opcoes!.some((p) => p.valor === i))) falha("opção inválida.");
      saida[campo.nome] = JSON.stringify(l); continue;
    }
    if (x == null) {
      if (campo.obrigatorio) throw new ErroRegra(`Preencha o campo “${campo.rotulo}”.`, 422, campo.nome);
      saida[campo.nome] = null; continue;
    }
    switch (campo.tipo) {
      case "data": if (!reData.test(x) || Number.isNaN(Date.parse(x)) || new Date(x).toISOString().slice(0, 10) !== x) falha("use uma data válida."); break;
      case "dinheiro": case "numero": x = Number(x); if (!Number.isFinite(x) || x < 0) falha("use um número maior ou igual a zero."); break;
      case "ref": x = Number(x); if (!Number.isInteger(x)) falha("seleção inválida."); break;
      case "url": if (!/^https?:\/\/[^\s]+\.[^\s]+$/i.test(x)) falha("use um endereço completo, começando com https://"); break;
      case "email": if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x)) falha("use um e-mail válido."); break;
      case "opcao": if (!campo.opcoes!.some((p) => p.valor === x)) falha("opção inválida."); break;
      default: x = String(x); if (x.length > 20000) falha("texto longo demais.");
    }
    saida[campo.nome] = x;
  }
  return saida;
}

/** Regras de confiabilidade e de separação entre projetos. Recebe o registro completo, já mesclado. */
function regras(db: Banco, nome: string, l: Linha, antes: Linha | null) {
  if (l.ultima_verificacao && l.ultima_verificacao > hoje()) throw new ErroRegra("A última verificação não pode ser uma data futura.", 422, "ultima_verificacao");
  if ("confianca" in l && l.confianca === "confirmado_oficial" && !(l.ultima_verificacao && (l.fonte_url || l.link_oficial || l.regulamento)))
    throw new ErroRegra("Para marcar como confirmado, informe o endereço oficial consultado e a data da verificação.", 422, "confianca");

  if (nome === "editais") {
    if (l.data_abertura && l.data_encerramento && l.data_encerramento < l.data_abertura) throw new ErroRegra("O encerramento não pode ser anterior à abertura.", 422, "data_encerramento");
    if (!l.link_oficial && !l.fonte_url && !l.regulamento) throw new ErroRegra("Informe ao menos um endereço: link oficial, regulamento ou fonte da informação.", 422, "link_oficial");
  }
  // Duplicatas: a mesma grafia sem acento, pontuação ou sigla societária.
  if (nome === "editais" && !antes) {
    const igual = (db.prepare("SELECT nome, instituicao FROM editais").all() as Linha[]).find((e) => normalizar(e.nome) === normalizar(l.nome) && normalizar(e.instituicao) === normalizar(l.instituicao));
    if (igual) throw new ErroRegra(`Este edital já está cadastrado: “${igual.nome}”.`, 409, "nome");
  }
  if (nome === "empresas" && !antes) {
    const limpo = (s: string) => normalizar(s).replace(/ (s a|sa|ltda|eireli)$/, ""), igual = (db.prepare("SELECT nome FROM empresas").all() as Linha[]).find((e) => limpo(e.nome) === limpo(l.nome));
    if (igual) throw new ErroRegra(`Esta empresa já está cadastrada: “${igual.nome}”.`, 409, "nome");
  }
  if (nome === "empresas" && ["edital_aberto", "selecao_periodica", "cadastro_continuo"].includes(l.canal) && !l.fonte_url && !l.canal_inscricao && !l.regulamento)
    throw new ErroRegra("Para afirmar que a empresa recebe projetos, informe a fonte que comprova.", 422, "fonte_url");
  if (nome === "normas" && ["vigente", "alterada", "revogada"].includes(l.vigencia) && !l.vigencia_verificada_em)
    throw new ErroRegra("Informe quando a vigência foi conferida.", 422, "vigencia_verificada_em");

  if (nome === "projetos" && l.mecanismo === "rouanet" && l.salic_confirmado_em) {
    if (l.salic_confirmado_em > hoje()) throw new ErroRegra("A data da conferência não pode ser futura.", 422, "salic_confirmado_em");
    const faltas = ([["pronac", "PRONAC"], ["valor_aprovado", "valor aprovado"], ...(l.situacao === "em_captacao" ? [["captacao_fim", "fim do prazo de captação"]] : [])] as [string, string][]).filter(([k]) => l[k] == null);
    if (faltas.length) throw new ErroRegra(`Para registrar a conferência no SALIC, informe também: ${faltas.map(([, r]) => r).join(", ")}.`, 422, faltas[0][0]);
  }
  if (nome === "despesas" && l.situacao === "a_captar") {
    const outras = db.prepare("SELECT d.*, p.nome AS projeto FROM despesas d JOIN projetos p ON p.id = d.projeto_id WHERE d.projeto_id <> ? AND d.situacao = 'financiada'").all(l.projeto_id) as Linha[];
    const igual = outras.find((d) => semelhanca(d.descricao, l.descricao) >= 0.6);
    if (igual && (l.justificativa_distincao ?? "").length < 20)
      throw new ErroRegra(`Despesa semelhante já foi financiada em “${igual.projeto}”: “${igual.descricao}”. Ela não pode ser apresentada como necessidade de captação. Se for realmente outra despesa, explique a diferença.`, 409, "justificativa_distincao");
  }
  if (nome === "relacionamentos") {
    if (l.projeto_id && l.projeto_id !== antes?.projeto_id) {
      const p = db.prepare("SELECT * FROM projetos WHERE id = ?").get(l.projeto_id) as Linha | undefined;
      if (p && enriquecerProjeto(p).captacao_encerrada) throw new ErroRegra(`“${p.nome}” já concluiu a captação e não pode ser oferecido a novos patrocinadores.`, 409, "projeto_id");
    }
    if (l.status === "patrocinio_formalizado" && l.valor_formalizado == null) throw new ErroRegra("Informe o valor formalizado.", 422, "valor_formalizado");
  }
  if (nome === "propostas" && !antes) {
    const r = db.prepare("SELECT p.* FROM relacionamentos r LEFT JOIN projetos p ON p.id = r.projeto_id WHERE r.id = ?").get(l.relacionamento_id) as Linha | undefined;
    if (!r?.id) throw new ErroRegra("Defina o projeto apresentado neste contato antes de registrar a proposta.", 409);
    if (enriquecerProjeto(r).salic_pendente) throw new ErroRegra(`Confira os dados de “${r.nome}” no SALIC e registre a data no cadastro do projeto antes de enviar propostas.`, 409);
  }
}

const tituloDe = (db: Banco, nome: string, l: Linha): string => {
  if (nome === "relacionamentos") return (db.prepare("SELECT nome FROM empresas WHERE id = ?").get(l.empresa_id) as Linha)?.nome ?? "Contato";
  if (nome === "interacoes") return "Registro de comunicação";
  return String(l[entidades[nome].titulo] ?? "");
};

function depois(db: Banco, nome: string, l: Linha, antes: Linha | null) {
  if (nome === "editais") {
    const link = `/editais/${l.id}`;
    if (!antes) alertar(db, { chave: `edital-novo-${l.id}`, tipo: "novo_edital", titulo: "Nova oportunidade cadastrada", mensagem: l.nome, link });
    else {
      for (const [k, r] of [["data_encerramento", "encerramento"], ["data_abertura", "abertura"]] as const)
        if (antes[k] !== l[k]) alertar(db, { chave: `edital-${k}-${l.id}-${l[k]}-${l.atualizado_em}`, tipo: "alteracao_prazo", titulo: `Prazo alterado: ${l.nome}`, mensagem: `Data de ${r}: ${br(antes[k])} → ${br(l[k])}`, link });
      if (antes.regulamento !== l.regulamento && l.regulamento) alertar(db, { chave: `edital-reg-${l.id}-${l.atualizado_em}`, tipo: "regulamento", titulo: `Regulamento atualizado: ${l.nome}`, mensagem: l.regulamento, link });
    }
  }
  if (nome === "propostas" && !antes) {
    db.prepare("UPDATE relacionamentos SET status = 'proposta_enviada', atualizado_em = ? WHERE id = ? AND status IN ('identificada','em_pesquisa','elegivel','contato_pendente','contatada','sem_retorno')").run(agora(), l.relacionamento_id);
  }
}
export const br = (d?: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "não informada");

export function salvar(db: Banco, usuario: string, nome: string, corpo: Linha, id?: number): Linha {
  const ent = entidades[nome];
  return db.transaction(() => {
    const antes = id ? (db.prepare(`SELECT * FROM ${ent.tabela} WHERE id = ?`).get(id) as Linha | undefined) : null;
    if (id && !antes) throw new ErroRegra("Registro não encontrado.", 404);
    const dados = validar(ent, corpo, Boolean(id));
    regras(db, nome, { ...(antes ?? {}), ...dados }, antes ?? null);
    const t = agora();
    const campos = Object.keys(dados);
    try {
      if (id) {
        if (campos.length) db.prepare(`UPDATE ${ent.tabela} SET ${campos.map((k) => `${k} = @${k}`).join(", ")}, atualizado_em = @_t WHERE id = @_id`).run({ ...dados, _t: t, _id: id });
      } else {
        id = Number(db.prepare(`INSERT INTO ${ent.tabela} (${[...campos, "criado_em", "atualizado_em"].join(", ")}) VALUES (${[...campos.map((k) => "@" + k), "@_t", "@_t"].join(", ")})`).run({ ...dados, _t: t }).lastInsertRowid);
      }
    } catch (e: any) {
      if (e.code === "SQLITE_CONSTRAINT_UNIQUE") throw new ErroRegra("Já existe um registro com esses dados.", 409);
      if (e.code === "SQLITE_CONSTRAINT_FOREIGNKEY") throw new ErroRegra("O registro relacionado não existe.", 422);
      throw e;
    }
    const linha = db.prepare(`SELECT * FROM ${ent.tabela} WHERE id = ?`).get(id) as Linha;
    registrar(db, usuario, antes ? "alteração" : "inclusão", nome, id!, tituloDe(db, nome, linha), antes, linha);
    depois(db, nome, linha, antes ?? null);
    return enriquecer(db, nome, linha);
  })();
}

export function excluir(db: Banco, usuario: string, nome: string, id: number) {
  const ent = entidades[nome];
  db.transaction(() => {
    const antes = db.prepare(`SELECT * FROM ${ent.tabela} WHERE id = ?`).get(id) as Linha | undefined;
    if (!antes) throw new ErroRegra("Registro não encontrado.", 404);
    const titulo = tituloDe(db, nome, antes);
    try { db.prepare(`DELETE FROM ${ent.tabela} WHERE id = ?`).run(id); }
    catch (e: any) {
      if (e.code === "SQLITE_CONSTRAINT_FOREIGNKEY") throw new ErroRegra("Há contatos ligados a este registro. Exclua ou altere os contatos antes.", 409);
      throw e;
    }
    registrar(db, usuario, "exclusão", nome, id, titulo, antes, null);
  })();
}

export function enriquecer(db: Banco, nome: string, l: Linha): Linha {
  if (nome === "editais") l = enriquecerEdital(l);
  if (nome === "projetos") l = enriquecerProjeto(l);
  if (nome === "empresas") l = { ...l, verificacao_vencida: verificacaoVencida(l), apoios_comprovados: (db.prepare("SELECT count(*) n FROM apoios WHERE empresa_id = ?").get(l.id) as Linha).n };
  if (nome === "relacionamentos") {
    const x = db.prepare(`SELECT e.nome empresa, p.nome projeto, d.nome edital, (SELECT max(data) FROM interacoes WHERE relacionamento_id = r.id) ultima_interacao,
      (SELECT valor_solicitado FROM propostas WHERE relacionamento_id = r.id ORDER BY data_envio DESC, id DESC LIMIT 1) valor_solicitado
      FROM relacionamentos r JOIN empresas e ON e.id = r.empresa_id LEFT JOIN projetos p ON p.id = r.projeto_id LEFT JOIN editais d ON d.id = r.edital_id WHERE r.id = ?`).get(l.id) as Linha;
    l = { ...l, ...x };
  }
  for (const campo of entidades[nome]?.campos ?? []) if (campo.tipo === "opcoes" && typeof l[campo.nome] === "string") l = { ...l, [campo.nome]: JSON.parse(l[campo.nome]) };
  return l;
}

export function listar(db: Banco, nome: string, filtro: Linha = {}): Linha[] {
  const ent = entidades[nome];
  const pai = ent.pai && filtro[ent.pai] ? { sql: ` WHERE ${ent.pai} = ?`, p: [Number(filtro[ent.pai])] } : { sql: "", p: [] };
  return (db.prepare(`SELECT * FROM ${ent.tabela}${pai.sql} ORDER BY ${ent.ordem}`).all(...pai.p) as Linha[]).map((l) => enriquecer(db, nome, l));
}
