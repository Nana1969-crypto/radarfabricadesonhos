import assert from "node:assert/strict";
import { test } from "node:test";
import { buf, leiFicticia, norma, novoBanco } from "./apoio.ts";
const { hoje, somarDias } = await import("../servidor/banco.ts");
const { conferirNovidade, detalharAtualizacao, iniciarAtualizacao, listarAtualizacoes, listarNovidades } = await import("../servidor/atualizacao.ts");
const { mudarAgenda, rotinaDevida, rotinas, executarRotina } = await import("../servidor/agendador.ts");
const { chaveUrl, incluirEmpresa, mesmaEmpresa, registrarAchado, titulosEquivalentes } = await import("../servidor/achados.ts");
const { lerPrazosInscricao } = await import("../servidor/datas.ts");
const { listar, salvar } = await import("../servidor/crud.ts");
const { comNovaTentativa, ErroRede } = await import("../servidor/rede.ts");
type Linha = Record<string, any>;

const d = hoje(), br = (x: string) => x.split("-").reverse().join("/");
const pag = (html: string) => (u: string) => ({ corpo: Buffer.from(`<html><body><main>${html}<p>Texto fictício de apoio para a página de teste ter conteúdo suficiente para leitura.</p></main></body></html>`), mime: "text/html; charset=utf-8", urlFinal: u });
/** Internet de mentira: endereço → página, ou erro. */
const rede = (m: Record<string, string | Error>) => async (u: string) => { const x = m[u]; if (x === undefined) throw new ErroRede("A página respondeu com erro 404.", { status: 404 }); if (x instanceof Error) throw x; return pag(x)(u); };
const edital = (x = {}) => ({ nome: "Edital fictício", instituicao: "Instituição fictícia", link_oficial: "https://exemplo.org/edital", confianca: "confirmado_oficial", ultima_verificacao: somarDias(d, -4), data_abertura: somarDias(d, -5), data_encerramento: somarDias(d, 10), ...x });
const rodar = (db: any, tipo: any, m: Record<string, string | Error>, x = {}) => iniciarAtualizacao(db, tipo, "manual", "Teste", { obter: rede(m), pesquisaWeb: null, ...x }).fim;
const inscricoes = (fim: string) => `<p>Inscrições: de ${br(somarDias(d, -5))} a ${br(fim)}.</p>`;

test("lê prazos de inscrição em formatos comuns e ignora datas de outras fases", () => {
  const um = (t: string) => { const p = lerPrazosInscricao(t)[0]; return p ? [p.abertura, p.encerramento] : null; };
  assert.deepEqual(um("As inscrições ficam abertas de 1º a 31 de julho de 2026."), ["2026-07-01", "2026-07-31"]);
  assert.deepEqual(um("Inscrições: 16/04/2026 a 15/05/2026"), ["2026-04-16", "2026-05-15"]);
  assert.deepEqual(um("Período de inscrições de 10 de maio a 5 de julho de 2026"), ["2026-05-10", "2026-07-05"]);
  assert.deepEqual(um("Inscrições prorrogadas até as 18h do dia 20 de agosto de 2026"), [null, "2026-08-20"]);
  assert.deepEqual(um("Inscrições a partir de 03/08/2026"), ["2026-08-03", null]);
  assert.equal(um("O resultado das inscrições será divulgado até 30/11/2026"), null);
  assert.equal(um("A execução do projeto ocorre até 30/04/2028"), null);
  assert.equal(um("Inscrições de 31/02/2026 a 32/02/2026"), null);
});

test("prazo diferente na página é sinalizado, nunca aplicado sem conferência", async () => {
  const db = novoBanco(), e = salvar(db, "t", "editais", edital()), novo = somarDias(d, 25);
  const a = await rodar(db, "editais", { "https://exemplo.org/edital": inscricoes(novo) });
  assert.equal(a.estado, "concluida"); assert.equal(a.novidades, 1);
  assert.equal(listar(db, "editais")[0].data_encerramento, e.data_encerramento, "o cadastro não muda sozinho");
  const n = listarNovidades(db, { atualizacao: a.id })[0]!;
  assert.equal(n.categoria, "prazo"); assert.equal(n.fonte_url, "https://exemplo.org/edital"); assert.match(n.detalhe, new RegExp(br(novo)));
  assert.equal((await rodar(db, "editais", { "https://exemplo.org/edital": inscricoes(novo) })).novidades, 0, "não repete");
  conferirNovidade(db, n.id, "Pessoa", true);
  const f = listar(db, "editais")[0]; assert.equal(f.data_encerramento, novo); assert.equal(f.ultima_verificacao, d);
  assert.throws(() => conferirNovidade(db, n.id, "Pessoa", true), /já foi conferida/);
  assert.ok(db.prepare("SELECT 1 FROM historico WHERE usuario = 'Pessoa' AND entidade = 'editais'").get(), "a mudança fica no histórico");
});

