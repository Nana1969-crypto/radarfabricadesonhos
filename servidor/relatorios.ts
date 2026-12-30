import PDFDocument from "pdfkit";
import writeXlsx from "write-excel-file/node";
import { diasEntre, hoje, type Banco, type Linha } from "./banco.ts";
import { listarAtualizacoes, listarNovidades } from "./atualizacao.ts";
import { analisarProjeto } from "./compatibilidade.ts";
import { br, ErroRegra, listar } from "./crud.ts";
import { rotulo, vocabulario as v } from "./vocabulario.ts";

type Coluna = { titulo: string; largura: number; tipo?: "dinheiro" };
export type Relatorio = { titulo: string; nota?: string; colunas: Coluna[]; linhas: (string | number | null)[][] };
const c = (titulo: string, largura: number, tipo?: "dinheiro"): Coluna => ({ titulo, largura, tipo });
const varios = (l: readonly { valor: string; rotulo: string }[], xs: string[]) => xs.map((x) => rotulo(l, x)).join(", ");
const dataHora = (d: string) => new Date(d).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
const conf = (l: Linha) => `${rotulo(v.confiancas, l.confianca)}, ${l.ultima_verificacao ? `em ${br(l.ultima_verificacao)}` : "nunca verificado"}`;

const colEdital = [c("Edital", 34), c("Instituição", 20), c("Mecanismo", 18), c("Abertura", 11), c("Encerramento", 12), c("Máximo por projeto", 15, "dinheiro"), c("Situação", 14), c("Verificação", 20), c("Fonte", 30)];
const linEdital = (e: Linha) => [e.nome, e.instituicao, varios(v.mecanismos, e.mecanismos), e.data_abertura ? br(e.data_abertura) : "", e.data_encerramento ? br(e.data_encerramento) : "", e.valor_maximo, rotulo(v.situacoesEdital, e.situacao), conf(e), e.link_oficial ?? e.fonte_url];
const colEmpresa = [c("Empresa", 24), c("Setor", 16), c("Localização", 16), c("Mecanismos", 20), c("Forma de recebimento", 22), c("Apoios com fonte", 12), c("Canal de inscrição", 28), c("Verificação", 20)];
const linEmpresa = (e: Linha) => [e.nome, e.setor, e.localizacao, varios(v.mecanismos, e.mecanismos), rotulo(v.canais, e.canal), e.apoios_comprovados, e.canal_inscricao, conf(e)];

function agrupar(es: Linha[], chaves: (e: Linha) => string[], titulo: string, primeira: string): Relatorio {
  const g = new Map<string, Linha[]>();
  for (const e of es) for (const k of chaves(e)) g.set(k, [...(g.get(k) ?? []), e]);
  return { titulo, nota: "Um edital pode aparecer em mais de um grupo.", colunas: [c(primeira, 26), ...colEdital.slice(0, 2), ...colEdital.slice(4, 8)], linhas: [...g].sort((a, b) => a[0].localeCompare(b[0], "pt")).flatMap(([k, l]) => l.map((e) => { const x = linEdital(e); return [k, x[0], x[1], x[4], x[5], x[6], x[7]]; })) };
}

