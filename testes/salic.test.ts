import assert from "node:assert/strict";
import { test } from "node:test";
import { buf, novoBanco } from "./apoio.ts";
const { aplicarSalic, conferirProjeto, consultarProjeto, pesquisarPatrocinadores } = await import("../servidor/salic.ts");
const { listar, salvar } = await import("../servidor/crud.ts");
const { registrarVersao } = await import("../servidor/norma/biblioteca.ts");
const { htmlParaTexto } = await import("../servidor/norma/interpretar.ts");

// Respostas fictícias, no formato da API pública.
const resposta = (extra = {}) => ({
  PRONAC: "9900001", nome: "Projeto de teste", proponente: "Instituto Fictício", municipio: "Porto Alegre", UF: "RS", situacao: "Autorizada a captação", valor_aprovado: 1000.1249, valor_captado: 0, data_inicio: "2027-03-01", data_termino: "2027-12-31", ano_projeto: "26",
  _embedded: { captacoes: [{ nome_doador: "EMPRESA FICTÍCIA SA", cgccpf: "00000000000000", valor: 300, data_recibo: "2026-05-06 00:00:00" }, { nome_doador: "Pessoa Fictícia", cgccpf: "00000000000", valor: 50, data_recibo: "2026-05-07 00:00:00" }] }, ...extra,
});
const base = { nome: "P", mecanismo: "rouanet", situacao: "em_captacao", pronac: "9900001" };

test("SALIC: lê o projeto e não guarda incentivador pessoa física", async () => {
  const p = await consultarProjeto("9900001", async () => resposta());
  assert.equal(p.valor_aprovado, 1000.12);
  assert.deepEqual(p.captacoes.map((c) => c.patrocinador), ["EMPRESA FICTÍCIA SA"]);
  await assert.rejects(consultarProjeto("../x", async () => resposta()), /só números/);
  await assert.rejects(consultarProjeto("9900002", async () => resposta()), /não devolveu/);
});

test("SALIC: consultar não altera o cadastro; aplicar é decisão da pessoa e prazo ausente mantém a pendência", async () => {
  const db = novoBanco(), { id } = salvar(db, "t", "projetos", { ...base, valor_aprovado: 5 });
  assert.throws(() => aplicarSalic(db, id, "t"), /Consulte o SALIC antes/);
  const r = await conferirProjeto(db, id, async () => resposta());
  assert.equal(r.comparacao.find((c) => c.campo === "valor_aprovado")!.igual, false);
  assert.equal(listar(db, "projetos")[0].valor_aprovado, 5);
  aplicarSalic(db, id, "t");
  let p = listar(db, "projetos")[0];
  assert.equal(p.valor_aprovado, 1000.12); assert.ok(p.salic_pendente);
  salvar(db, "t", "projetos", { captacao_fim: "2099-12-31" }, id); aplicarSalic(db, id, "t");
  p = listar(db, "projetos")[0]; assert.ok(!p.salic_pendente);
  // Mudança posterior gera alerta; falha de acesso fica registrada.
  await conferirProjeto(db, id, async () => resposta({ valor_captado: 300 }));
  assert.match((db.prepare("SELECT mensagem FROM alertas WHERE titulo LIKE 'Mudança no SALIC%'").get() as any).mensagem, /Valor captado: 0 → 300/);
  await assert.rejects(conferirProjeto(db, id, async () => { throw new Error("fora do ar"); }));
  assert.equal((db.prepare("SELECT ok FROM consultas WHERE alvo = 'salic' ORDER BY id DESC").get() as any).ok, 0);
  salvar(db, "t", "projetos", { pronac: "9900002" }, id);
  assert.throws(() => aplicarSalic(db, id, "t"), /PRONAC mudou/);
});

test("SALIC: patrocinadores vêm só de captações registradas", async () => {
  const obter = async (u: string) => (u.includes("projetos?") ? { _embedded: { projetos: [{ ...resposta(), valor_captado: 350 }, { ...resposta(), PRONAC: "9900003", valor_captado: 0 }] } } : resposta());
  const r = await pesquisarPatrocinadores("orquestra", "RS", obter);
  assert.equal(r.encontrados, 1); assert.equal(r.patrocinadores.length, 1); assert.equal(r.patrocinadores[0].total, 300);
  assert.match(r.patrocinadores[0].projetos[0].fonte, /projetos\/9900001/);
});

test("biblioteca: manual que transcreve lei não vira artigo do manual; página restrita é recusada", async () => {
  const db = novoBanco();
  const m = salvar(db, "t", "normas", { nome: "Manual fictício", tipo: "manual", mecanismo: "rouanet", link_oficial: "https://exemplo.gov.br/m", vigencia: "nao_verificada" });
  await registrarVersao(db, m.id, buf("Orientações fictícias ao proponente.\nArt. 1º Texto transcrito de uma lei fictícia sobre cultura.\nArt. 2º Outro texto transcrito da mesma lei fictícia.\n" + "Explicação do manual sobre o cadastro da proposta. ".repeat(12)));
  assert.equal((db.prepare("SELECT count(*) n FROM dispositivos").get() as any).n, 0);
  assert.ok((db.prepare("SELECT count(*) n FROM trechos").get() as any).n > 0);
  await assert.rejects(registrarVersao(db, m.id, buf("Info\nConteúdo Restrito\nÉ necessário autenticar para visualizar essa página. " + "menu do portal ".repeat(60))), /exige acesso/);
  assert.ok(!/Serviços/.test(htmlParaTexto("<main>" + "<p>linha</p>".repeat(8) + "<p>Serviços recomendados para você</p><p>x</p></main>").texto));
});

test("busca: norma vigente vem antes da revogada de mesmo teor", async () => {
  const db = novoBanco(), { leiFicticia, norma } = await import("./apoio.ts"), { buscarTrechos } = await import("../servidor/norma/busca.ts");
  const velha = salvar(db, "t", "normas", norma({ nome: "Velha", numero: "1", vigencia: "revogada", vigencia_verificada_em: "2026-01-02" })), nova = salvar(db, "t", "normas", norma({ nome: "Nova", numero: "2", vigencia: "vigente", vigencia_verificada_em: "2026-01-02" }));
  await registrarVersao(db, velha.id, buf(leiFicticia)); await registrarVersao(db, nova.id, buf(`${leiFicticia}\nArt. 8º Dispositivo fictício a mais.`));
  assert.equal(buscarTrechos(db, "prazo de captação")[0].norma, "Nova");
});