test("datas incoerentes e link de norma inexistente são sinalizados sem sugestão automática", async () => {
  const db = novoBanco(); salvar(db, "t", "editais", edital({ data_abertura: somarDias(d, 60), data_encerramento: somarDias(d, 90) })); salvar(db, "t", "normas", norma());
  const a = await rodar(db, "completa", { "https://exemplo.org/edital": `<p>Inscrições até ${br(somarDias(d, 20))}.</p>` }), l = listarNovidades(db, { atualizacao: a.id });
  assert.deepEqual(l.map((n) => n.categoria).sort(), ["conferencia", "prazo"]); assert.ok(l.every((n) => !n.sugestao));
});

test("prazo igual na página oficial renova a verificação; em fonte não confirmada, não", async () => {
  const db = novoBanco(), fim = somarDias(d, 10);
  salvar(db, "t", "editais", edital()); salvar(db, "t", "editais", edital({ nome: "Outro", link_oficial: "https://exemplo.org/2", confianca: "fonte_secundaria", ultima_verificacao: null }));
  await rodar(db, "editais", { "https://exemplo.org/edital": inscricoes(fim), "https://exemplo.org/2": inscricoes(fim) });
  const l = Object.fromEntries(listar(db, "editais").map((e: Linha) => [e.nome, e]));
  assert.equal(l["Edital fictício"].ultima_verificacao, d); assert.equal(l.Outro.ultima_verificacao, null); assert.equal(l.Outro.situacao, "a_confirmar");
});

test("abertura e encerramento aparecem uma vez, a partir da segunda atualização", async () => {
  const db = novoBanco(), e = salvar(db, "t", "editais", edital({ data_abertura: somarDias(d, 2) })), m = { "https://exemplo.org/edital": "<p>Página</p>" };
  assert.equal((await rodar(db, "editais", m)).novidades, 0);
  salvar(db, "t", "editais", { data_abertura: d }, e.id);
  const b = await rodar(db, "editais", m); assert.deepEqual(listarNovidades(db, { atualizacao: b.id }).map((n) => n.categoria), ["abertura"]);
  salvar(db, "t", "editais", { data_abertura: somarDias(d, -9), data_encerramento: somarDias(d, -1) }, e.id);
  const c = await rodar(db, "editais", m); assert.deepEqual(listarNovidades(db, { atualizacao: c.id }).map((n) => n.categoria), ["encerramento"]);
  assert.equal((await rodar(db, "editais", m)).novidades, 0);
});

test("falhas: link inexistente vira conferência, bloqueio só é registrado, e a atualização segue", async () => {
  const db = novoBanco();
  salvar(db, "t", "editais", edital()); salvar(db, "t", "editais", edital({ nome: "Bloqueado", link_oficial: "https://bloqueio.org/x" })); salvar(db, "t", "editais", edital({ nome: "Bom", link_oficial: "https://bom.org/x" }));
  const m = { "https://bloqueio.org/x": new ErroRede("A página respondeu com erro 403.", { status: 403 }), "https://bom.org/x": "<p>Olá</p>" };
  const a = await rodar(db, "editais", m), det = detalharAtualizacao(db, a.id);
  assert.equal(a.estado, "parcial"); assert.equal(a.consultadas, 1); assert.equal(a.falhas, 2); assert.equal(a.feitos, a.total);
  assert.deepEqual(det.lista.map((n: Linha) => n.titulo), ["Link indisponível: Edital fictício"]);
  assert.ok(det.consultas.some((c: Linha) => c.nome === "Bloqueado" && /403/.test(c.detalhe)));
  assert.equal((await rodar(db, "editais", m)).novidades, 0, "link quebrado não se repete");
  assert.equal((await rodar(db, "editais", {})).estado, "falhou", "nenhuma fonte respondeu");
  let n = 0; await assert.rejects(comNovaTentativa(async () => { n++; throw new ErroRede("x", { status: 503 }); }, 1)); assert.equal(n, 2);
  n = 0; await assert.rejects(comNovaTentativa(async () => { n++; throw new ErroRede("x", { status: 404 }); }, 1)); assert.equal(n, 1);
});