export const relatorios: Record<string, { titulo: string; gerar: (db: Banco) => Relatorio }> = {
  "editais-abertos": { titulo: "Editais abertos", gerar: (db) => ({ titulo: "Editais abertos", nota: "Inclui os que ainda precisam de confirmação na fonte oficial, indicados na coluna Situação.", colunas: colEdital, linhas: listar(db, "editais").filter((e) => ["aberto", "continuo", "a_confirmar"].includes(e.situacao)).map(linEdital) }) },
  "editais-futuros": { titulo: "Editais futuros", gerar: (db) => ({ titulo: "Editais futuros", colunas: colEdital, linhas: listar(db, "editais").filter((e) => e.situacao === "futuro").map(linEdital) }) },
  "empresas": { titulo: "Empresas patrocinadoras", gerar: (db) => ({ titulo: "Empresas patrocinadoras", nota: "Constar da lista não significa que a empresa esteja recebendo propostas.", colunas: colEmpresa, linhas: listar(db, "empresas").map(linEmpresa) }) },
  "cadastro-continuo": { titulo: "Empresas com cadastro contínuo", gerar: (db) => ({ titulo: "Empresas com cadastro contínuo", colunas: colEmpresa, linhas: listar(db, "empresas").filter((e) => e.canal === "cadastro_continuo").map(linEmpresa) }) },
  "por-mecanismo": { titulo: "Oportunidades por mecanismo de incentivo", gerar: (db) => agrupar(listar(db, "editais"), (e) => (e.mecanismos.length ? e.mecanismos.map((x: string) => rotulo(v.mecanismos, x)) : ["Não informado"]), "Oportunidades por mecanismo de incentivo", "Mecanismo") },
  "por-regiao": { titulo: "Oportunidades por região", gerar: (db) => agrupar(listar(db, "editais"), (e) => (e.ufs ? e.ufs.split(/[^A-Z]+/).filter(Boolean) : [e.abrangencia ? rotulo(v.abrangencias, e.abrangencia) : "Não informada"]), "Oportunidades por região", "Região") },
  "compatibilidade": { titulo: "Compatibilidade por projeto", gerar: (db) => ({ titulo: "Compatibilidade por projeto", nota: "Só projetos em captação.", colunas: [c("Projeto", 26), c("Oportunidade", 28), c("Tipo", 9), c("Aderência", 10), c("Pontos", 8), c("Dados disponíveis (%)", 11), c("Justificativa", 60)],
    linhas: listar(db, "projetos").filter((p) => !p.captacao_encerrada).flatMap((p) => analisarProjeto(db, p.id).map((a) => [p.nome, a.nome, a.alvo === "edital" ? "Edital" : "Empresa", { alta: "Alta", media: "Média", baixa: "Baixa" }[a.classificacao], a.pontuacao, a.completude, a.justificativa])) }) },
  "contatos": { titulo: "Contatos realizados", gerar: (db) => ({ titulo: "Contatos realizados", nota: "Dados pessoais dos contatos não são exportados.", colunas: [c("Empresa", 24), c("Projeto", 28), c("Status", 16), c("Abordagem", 11), c("Última comunicação", 13), c("Próxima ação", 30), c("Acompanhar em", 12)], linhas: listar(db, "relacionamentos").map((r) => [r.empresa, r.projeto, rotulo(v.statusCrm, r.status), r.data_abordagem ? br(r.data_abordagem) : "", r.ultima_interacao ? br(r.ultima_interacao) : "", r.proxima_acao, r.data_acompanhamento ? br(r.data_acompanhamento) : ""]) }) },
  "propostas": { titulo: "Propostas enviadas", gerar: (db) => ({ titulo: "Propostas enviadas", colunas: [c("Empresa", 24), c("Projeto", 28), c("Documento", 26), c("Enviada em", 11), c("Valor solicitado", 14, "dinheiro"), c("Resultado", 13), c("Resposta", 34)],
    linhas: (db.prepare("SELECT pr.*, e.nome empresa, p.nome projeto FROM propostas pr JOIN relacionamentos r ON r.id = pr.relacionamento_id JOIN empresas e ON e.id = r.empresa_id LEFT JOIN projetos p ON p.id = r.projeto_id ORDER BY pr.data_envio DESC").all() as Linha[]).map((x) => [x.empresa, x.projeto, x.documento, br(x.data_envio), x.valor_solicitado, rotulo(v.resultadosProposta, x.resultado), x.resposta]) }) },
  "resultados": { titulo: "Resultados da captação", gerar: (db) => ({ titulo: "Resultados da captação", colunas: [c("Projeto", 34), c("PRONAC", 11), c("Situação", 20), c("Aprovado", 14, "dinheiro"), c("Captado", 14, "dinheiro"), c("Saldo", 14, "dinheiro"), c("Formalizado pelo Radar", 15, "dinheiro"), c("Conferido no SALIC", 14)],
    linhas: listar(db, "projetos").map((p) => [p.nome, p.pronac, rotulo(v.situacoesProjeto, p.situacao), p.valor_aprovado, p.valor_captado, p.saldo_captacao, (db.prepare("SELECT sum(valor_formalizado) s FROM relacionamentos WHERE projeto_id = ? AND status = 'patrocinio_formalizado'").get(p.id) as Linha).s ?? 0, p.salic_confirmado_em ? br(p.salic_confirmado_em) : "Pendente"]) }) },
  "prazos": { titulo: "Prazos próximos", gerar: (db) => { const d = hoje(); return { titulo: "Prazos próximos (60 dias)", colunas: [c("Data", 11), c("Faltam (dias)", 9), c("Tipo", 24), c("Assunto", 56), c("Confirmação", 22)], linhas: calendario(db, d, undefined).filter((x) => diasEntre(d, x.data) <= 60).map((x) => [br(x.data), diasEntre(d, x.data), x.tipo, x.titulo, x.confirmado ? "Confirmado" : "A confirmar"]) }; } },
  "novidades": { titulo: "O que mudou no Radar", gerar: (db) => ({ titulo: "O que mudou no Radar (30 dias)", colunas: [c("Identificada em", 15), c("Tipo", 18), c("Novidade", 36), c("Detalhe", 50), c("Conferência", 14), c("Fonte", 34)], linhas: listarNovidades(db, { dias: 30 }).map((n) => [dataHora(n.em), rotulo(v.categoriasNovidade, n.categoria), n.titulo, n.detalhe, n.conferida_em ? "Conferida" : n.conferir ? "Pendente" : "", n.fonte_url]) }) },
  "atualizacoes": { titulo: "Histórico de atualizações", gerar: (db) => ({ titulo: "Histórico de atualizações", nota: "Últimas 300 execuções.", colunas: [c("Início", 15), c("Fim", 15), c("Pesquisa", 28), c("Origem", 20), c("Situação", 18), c("Consultas", 10), c("Falhas", 9), c("Novidades", 10), c("Erro", 30)], linhas: listarAtualizacoes(db, 300).map((a) => [dataHora(a.inicio), a.fim ? dataHora(a.fim) : "", rotulo(v.tiposAtualizacao, a.tipo), `${a.gatilho === "manual" ? "Manual" : "Automática"}, ${a.usuario}`, rotulo(v.estadosAtualizacao, a.estado), a.consultadas, a.falhas, a.novidades, a.erro]) }) },
  "historico": { titulo: "Histórico de alterações nos cadastros", gerar: (db) => ({ titulo: "Histórico de alterações nos cadastros", nota: "Últimos 1.000 registros.", colunas: [c("Data", 16), c("Usuário", 18), c("Ação", 20), c("Tipo", 14), c("Registro", 40), c("Campos alterados", 44)], linhas: (db.prepare("SELECT * FROM historico ORDER BY id DESC LIMIT 1000").all() as Linha[]).map((h) => [new Date(h.em).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }), h.usuario, h.acao, h.entidade, h.titulo, Object.keys(JSON.parse(h.mudancas || "{}")).join(", ")]) }) },
};

