import assert from "node:assert/strict";
import { test } from "node:test";
import { novoBanco } from "./apoio.ts";
import { hoje, somarDias, type Linha } from "../servidor/banco.ts";
import { analisar } from "../servidor/compatibilidade.ts";
import { enriquecer, excluir, listar, salvar } from "../servidor/crud.ts";
import { rotinaDevida, rotinas, verificarFonte, verificarPrazos } from "../servidor/monitoramento.ts";
import { validarDestino } from "../servidor/rede.ts";
import { gerarRelatorio, paraExcel, paraPdf, relatorios } from "../servidor/relatorios.ts";
import { situacaoEdital } from "../servidor/situacao.ts";

const d = hoje();
const edital = (x = {}) => ({ nome: "Edital de teste", instituicao: "Instituição de teste", link_oficial: "https://exemplo.org/edital", confianca: "confirmado_oficial", ultima_verificacao: d, data_abertura: somarDias(d, -5), data_encerramento: somarDias(d, 10), areas: ["formacao_musical", "criancas_adolescentes", "educacao"], mecanismos: ["rouanet"], abrangencia: "nacional", ...x });
const projeto = (x = {}) => ({ nome: "Projeto teste", mecanismo: "rouanet", situacao: "em_captacao", areas: ["formacao_musical", "musica_erudita", "criancas_adolescentes", "educacao"], municipio: "Porto Alegre", uf: "RS", valor_aprovado: 100000, valor_captado: 0, ...x });

test("situação do edital depende de datas e de confirmação oficial", () => {
  const b = { confianca: "confirmado_oficial", data_abertura: "2026-01-01", data_encerramento: "2026-01-31" };
  assert.equal(situacaoEdital(b, "2026-01-31"), "aberto");
  assert.equal(situacaoEdital(b, "2026-02-01"), "encerrado");
  assert.equal(situacaoEdital(b, "2025-12-31"), "futuro");
  assert.equal(situacaoEdital({ ...b, confianca: "fonte_secundaria" }, "2026-01-15"), "a_confirmar");
  assert.equal(situacaoEdital({ confianca: "confirmado_oficial", fluxo_continuo: 1 }, "2026-01-15"), "continuo");
  assert.equal(situacaoEdital({ confianca: "confirmado_oficial" }, "2026-01-15"), "sem_data");
});

test("prazo vence no horário de Porto Alegre", () => assert.equal(hoje(new Date("2026-03-01T01:30:00Z")), "2026-02-28"));

test("validações de confiabilidade", () => {
  const db = novoBanco();
  assert.throws(() => salvar(db, "t", "editais", edital({ ultima_verificacao: null })), /data da verificação/);
  assert.throws(() => salvar(db, "t", "editais", edital({ link_oficial: null })), /endereço/);
  assert.throws(() => salvar(db, "t", "editais", edital({ data_encerramento: "2020-01-01" })), /anterior/);
  assert.throws(() => salvar(db, "t", "editais", edital({ data_encerramento: "2026-02-31" })), /data válida/);
  assert.throws(() => salvar(db, "t", "editais", edital({ link_oficial: "javascript:alert(1)" })), /endereço completo/);
  assert.throws(() => salvar(db, "t", "empresas", { nome: "X", canal: "cadastro_continuo", confianca: "nao_confirmado" }), /fonte que comprova/);
});

test("despesa já financiada não pode ser captada por outro projeto", () => {
  const db = novoBanco();
  const a = salvar(db, "t", "projetos", projeto({ nome: "Violinos", situacao: "captacao_concluida" })), b = salvar(db, "t", "projetos", projeto({ nome: "Violoncelos" }));
  salvar(db, "t", "despesas", { projeto_id: a.id, descricao: "Compra de violinos", situacao: "financiada" });
  assert.throws(() => salvar(db, "t", "despesas", { projeto_id: b.id, descricao: "Compra dos violinos", situacao: "a_captar" }), /já foi financiada/);
  assert.ok(salvar(db, "t", "despesas", { projeto_id: b.id, descricao: "Compra de violoncelos", situacao: "a_captar" }).id);
  const e = salvar(db, "t", "empresas", { nome: "Empresa T", canal: "sem_canal", confianca: "nao_confirmado" });
  assert.throws(() => salvar(db, "t", "relacionamentos", { empresa_id: e.id, projeto_id: a.id, status: "identificada" }), /concluiu a captação/);
  const r = salvar(db, "t", "relacionamentos", { empresa_id: e.id, projeto_id: b.id, status: "contatada", email: "pessoa@empresa.com" });
  const prop = { relacionamento_id: r.id, data_envio: d, documento: "Proposta v1", resultado: "enviada", valor_solicitado: 5000 };
  assert.throws(() => salvar(db, "t", "propostas", prop), /SALIC/);
  assert.throws(() => salvar(db, "t", "projetos", { salic_confirmado_em: d }, b.id), /informe também: PRONAC/);
  salvar(db, "t", "projetos", { salic_confirmado_em: d, pronac: "0000000", valor_aprovado: 1000, captacao_fim: "2099-12-31" }, b.id);
  salvar(db, "t", "propostas", prop);
  assert.equal(listar(db, "relacionamentos")[0].status, "proposta_enviada");
  assert.ok(!JSON.stringify(db.prepare("SELECT * FROM historico").all()).includes("pessoa@empresa.com"), "dado pessoal não vai para o histórico");
  excluir(db, "t", "relacionamentos", r.id);
  assert.equal(listar(db, "propostas").length, 0);
});