test("fonte que falha três vezes seguidas pede conferência manual", async () => {
  const db = novoBanco(); salvar(db, "t", "fontes", { nome: "F", url: "https://f.org/", tipo: "pagina", grupo: "editais", ativa: true });
  const x = []; for (let i = 0; i < 4; i++) x.push((await rodar(db, "editais", {})).novidades);
  assert.deepEqual(x, [0, 0, 1, 0]);
});

test("portal: só links novos, sem duplicar cadastro, e índice de normas começa como base", async () => {
  const db = novoBanco();
  salvar(db, "t", "editais", edital({ link_oficial: "https://www.exemplo.org/edital/" }));
  salvar(db, "t", "fontes", { nome: "Portal", url: "https://exemplo.org/lista", tipo: "portal", grupo: "editais", ativa: true });
  salvar(db, "t", "fontes", { nome: "Índice", url: "https://exemplo.org/atos", tipo: "portal", grupo: "normas", palavras_chave: "instrução normativa", ativa: true });
  const lista = '<a href="/edital?utm_source=x">Edital fictício já cadastrado</a><a href="/novo">Edital de música 2027</a>', atos = '<a href="/in1">Instrução Normativa fictícia nº 1</a>';
  const m = (l: string, a: string) => ({ "https://exemplo.org/lista": l, "https://exemplo.org/atos": a, "https://www.exemplo.org/edital/": "<p>x</p>" });
  const a = await rodar(db, "completa", m(lista, atos));
  assert.deepEqual(listarNovidades(db, { atualizacao: a.id }).map((n) => [n.categoria, n.titulo]), [["oportunidade", "Edital de música 2027"]]);
  const b = await rodar(db, "completa", m(lista, atos + '<a href="/in2">Instrução Normativa fictícia nº 2</a>'));
  assert.deepEqual(listarNovidades(db, { atualizacao: b.id }).map((n) => [n.categoria, n.titulo]), [["norma", "Instrução Normativa fictícia nº 2"]]);
  assert.equal((db.prepare("SELECT count(*) n FROM achados WHERE situacao = 'novo'").get() as Linha).n, 2);
});

test("link vago recebe o título da seção e edital de ano passado não é anunciado", async () => {
  const db = novoBanco(), ano = Number(d.slice(0, 4)); salvar(db, "t", "fontes", { nome: "Portal", url: "https://exemplo.org/lista", tipo: "portal", grupo: "editais", ativa: true });
  const a = await rodar(db, "editais", { "https://exemplo.org/lista": `<h3>Prêmio Fictício de Música</h3><p>Texto</p><a href="/a">Veja aqui o Edital</a><h3>Ocupação ${ano - 2}</h3><a href="/b">Íntegra do Edital</a>` });
  assert.deepEqual(listarNovidades(db, { atualizacao: a.id }).map((n) => n.titulo), ["Prêmio Fictício de Música: Veja aqui o Edital"]);
  assert.match(detalharAtualizacao(db, a.id).consultas[0].detalhe, /1 de anos anteriores/);
});

test("duplicatas: endereços, títulos e razão social", () => {
  assert.equal(chaveUrl("http://www.exemplo.org/a/?utm_source=z#x"), chaveUrl("https://exemplo.org/a"));
  assert.notEqual(chaveUrl("https://exemplo.org/v?id=1"), chaveUrl("https://exemplo.org/v?id=2"));
  assert.ok(titulosEquivalentes("Edital 27/2026 de Eventos Culturais", "Edital nº 27/2026 - Eventos Culturais")); assert.ok(!titulosEquivalentes("Edital 27/2026 de Eventos Culturais", "Edital 28/2026 de Eventos Culturais"));
  assert.ok(mesmaEmpresa("Calçados Fictícios (CF)", "CALCADOS FICTICIOS S/A")); assert.ok(!mesmaEmpresa("Banco Fictício", "Seguradora Fictícia SA"));
  const db = novoBanco(); salvar(db, "t", "empresas", { nome: "Metalúrgica Fictícia", canal: "sem_canal", confianca: "nao_confirmado" });
  assert.throws(() => salvar(db, "t", "empresas", { nome: "METALURGICA FICTICIA LTDA", canal: "sem_canal", confianca: "nao_confirmado" }), /já está cadastrada/);
  registrarAchado(db, { titulo: "Edital 5/2027 de música", url: "https://a.org/1", origem: "x" }); registrarAchado(db, { titulo: "Edital nº 5/2027 — Música", url: "https://b.org/1", origem: "y" });
  assert.equal((db.prepare("SELECT semelhante s FROM achados ORDER BY id DESC").get() as Linha).s, "Edital 5/2027 de música", "parecidos são sinalizados, não descartados");
});