export type ItemCalendario = { data: string; data_fim?: string | null; tipo: string; grupo: string; titulo: string; link: string; confirmado: boolean };
export function calendario(db: Banco, de: string, ate?: string): ItemCalendario[] {
  const s: ItemCalendario[] = [];
  const p = (x: Omit<ItemCalendario, "data"> & { data: string | null }) => { if (x.data && x.data >= de && (!ate || x.data <= ate)) s.push(x as ItemCalendario); };
  for (const e of listar(db, "editais")) {
    if (e.situacao === "suspenso") continue;
    const b = { link: `/editais/${e.id}`, titulo: e.nome, confirmado: e.confianca === "confirmado_oficial" };
    p({ ...b, data: e.data_abertura, tipo: "Abertura de inscrições", grupo: "abertura" });
    p({ ...b, data: e.data_encerramento, tipo: "Encerramento de inscrições", grupo: "encerramento" });
    p({ ...b, data: e.data_resultado, tipo: "Resultado", grupo: "resultado" });
  }
  for (const r of listar(db, "relacionamentos")) if (!["recusada", "patrocinio_formalizado"].includes(r.status)) p({ data: r.data_acompanhamento, tipo: "Acompanhar contato", grupo: "contato", titulo: `${r.empresa}${r.proxima_acao ? `: ${r.proxima_acao}` : ""}`, link: `/contatos/${r.id}`, confirmado: true });
  for (const x of listar(db, "projetos")) {
    if (!x.captacao_encerrada) p({ data: x.captacao_fim, tipo: "Fim do prazo de captação", grupo: "projeto", titulo: x.nome, link: `/projetos/${x.id}`, confirmado: !x.salic_pendente });
    p({ data: x.execucao_fim, tipo: "Fim da execução", grupo: "projeto", titulo: x.nome, link: `/projetos/${x.id}`, confirmado: !x.salic_pendente });
  }
  for (const e of listar(db, "eventos")) p({ data: e.data, data_fim: e.data_fim, tipo: rotulo(v.tiposEvento, e.tipo), grupo: e.tipo === "resultado" ? "resultado" : e.tipo === "prazo_envio" ? "encerramento" : e.tipo === "outro" ? "projeto" : "abertura", titulo: e.titulo, link: `/calendario?evento=${e.id}`, confirmado: !e.estimativa });
  return s.sort((a, b) => a.data.localeCompare(b.data));
}

