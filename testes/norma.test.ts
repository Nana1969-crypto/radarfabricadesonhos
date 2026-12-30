import assert from "node:assert/strict";
import { test } from "node:test";
import { buf, leiFicticia, norma, novoBanco } from "./apoio.ts";
import { conferirCitacoes, responderNorma } from "../servidor/assistentes.ts";
import type { Linha } from "../servidor/banco.ts";
import { salvar } from "../servidor/crud.ts";
import { decidirVersao, registrarVersao } from "../servidor/norma/biblioteca.ts";
import { buscarDispositivos, buscarTrechos, detectarMecanismo, lerReferencia } from "../servidor/norma/busca.ts";
import { compararVersoes } from "../servidor/norma/comparar.ts";
import { decodificarHtml, htmlParaTexto, interpretarArticulado } from "../servidor/norma/interpretar.ts";

const comLei = async (texto = leiFicticia, extra = {}) => { const db = novoBanco(); const n = salvar(db, "t", "normas", norma(extra)); const r = await registrarVersao(db, n.id, buf(texto)); return { db, n, r }; };

test("separa artigos, parágrafos, incisos e alíneas com a estrutura", () => {
  const d = interpretarArticulado(leiFicticia);
  const r = d.map((x) => x.rotulo);
  assert.equal(d.filter((x) => x.tipo === "artigo").length, 7);
  for (const x of ["art. 1º, parágrafo único", "art. 2º, inciso III", "art. 3º, § 2º, inciso II, alínea b"]) assert.ok(r.includes(x), x);
  assert.match(d.find((x) => x.rotulo === "art. 3º")!.estrutura, /CAPÍTULO II — DA CAPTAÇÃO/);
});

test("artigo de outra lei citado no texto não quebra a sequência", () => {
  const d = interpretarArticulado("Art. 1º A Lei X passa a vigorar com a seguinte redação:\nArt. 45. Texto alterado da outra lei.\nArt. 2º Vigência imediata.\nArt. 3º Fim.");
  assert.deepEqual(d.filter((x) => x.tipo === "artigo").map((x) => x.artigo), ["1º", "2º", "3º"]);
  assert.match(d[0].texto, /Art\. 45/);
});

test("artigos com letra e numeração acima de nove", () => {
  const d = interpretarArticulado(Array.from({ length: 11 }, (_, i) => `Art. ${i + 1}${i < 9 ? "º" : "."} Texto ${i}.`).join("\n") + "\nArt. 11-A. Incluído.\n§ 10. Dez.\n§ 1º-A Um A.");
  assert.deepEqual(d.slice(-3).map((x) => x.rotulo), ["art. 11-A", "art. 11-A, § 10", "art. 11-A, § 1º-A"]);
});

test("texto tachado não entra na versão pesquisável e o charset é respeitado", () => {
  const html = Buffer.from('<html><head><meta charset="windows-1252"></head><body><p><strike>Art. 1º Redação antiga</strike></p><p>Art. 1º Redação <s>velha</s> nova de execução</p></body></html>', "latin1");
  const r = htmlParaTexto(decodificarHtml(html));
  assert.equal(r.texto, "Art. 1º Redação nova de execução");
  assert.equal(r.tachados, 2);
});

test("lê referências e mecanismos", () => {
  assert.deepEqual(lerReferencia("o que diz o art. 3º, § 2º, inciso II"), { artigo: "3º", paragrafo: "2º", inciso: "II" });
  assert.equal(lerReferencia("artigo 18 da Lei nº 8.313").numeroNorma, "8313");
  assert.equal(lerReferencia("IN 29/2026").numeroNorma, "29");
  assert.deepEqual(detectarMecanismo("prazo na LIC/RS"), ["lic_rs"]);
  assert.deepEqual(detectarMecanismo("captação pela Rouanet"), ["rouanet"]);
});

