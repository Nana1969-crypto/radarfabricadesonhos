import assert from "node:assert/strict";
import { after, test } from "node:test";
import { leiFicticia, norma, novoBanco } from "./apoio.ts";
import { criarApp } from "../servidor/app.ts";
import { criarUsuario } from "../servidor/autenticacao.ts";

const db = novoBanco();
await criarUsuario(db, { nome: "Admin", email: "admin@teste.org", senha: "senha-bem-longa-1", papel: "admin" });
await criarUsuario(db, { nome: "Leitor", email: "leitor@teste.org", senha: "senha-bem-longa-2", papel: "leitor" });
const app = await criarApp(db);
after(() => app.close());
const h = { "x-radar": "1" };
const entrar = async (email: string, senha: string) => app.inject({ method: "POST", url: "/api/entrar", headers: h, payload: { email, senha } });
const sessao = async (email: string, senha: string) => { const c = (await entrar(email, senha)).cookies[0]; return { ...h, cookie: `${c.name}=${c.value}` }; };
const adm = await sessao("admin@teste.org", "senha-bem-longa-1"), lei = await sessao("leitor@teste.org", "senha-bem-longa-2");

test("senha nunca fica em texto aberto e o cookie é protegido", async () => {
  assert.ok(!JSON.stringify(db.prepare("SELECT * FROM usuarios").all()).includes("senha-bem-longa"));
  const c = (await entrar("admin@teste.org", "senha-bem-longa-1")).cookies[0];
  assert.equal(c.httpOnly, true); assert.equal(c.sameSite, "Strict");
  assert.ok(!db.prepare("SELECT 1 FROM sessoes WHERE token_hash = ?").get(c.value));
});

test("sem sessão nada é exposto; senha errada recebe 401", async () => {
  for (const u of ["/api/editais", "/api/painel", "/api/meta", "/api/usuarios", "/api/relatorios/historico", "/api/versoes/1/arquivo"]) assert.equal((await app.inject(u)).statusCode, 401, u);
  assert.equal((await entrar("admin@teste.org", "errada")).statusCode, 401);
});

test("pedido sem o cabeçalho do aplicativo é recusado", async () => {
  assert.equal((await app.inject({ method: "POST", url: "/api/editais", headers: { cookie: adm.cookie }, payload: {} })).statusCode, 403);
});

test("perfil de consulta lê, mas não altera nem administra", async () => {
  assert.equal((await app.inject({ url: "/api/editais", headers: lei })).statusCode, 200);
  for (const [method, url] of [["POST", "/api/editais"], ["DELETE", "/api/projetos/1"], ["POST", "/api/monitoramento/rotinas/backup"], ["GET", "/api/usuarios"], ["GET", "/api/historico"], ["POST", "/api/versoes/1/decidir"]] as const)
    assert.equal((await app.inject({ method, url, headers: lei, ...(method === "POST" ? { payload: {} } : {}) })).statusCode, 403, url);
});

test("cadastro, edição, histórico e exclusão pela API", async () => {
  const c = await app.inject({ method: "POST", url: "/api/projetos", headers: adm, payload: { nome: "P1", mecanismo: "rouanet", situacao: "em_captacao", areas: ["musica"] } });
  assert.equal(c.statusCode, 200);
  const id = c.json().id;
  assert.equal((await app.inject({ method: "PUT", url: `/api/projetos/${id}`, headers: adm, payload: { valor_aprovado: 50000, valor_captado: 20000 } })).json().saldo_captacao, 30000);
  assert.equal((await app.inject({ url: `/api/projetos/${id}`, headers: adm })).json().auditoria.length, 2);
  const e = await app.inject({ method: "POST", url: "/api/projetos", headers: adm, payload: { mecanismo: "rouanet" } });
  assert.equal(e.statusCode, 422); assert.equal(e.json().campo, "nome");
  assert.equal((await app.inject({ method: "DELETE", url: `/api/projetos/${id}`, headers: adm })).statusCode, 200);
  assert.equal((await app.inject({ url: `/api/projetos/${id}`, headers: adm })).statusCode, 404);
});