export function gerarRelatorio(db: Banco, chave: string): Relatorio {
  if (!Object.hasOwn(relatorios, chave)) throw new ErroRegra("Relatório não encontrado.", 404);
  return relatorios[chave].gerar(db);
}

const quando = () => new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

export async function paraExcel(r: Relatorio): Promise<Buffer> {
  const dados = [
    [{ value: r.titulo, fontWeight: "bold" as const, fontSize: 14 }],
    [{ value: `Radar Fábrica de Sonhos. Gerado em ${quando()}.${r.nota ? ` ${r.nota}` : ""}`, color: "#5A6478" }],
    r.colunas.map((x) => ({ value: x.titulo, fontWeight: "bold" as const, backgroundColor: "#12284C", color: "#FFFFFF", wrap: true })),
    ...r.linhas.map((l) => l.map((x, i) => (x == null || x === "" ? null : typeof x === "number" ? { value: x, type: Number, ...(r.colunas[i].tipo === "dinheiro" ? { format: '"R$" #,##0.00' } : {}) } : { value: String(x), type: String, wrap: true, alignVertical: "top" as const }))),
  ];
  return (await writeXlsx(dados as any, { sheet: "Relatório", columns: r.colunas.map((x) => ({ width: Math.max(10, x.largura) })), stickyRowsCount: 3 } as any).toBuffer()) as Buffer;
}

export function paraPdf(r: Relatorio): Promise<Buffer> {
  return new Promise((ok, falha) => {
    const d = new PDFDocument({ size: "A4", layout: "landscape", margin: 36, bufferPages: true, info: { Title: r.titulo, Author: "Radar Fábrica de Sonhos" } });
    const partes: Buffer[] = [];
    d.on("data", (x: Buffer) => partes.push(x)); d.on("end", () => ok(Buffer.concat(partes))); d.on("error", falha);
    const L = d.page.width - 72, base = d.page.height - 54;
    const total = r.colunas.reduce((s, x) => s + x.largura, 0), larg = r.colunas.map((x) => (L * x.largura) / total);
    // As fontes padrão do PDF cobrem o português, mas não setas nem travessões especiais.
    const t = (x: string | number | null, i: number) => (x == null || x === "" ? "–" : typeof x === "number" ? (r.colunas[i].tipo === "dinheiro" ? x.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : String(x)) : x).replace(/→/g, "para").replace(/\u00a0/g, " ").slice(0, 600);
    d.fillColor("#12284C").font("Helvetica-Bold").fontSize(16).text(r.titulo, 36, 36);
    d.fillColor("#5A6478").font("Helvetica").fontSize(8.5).text(`Radar Fábrica de Sonhos. Gerado em ${quando()}. ${r.linhas.length} registro(s).${r.nota ? ` ${r.nota}` : ""}`, { width: L });
    let y = d.y + 10;
    const cabecalho = () => {
      d.font("Helvetica-Bold").fontSize(8);
      const h = Math.max(...r.colunas.map((x, i) => d.heightOfString(x.titulo, { width: larg[i] - 8 }))) + 8;
      d.rect(36, y, L, h).fill("#12284C"); d.fillColor("#fff");
      let x = 36; r.colunas.forEach((k, i) => { d.text(k.titulo, x + 4, y + 4, { width: larg[i] - 8 }); x += larg[i]; });
      y += h; d.font("Helvetica").fontSize(8);
    };
    cabecalho();
    if (!r.linhas.length) d.fillColor("#26314A").text("Nenhum registro.", 40, y + 8);
    for (const l of r.linhas) {
      const h = Math.min(base - 80, Math.max(...l.map((x, i) => d.heightOfString(t(x, i), { width: larg[i] - 8 }))) + 8);
      if (y + h > base) { d.addPage(); y = 36; cabecalho(); }
      let x = 36; d.fillColor("#1B2438");
      l.forEach((k, i) => { d.text(t(k, i), x + 4, y + 4, { width: larg[i] - 8, height: h - 6, ellipsis: true }); x += larg[i]; });
      y += h; d.moveTo(36, y).lineTo(36 + L, y).lineWidth(0.5).strokeColor("#D5DBE6").stroke();
    }
    const n = d.bufferedPageRange().count;
    for (let i = 0; i < n; i++) { d.switchToPage(i); d.page.margins.bottom = 0; d.fillColor("#5A6478").fontSize(8).text(`Página ${i + 1} de ${n}`, 36, d.page.height - 30, { width: L, align: "right", lineBreak: false }); }
    d.end();
  });
}