test("recupera o artigo certo por assunto, inclusive com outras palavras", async () => {
  const { db } = await comLei();
  assert.equal(buscarTrechos(db, "qual o limite de remuneração do captador")[0].artigo, "4º");
  assert.equal(buscarTrechos(db, "dilação do período de captação")[0].artigo, "3º");
  assert.equal(buscarDispositivos(db, { artigo: "3", paragrafo: "1" })[0].rotulo, "art. 3º, § 1º");
});

test("resposta traz norma, dispositivo, trecho literal, versão e aviso de vigência", async () => {
  const { db } = await comLei();
  const r = await responderNorma(db, "O prazo de captação pode ser prorrogado?");
  assert.equal(r.suficiente, true);
  assert.match(r.fundamentos[0].dispositivo, /art\. 3º, § [12]º/);
  assert.ok(leiFicticia.includes(r.fundamentos[0].trecho));
  assert.equal(r.fundamentos[0].versao, 1);
  assert.match(r.avisos.join(), /vigência/);
});

test("declara insuficiência quando não há fundamento", async () => {
  const { db } = await comLei();
  for (const q of ["Qual a alíquota de exportação de soja?", "Quanto custa registrar marca no INPI?", "O que diz o art. 90 da Lei 9.999?", "O que diz a Lei 1.234?"]) {
    const r = await responderNorma(db, q);
    assert.equal(r.suficiente, false, q); assert.equal(r.fundamentos.length, 0);
  }
});

test("não mistura mecanismos", async () => {
  const { db } = await comLei();
  assert.equal((await responderNorma(db, "Qual a remuneração do captador na LIC/RS?")).suficiente, false);
});

test("versão nova fica pendente, é comparada e só substitui após validação", async () => {
  const { db, n } = await comLei();
  assert.equal((await registrarVersao(db, n.id, buf(leiFicticia.replace(/\n/g, "\n  ")))).situacao, "inalterada");
  const nova = leiFicticia.replace("sete por cento", "dez por cento").replace("Art. 6º Os ingressos serão gratuitos para estudantes da rede pública.\n", "");
  const r = await registrarVersao(db, n.id, buf(nova));
  assert.equal(r.situacao, "pendente");
  assert.deepEqual(compararVersoes(leiFicticia, nova).map((m) => [m.tipo, m.rotulo]), [["alterado", "art. 4º"], ["excluido", "art. 6º"]]);
  assert.match(buscarTrechos(db, "remuneração do captador")[0].texto, /sete por cento/);
  assert.equal((db.prepare("SELECT count(*) n FROM alertas WHERE tipo = 'norma'").get() as Linha).n, 1);
  const uid = Number(db.prepare("INSERT INTO usuarios (nome,email,senha_hash,papel,criado_em) VALUES ('a','a@a.a','x','admin','x')").run().lastInsertRowid);
  decidirVersao(db, r.versaoId, true, { id: uid, nome: "a" });
  assert.match(buscarTrechos(db, "remuneração do captador")[0].texto, /dez por cento/);
  assert.deepEqual((db.prepare("SELECT estado FROM norma_versoes ORDER BY numero").all() as Linha[]).map((x) => x.estado), ["substituida", "atual"]);
  assert.throws(() => decidirVersao(db, r.versaoId, true, { id: uid, nome: "a" }));
});

test("citação da IA que não existe no documento é descartada", async () => {
  const { db } = await comLei();
  const ts = buscarTrechos(db, "remuneração do captador");
  const c = conferirCitacoes({ resposta_objetiva: "Conforme o art. 4º e o art. 77.", interpretacao: "", fundamentos: [
    { trecho: "T1", dispositivo: "art. 4º", citacao_literal: "limitada a sete por cento do valor captado" },
    { trecho: "T1", dispositivo: "art. 4º", citacao_literal: "limitada a vinte por cento do valor captado" }, { trecho: "T99", dispositivo: "art. 1º", citacao_literal: "qualquer coisa inventada aqui" }] }, ts);
  assert.equal(c.validos.length, 1); assert.equal(c.descartados, 2); assert.deepEqual(c.artigosSemRespaldo, ["77"]);
});
