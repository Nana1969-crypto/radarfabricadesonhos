import assert from "node:assert/strict";
import { test } from "node:test";
import { buf, novoBanco } from "./apoio.ts";
const { bancoVazio, semear } = await import("../servidor/semear.ts");
const { listar, salvar } = await import("../servidor/crud.ts");
const { registrarVersao } = await import("../servidor/norma/biblioteca.ts");

test("carga inicial: idempotente, sem confirmação indevida e com projetos separados", () => {
  const db = novoBanco();
  assert.ok(bancoVazio(db));
  semear(db);
  assert.ok(!bancoVazio(db));
  assert.equal(semear(db), "0 registro(s) incluído(s).");
  const editais = listar(db, "editais"), empresas = listar(db, "empresas"), [a, b] = listar(db, "projetos");
  // Enquanto uma pessoa não abrir a fonte oficial, nada pode aparecer como aberto ou verificado.
  for (const x of [...editais, ...empresas]) if (x.confianca !== "confirmado_oficial") assert.equal(x.ultima_verificacao, null, x.nome);
  for (const e of editais) if (e.situacao === "aberto") assert.equal(e.confianca, "confirmado_oficial");
  for (const e of empresas) assert.ok(e.fonte_url || e.canal === "sem_canal", e.nome);
  assert.equal(a.pronac, "2515700"); assert.ok(a.captacao_encerrada);
  assert.equal(b.pronac, "2617715"); assert.equal(b.saldo_captacao, 73991.2); assert.ok(!a.salic_pendente);
  // O SALIC não informa o prazo de captação: propostas seguem bloqueadas até uma pessoa conferir.
  assert.equal(b.captacao_fim, null); assert.ok(b.salic_pendente); assert.equal(b.valor_captado, 0);
  assert.throws(() => salvar(db, "t", "despesas", { projeto_id: b.id, descricao: "Violinos e atividades do projeto Violinos", situacao: "a_captar" }), /já foi financiada/);
});

test("biblioteca recusa página de índice no lugar do texto da norma", async () => {
  const db = novoBanco();
  semear(db);
  const n = listar(db, "normas").find((x) => x.apelido === "IN 34/2026")!;
  await assert.rejects(registrarVersao(db, n.id, buf("Instruções normativas do Ministério. Lista de atos publicados com as respectivas datas. ".repeat(10))), /nenhum artigo/);
});