test("empresas: canal novo e patrocinador do SALIC passam por conferência", async () => {
  const db = novoBanco(); salvar(db, "t", "empresas", { nome: "Empresa Fictícia", canal: "sem_canal", confianca: "nao_confirmado", site: "https://empresa.org/" });
  salvar(db, "t", "fontes", { nome: "SALIC teste", url: "https://api.salic.cultura.gov.br/api/v1/projetos?nome=orquestra&UF=RS", tipo: "salic", grupo: "patrocinadores", ativa: true });
  const proj = { PRONAC: "9900001", nome: "Projeto fictício", municipio: "Porto Alegre", UF: "RS", ano_projeto: "26", valor_captado: 300, _embedded: { captacoes: [{ nome_doador: "INDUSTRIA NOVA FICTICIA SA", cgccpf: "00000000000000", valor: 300, data_recibo: "2026-05-06" }, { nome_doador: "EMPRESA FICTICIA LTDA", cgccpf: "00000000000000", valor: 1, data_recibo: "2026-05-06" }] } };
  const a = await rodar(db, "patrocinadores", { "https://empresa.org/": '<a href="/projetos">Envie seu projeto cultural</a>' }, { obterSalic: async (u: string) => (u.includes("projetos?") ? { _embedded: { projetos: [proj] } } : proj) });
  assert.deepEqual(listarNovidades(db, { atualizacao: a.id }).map((n) => n.categoria).sort(), ["canal", "empresa"]);
  assert.equal(listar(db, "empresas").length, 1, "nada é cadastrado sozinho"); assert.equal(listar(db, "empresas")[0].canal, "sem_canal");
  const id = (db.prepare("SELECT id FROM achados WHERE tipo = 'empresa'").get() as Linha).id; incluirEmpresa(db, id, "t");
  assert.equal(listar(db, "empresas").find((e: Linha) => e.nome.startsWith("INDUSTRIA"))!.apoios_comprovados, 1); assert.throws(() => incluirEmpresa(db, id, "t"), /já foi tratado/);
});

test("norma alterada vira novidade e a versão em uso não muda", async () => {
  const db = novoBanco(), n = salvar(db, "t", "normas", norma()), lei = (t: string) => async (u: string) => ({ ...buf(t), urlFinal: u });
  assert.equal((await rodar(db, "normas", {}, { obter: lei(leiFicticia) })).novidades, 0);
  const a = await rodar(db, "normas", {}, { obter: lei(leiFicticia.replace("doze meses", "dez meses")) });
  const x = listarNovidades(db, { atualizacao: a.id }); assert.equal(x[0]!.categoria, "norma"); assert.match(x[0]!.detalhe, /art\. 3º/); assert.equal(x[0]!.link, `/biblioteca/${n.id}`);
  assert.match((db.prepare("SELECT texto FROM norma_versoes WHERE estado = 'atual'").get() as Linha).texto, /doze meses/);
});

test("uma atualização por vez; a que perdeu o sinal é liberada e fica no histórico", async () => {
  const db = novoBanco(); salvar(db, "t", "editais", edital());
  let soltar = () => {}; const espera = new Promise<void>((r) => { soltar = r; });
  const a = iniciarAtualizacao(db, "editais", "manual", "t", { pesquisaWeb: null, obter: async (u: string) => { await espera; return pag("<p>x</p>")(u); } });
  assert.throws(() => iniciarAtualizacao(db, "normas", "manual", "t"), /em andamento/);
  soltar(); assert.equal((await a.fim).estado, "concluida");
  db.prepare("INSERT INTO atualizacoes (tipo, gatilho, usuario, inicio, pulso) VALUES ('completa','automatica','x','2026-01-01T00:00:00Z','2026-01-01T00:00:00Z')").run();
  assert.equal(listarAtualizacoes(db)[0]!.estado, "interrompida");
  assert.equal((await rodar(db, "editais", {})).estado, "falhou");
});