test("envio de arquivo, busca por artigo e assistente", async () => {
  const id = (await app.inject({ method: "POST", url: "/api/normas", headers: adm, payload: norma() })).json().id;
  const b = "xx", corpo = `--${b}\r\nContent-Disposition: form-data; name="arquivo"; filename="lei.txt"\r\nContent-Type: text/plain\r\n\r\n${leiFicticia}\r\n--${b}--\r\n`;
  const r = await app.inject({ method: "POST", url: `/api/biblioteca/${id}/arquivo`, headers: { ...adm, "content-type": `multipart/form-data; boundary=${b}` }, payload: corpo });
  assert.equal(r.json().situacao, "primeira", r.body);
  assert.equal((await app.inject({ url: "/api/biblioteca/busca?artigo=4", headers: lei })).json().dispositivos[0].rotulo, "art. 4º");
  const p = (await app.inject({ method: "POST", url: "/api/assistentes/normativo", headers: lei, payload: { pergunta: "Qual o limite de remuneração do captador?" } })).json();
  assert.equal(p.fundamentos[0].dispositivo, "art. 4º");
  assert.match((await app.inject({ method: "POST", url: "/api/assistentes/captacao", headers: lei, payload: { pergunta: "O que diz o art. 4º?" } })).json().resposta, /Inteligência Normativa/);
  const arq = await app.inject({ url: "/api/versoes/1/arquivo", headers: lei });
  assert.match(String(arq.headers["content-disposition"]), /attachment/); assert.ok(arq.body.includes("LEI FICTÍCIA"));
});

test("último administrador não pode ser rebaixado", async () => {
  assert.equal((await app.inject({ method: "PUT", url: "/api/usuarios/1", headers: adm, payload: { papel: "leitor" } })).statusCode, 409);
});

test("relatórios exportam", async () => {
  assert.equal((await app.inject({ url: "/api/relatorios/empresas?formato=pdf", headers: lei })).statusCode, 200);
  assert.equal((await app.inject({ url: "/api/relatorios/__proto__", headers: lei })).statusCode, 404);
});

test("tentativas de acesso em excesso são bloqueadas", async () => {
  let s = 0; for (let i = 0; i < 9; i++) s = (await entrar("admin@teste.org", "x")).statusCode;
  assert.equal(s, 429);
});

test("atualizações: perfis, andamento e histórico pela API", async () => {
  const c = async (metodo: "GET" | "POST" | "PUT", url: string, headers: any, payload?: any) => app.inject({ method: metodo, url, headers, ...(payload ? { payload } : {}) });
  for (const [m, u] of [["POST", "/api/atualizacoes"], ["GET", "/api/atualizacoes"], ["PUT", "/api/agenda/editais"], ["POST", "/api/novidades/1/conferir"]] as const) assert.equal((await c(m, u, lei, m === "GET" ? undefined : {})).statusCode, 403, u);
  assert.equal((await c("GET", "/api/novidades", lei)).statusCode, 200);
  assert.equal((await c("POST", "/api/atualizacoes", adm, { tipo: "inventada" })).statusCode, 404);
  // Sem fontes de patrocínio cadastradas neste banco, a execução termina sem acessar a internet.
  db.prepare("DELETE FROM empresas").run(); db.prepare("DELETE FROM fontes").run();
  const r = await c("POST", "/api/atualizacoes", adm, { tipo: "patrocinadores" }); assert.equal(r.statusCode, 200);
  for (let i = 0; i < 50 && (await c("GET", "/api/atualizacoes/atual", adm)).json().andamento; i++) await new Promise((ok) => setTimeout(ok, 20));
  const l = (await c("GET", "/api/atualizacoes", adm)).json(); assert.equal(l[0].id, r.json().id); assert.equal(l[0].estado, "concluida"); assert.equal(l[0].usuario, "Admin");
  assert.equal((await c("PUT", "/api/agenda/normas", adm, { hora: 5 })).statusCode, 200);
  assert.equal((await c("GET", "/api/monitoramento", adm)).json().agenda.find((a: any) => a.chave === "normas").hora, 5);
});