test("aderência alta exige área, mecanismo, dados e confirmação oficial", () => {
  const db = novoBanco();
  const p = salvar(db, "t", "projetos", projeto());
  const rodar = (x: Linha) => { const e = salvar(db, "t", "editais", edital(x)); return analisar(p, e, "edital"); };
  assert.equal(rodar({ valor_maximo: 200000 }).classificacao, "alta");
  assert.equal(rodar({ valor_maximo: 200000, confianca: "nao_confirmado" }).classificacao, "media");
  assert.equal(rodar({ valor_maximo: 200000, areas: ["cultura_geral"] }).classificacao !== "alta", true);
  assert.equal(rodar({ mecanismos: ["lic_rs"] }).classificacao, "baixa");
  assert.equal(rodar({ ufs: "SP, MG" }).classificacao, "baixa");
  assert.equal(rodar({ data_abertura: "2020-01-01", data_encerramento: "2020-02-01" }).classificacao, "baixa");
  const concluido = enriquecer(db, "projetos", { ...p, situacao: "captacao_concluida", areas: JSON.stringify(p.areas) });
  assert.equal(analisar(concluido, salvar(db, "t", "editais", edital()), "edital").classificacao, "baixa");
  const e = salvar(db, "t", "empresas", { nome: "Só patrocina cultura", canal: "sem_canal", confianca: "nao_confirmado", areas: ["cultura_geral"], mecanismos: ["rouanet"] });
  assert.notEqual(analisar(p, e, "empresa").classificacao, "alta");
});

test("alertas não se repetem e mudança de prazo avisa", () => {
  const db = novoBanco();
  const e = salvar(db, "t", "editais", edital({ data_encerramento: somarDias(d, 5) }));
  assert.match(verificarPrazos(db), /1 alerta/); assert.match(verificarPrazos(db), /0 alerta/);
  salvar(db, "t", "editais", { data_encerramento: somarDias(d, 20) }, e.id);
  assert.equal((db.prepare("SELECT count(*) n FROM alertas WHERE tipo = 'alteracao_prazo'").get() as Linha).n, 1);
});

test("monitoramento detecta mudança de página e links novos", async () => {
  const db = novoBanco();
  const pagina = (t: string) => async (u: string) => ({ corpo: Buffer.from(`<html><body>${t}</body></html>`), mime: "text/html; charset=utf-8", urlFinal: u });
  const longo = "<p>Regulamento da seleção de projetos culturais com texto suficiente para a leitura da página de teste.</p>";
  const f = salvar(db, "t", "fontes", { nome: "P", url: "https://exemplo.org/p", tipo: "pagina", ativa: true });
  await verificarFonte(db, f.id, pagina(longo));
  assert.equal(await verificarFonte(db, f.id, pagina(longo)), "Sem alteração");
  assert.equal(await verificarFonte(db, f.id, pagina(longo + "<p>Prazo prorrogado até o fim do mês.</p>")), "Alteração detectada");
  assert.match((db.prepare("SELECT mensagem FROM alertas").get() as Linha).mensagem, /Prazo prorrogado/);
  const g = salvar(db, "t", "fontes", { nome: "Q", url: "https://exemplo.org/q", tipo: "portal", ativa: true });
  await verificarFonte(db, g.id, pagina('<a href="/edital-1">Edital de música 2027</a><a href="/x">Fale conosco agora</a>'));
  assert.deepEqual((db.prepare("SELECT url FROM achados").all() as Linha[]).map((x) => x.url), ["https://exemplo.org/edital-1"]);
  await assert.rejects(verificarFonte(db, f.id, async () => { throw new Error("fora do ar"); }));
  assert.match((db.prepare("SELECT ultimo_resultado r FROM fontes WHERE id = ?").get(f.id) as Linha).r, /Falha/);
});

test("rotina com falha espera antes de repetir", () => {
  const db = novoBanco();
  assert.ok(rotinaDevida(db, "prazos"));
  db.prepare("INSERT INTO execucoes (rotina, inicio, ok) VALUES ('prazos', ?, 0)").run(new Date().toISOString());
  assert.ok(!rotinaDevida(db, "prazos"));
  assert.ok(rotinaDevida(db, "prazos", new Date(Date.now() + 4 * 3600e3)));
  assert.equal(Object.keys(rotinas).length, 5);
});

test("endereços internos são bloqueados", async () => {
  for (const u of ["http://127.0.0.1/", "http://169.254.169.254/latest", "http://localhost/x", "http://[::1]/", "http://10.0.0.1/", "file:///etc/passwd", "http://[::ffff:127.0.0.1]/"]) await assert.rejects(validarDestino(u), Error, u);
});

test("todos os relatórios saem em PDF e Excel", async () => {
  const db = novoBanco();
  salvar(db, "t", "projetos", projeto()); for (let i = 0; i < 40; i++) salvar(db, "t", "editais", edital({ nome: `Edital ${i} ${"longo ".repeat(i)}`, valor_maximo: 1000 * i }));
  await Promise.all(Object.keys(relatorios).map(async (k) => {
    const r = gerarRelatorio(db, k);
    for (const l of r.linhas) assert.equal(l.length, r.colunas.length, k);
    assert.equal((await paraPdf(r)).subarray(0, 5).toString(), "%PDF-");
    assert.equal((await paraExcel(r)).subarray(0, 2).toString(), "PK");
  }));
});