test("agenda: diária e semanal, na hora marcada, com espera após falha", async () => {
  const db = novoBanco(), em = (dia: string, h: number) => new Date(`${dia}T${String(h).padStart(2, "0")}:00:00-03:00`);
  assert.deepEqual(rotinas, ["editais", "patrocinadores", "normas", "backup", "email"]);
  assert.deepEqual((db.prepare("SELECT chave, dias FROM agenda WHERE chave IN ('editais','patrocinadores','normas') ORDER BY dias, chave").all() as Linha[]).map((x) => [x.chave, x.dias]), [["editais", 1], ["normas", 7], ["patrocinadores", 7]]);
  assert.ok(rotinaDevida(db, "editais"), "nunca executada");
  const por = (tipo: string, estado: string, t: Date) => db.prepare("INSERT INTO atualizacoes (tipo, gatilho, usuario, inicio, pulso, estado) VALUES (?,'automatica','x',?,?,?)").run(tipo, t.toISOString(), t.toISOString(), estado);
  por("completa", "parcial", em("2026-03-10", 22));
  assert.ok(!rotinaDevida(db, "editais", em("2026-03-11", 5))); assert.ok(rotinaDevida(db, "editais", em("2026-03-11", 6)));
  assert.ok(!rotinaDevida(db, "normas", em("2026-03-16", 23))); assert.ok(rotinaDevida(db, "normas", em("2026-03-17", 6))); assert.ok(rotinaDevida(db, "normas", em("2026-03-18", 1)), "recupera atraso");
  por("editais", "falhou", em("2026-03-11", 6)); assert.ok(!rotinaDevida(db, "editais", em("2026-03-11", 8))); assert.ok(rotinaDevida(db, "editais", em("2026-03-11", 9)));
  mudarAgenda(db, "editais", { ativa: false }, "t"); assert.ok(!rotinaDevida(db, "editais", em("2026-03-20", 9)));
  assert.throws(() => mudarAgenda(db, "normas", { hora: 24 }, "t"), /0 a 23/);
  assert.ok((await executarRotina(db, "normas", "automatica", "Agendador", { pesquisaWeb: null })).ok);
  assert.equal(listarAtualizacoes(db)[0]!.gatilho, "automatica");
});

test("e-mail: envia uma vez, com link; falha do servidor mantém o alerta na fila", async () => {
  const { config } = await import("../servidor/config.ts"), { createServer } = await import("node:net"), { enviarAlertas } = await import("../servidor/monitoramento.ts"), { alertar } = await import("../servidor/historico.ts");
  let recebido = "";
  const srv = createServer((c) => {
    let dados = false; c.write("220 teste\r\n"); c.on("error", () => {});
    c.on("data", (b) => {
      const t = b.toString(); recebido += t;
      if (dados) { if (/\r\n\.\r\n$/.test(t)) { dados = false; c.write("250 ok\r\n"); } return; }
      if (/^DATA/i.test(t)) { dados = true; c.write("354 envie\r\n"); } else if (/^QUIT/i.test(t)) c.end("221 fim\r\n"); else c.write("250 ok\r\n");
    });
  });
  await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
  const c = config as Linha, antes = c.smtp, url = c.urlPublica, db = novoBanco();
  try {
    alertar(db, { chave: "k", tipo: "norma", titulo: "Alerta de teste", mensagem: "Mensagem", link: "/novidades" });
    c.smtp = { host: "127.0.0.1", port: 1, usuario: "", senha: "", remetente: "radar@exemplo.org", destinatarios: ["equipe@exemplo.org"] }; c.urlPublica = "https://radar.exemplo.org";
    await assert.rejects(enviarAlertas(db));
    c.smtp.port = (srv.address() as Linha).port;
    assert.match(await enviarAlertas(db), /^1 alerta/); assert.match(recebido, /Alerta de teste/); assert.match(recebido, /radar\.exemplo\.org\/novidades/);
    recebido = ""; await enviarAlertas(db); assert.equal(recebido, "", "não reenvia");
  } finally { c.smtp = antes; c.urlPublica = url; srv.close(); }
});
