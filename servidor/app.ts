import fs from "node:fs";
import path from "node:path";
import cookie from "@fastify/cookie";
import helmet from "@fastify/helmet";
import limite from "@fastify/rate-limit";
import multipart from "@fastify/multipart";
import estatico from "@fastify/static";
import Fastify, { type FastifyRequest } from "fastify";
import { conferirSenha, criarUsuario, DIAS_SESSAO, entrar, exigirSenhaForte, gerarHash, sair, usuarioDaSessao, type Usuario } from "./autenticacao.ts";
import { agora, diasEntre, hoje, somarDias, type Banco, type Linha } from "./banco.ts";
import { analisarProjeto } from "./compatibilidade.ts";
import { pesquisarOportunidades, responderCaptacao, responderNorma } from "./assistentes.ts";
import { config, iaDisponivel, pastas } from "./config.ts";
import { enriquecer, ErroRegra, excluir, listar, salvar } from "./crud.ts";
import { entidades } from "./entidades.ts";
import { registrar } from "./historico.ts";
import { ErroIA } from "./ia.ts";
import { incluirEmpresa } from "./achados.ts";
import { executarRotina, mudarAgenda, verAgenda } from "./agendador.ts";
import { atualizacaoAtual, conferirNovidade, detalharAtualizacao, iniciarAtualizacao, listarAtualizacoes, listarNovidades } from "./atualizacao.ts";
import { verificarFonte } from "./monitoramento.ts";
import { decidirVersao, registrarVersao, verificarNorma } from "./norma/biblioteca.ts";
import { buscarDispositivos, buscarTrechos, detectarMecanismo } from "./norma/busca.ts";
import { compararVersoes } from "./norma/comparar.ts";
import { calendario, gerarRelatorio, paraExcel, paraPdf, relatorios } from "./relatorios.ts";
import { aplicarSalic, conferirProjeto, pesquisarPatrocinadores } from "./salic.ts";
import { vocabulario } from "./vocabulario.ts";

declare module "fastify" { interface FastifyRequest { usuario: Usuario } }

const COOKIE = "radar_sessao";
const publicas = new Set(["/api/entrar", "/api/saude"]);
const nivel = { leitor: 0, editor: 1, admin: 2 };
const inteiro = (x: unknown) => { const n = Number(x); if (!Number.isInteger(n) || n < 1) throw new ErroRegra("Identificador inválido.", 400); return n; };

export async function criarApp(db: Banco) {
  const app = Fastify({ logger: config.producao ? { level: "warn", redact: ["req.headers.cookie"] } : false, trustProxy: config.atrasDeProxy, bodyLimit: 1024 * 1024 });
  await app.register(helmet, { contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", "data:"], fontSrc: ["'self'"], connectSrc: ["'self'"], objectSrc: ["'none'"], frameAncestors: ["'none'"], upgradeInsecureRequests: null } } });
  await app.register(cookie);
  await app.register(limite, { max: 400, timeWindow: "1 minute", errorResponseBuilder: () => Object.assign(new Error("Muitas tentativas. Aguarde um instante e tente de novo."), { statusCode: 429 }) });
  await app.register(multipart, { limits: { fileSize: 40 * 1024 * 1024, files: 1 } });

  app.setErrorHandler((e: any, _r, resp) => {
    if (e instanceof ErroRegra) return resp.code(e.status).send({ erro: e.message, campo: e.campo });
    if (e instanceof ErroIA) return resp.code(502).send({ erro: e.message });
    if (e.statusCode && e.statusCode < 500) return resp.code(e.statusCode).send({ erro: e.statusCode === 429 ? e.message : "Pedido inválido." });
    app.log.error(e); if (!config.producao) console.error(e);
    return resp.code(500).send({ erro: "Ocorreu um erro inesperado. Tente de novo." });
  });

  app.addHook("onRequest", async (req) => {
    const rota = req.url.split("?")[0];
    if (!rota.startsWith("/api/")) return;
    // O cabeçalho próprio, somado ao cookie SameSite=Strict, impede envio a partir de outros sites.
    if (!["GET", "HEAD"].includes(req.method) && req.headers["x-radar"] !== "1") throw new ErroRegra("Pedido recusado.", 403);
    if (publicas.has(rota)) return;
    const u = usuarioDaSessao(db, req.cookies[COOKIE]);
    if (!u) throw new ErroRegra("Entre para continuar.", 401);
    req.usuario = u;
  });
  const exigir = (papel: "editor" | "admin") => async (req: FastifyRequest) => { if (nivel[req.usuario.papel] < nivel[papel]) throw new ErroRegra("Seu perfil não permite esta ação.", 403); };
  const editor = { preHandler: exigir("editor") }, admin = { preHandler: exigir("admin") };
  const caro = { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } };

  // ---- Sessão
  app.get("/api/saude", async () => ({ ok: true }));
  app.post("/api/entrar", { config: { rateLimit: { max: 8, timeWindow: "5 minutes" } } }, async (req, resp) => {
    const { email, senha } = (req.body ?? {}) as Linha;
    const r = await entrar(db, email, senha);
    resp.setCookie(COOKIE, r.token, { httpOnly: true, sameSite: "strict", secure: config.producao, path: "/", maxAge: DIAS_SESSAO * 86400 });
    return r.usuario;
  });
  app.post("/api/sair", async (req, resp) => { sair(db, req.cookies[COOKIE]); resp.clearCookie(COOKIE, { path: "/" }); return { ok: true }; });
  app.get("/api/eu", async (req) => ({ ...req.usuario, alertas: (db.prepare("SELECT count(*) n FROM alertas WHERE lido = 0").get() as Linha).n }));
  app.post("/api/senha", caro, async (req) => {
    const { atual, nova } = (req.body ?? {}) as Linha;
    const u = db.prepare("SELECT senha_hash FROM usuarios WHERE id = ?").get(req.usuario.id) as Linha;
    if (!(await conferirSenha(String(atual ?? ""), u.senha_hash))) throw new ErroRegra("A senha atual não confere.", 422, "atual");
    exigirSenhaForte(nova);
    db.prepare("UPDATE usuarios SET senha_hash = ? WHERE id = ?").run(await gerarHash(nova), req.usuario.id);
    db.prepare("DELETE FROM sessoes WHERE usuario_id = ?").run(req.usuario.id);
    return { ok: true };
  });

  app.get("/api/meta", async () => ({ vocabulario, entidades: Object.fromEntries(Object.entries(entidades).map(([k, e]) => [k, { singular: e.singular, titulo: e.titulo, campos: e.campos }])), ia: iaDisponivel(), email: Boolean(config.smtp), agendador: config.agendador, diasValidade: config.diasValidadeVerificacao, relatorios: Object.entries(relatorios).map(([chave, r]) => ({ chave, titulo: r.titulo })), hoje: hoje() }));

  // ---- Cadastros
  for (const nome of Object.keys(entidades)) {
    app.get(`/api/${nome}`, async (req) => listar(db, nome, req.query as Linha));
    app.get(`/api/${nome}/:id`, async (req) => {
      const id = inteiro((req.params as Linha).id);
      const l = db.prepare(`SELECT * FROM ${entidades[nome].tabela} WHERE id = ?`).get(id) as Linha | undefined;
      if (!l) throw new ErroRegra("Registro não encontrado.", 404);
      return { ...enriquecer(db, nome, l), auditoria: db.prepare("SELECT * FROM historico WHERE entidade = ? AND entidade_id = ? ORDER BY id DESC LIMIT 50").all(nome, id) };
    });
    app.post(`/api/${nome}`, editor, async (req) => salvar(db, req.usuario.nome, nome, (req.body ?? {}) as Linha));
    app.put(`/api/${nome}/:id`, editor, async (req) => salvar(db, req.usuario.nome, nome, (req.body ?? {}) as Linha, inteiro((req.params as Linha).id)));
    app.delete(`/api/${nome}/:id`, nome === "normas" ? admin : editor, async (req) => { excluir(db, req.usuario.nome, nome, inteiro((req.params as Linha).id)); return { ok: true }; });
  }

  // ---- Painel
  app.get("/api/painel", async () => {
    const editais = listar(db, "editais"), empresas = listar(db, "empresas"), contatos = listar(db, "relacionamentos"), projetos = listar(db, "projetos"), d = hoje();
    const n = (sql: string) => (db.prepare(sql).get() as Linha).n as number;
    const abertos = editais.filter((e) => ["aberto", "continuo"].includes(e.situacao));
    const comValor = abertos.filter((e) => e.confianca === "confirmado_oficial" && e.valor_maximo != null);
    return {
      editais_abertos: editais.filter((e) => e.situacao === "aberto").length, a_confirmar: editais.filter((e) => e.situacao === "a_confirmar").length, futuros: editais.filter((e) => e.situacao === "futuro").length,
      continuos: editais.filter((e) => e.situacao === "continuo").length + empresas.filter((e) => e.canal === "cadastro_continuo" && e.confianca === "confirmado_oficial").length,
      continuos_a_confirmar: editais.filter((e) => e.situacao === "a_confirmar" && e.fluxo_continuo).length + empresas.filter((e) => e.canal === "cadastro_continuo" && e.confianca !== "confirmado_oficial").length,
      empresas: empresas.length, empresas_comprovadas: empresas.filter((e) => e.apoios_comprovados).length,
      contatos_andamento: contatos.filter((c) => ["contato_pendente", "contatada", "proposta_enviada", "em_analise", "aprovada"].includes(c.status)).length,
      propostas: n("SELECT count(*) n FROM propostas"), respostas: n("SELECT count(*) n FROM propostas WHERE resultado IN ('aprovada','recusada') OR resposta IS NOT NULL"),
      conquistados: contatos.filter((c) => c.status === "patrocinio_formalizado").length, valor_conquistado: contatos.filter((c) => c.status === "patrocinio_formalizado").reduce((s, c) => s + (c.valor_formalizado ?? 0), 0),
      potencial: comValor.length ? { valor: comValor.reduce((s, e) => s + e.valor_maximo, 0), base: comValor.length } : null,
      prazos: calendario(db, d, somarDias(d, 60)).slice(0, 8), recentes: editais.filter((e) => !["encerrado", "suspenso"].includes(e.situacao)).sort((a, b) => b.id - a.id).slice(0, 5),
      funil: vocabulario.statusCrm.map((s) => ({ ...s, n: contatos.filter((c) => c.status === s.valor).length })),
      por_mecanismo: vocabulario.mecanismos.map((m) => ({ ...m, n: editais.filter((e) => !["encerrado", "suspenso"].includes(e.situacao) && e.mecanismos.includes(m.valor)).length })).filter((x) => x.n),
      projetos, triagem: n("SELECT count(*) n FROM achados WHERE situacao = 'novo'"), versoes_pendentes: n("SELECT count(*) n FROM norma_versoes WHERE estado = 'pendente'"), normas_sem_texto: n("SELECT count(*) n FROM normas WHERE id NOT IN (SELECT norma_id FROM norma_versoes)"),
      a_conferir: n("SELECT count(*) n FROM novidades WHERE conferir = 1 AND conferida_em IS NULL"),
      atrasadas: config.agendador ? verAgenda(db).filter((a) => a.ativa && a.sucesso && diasEntre(hoje(new Date(a.sucesso)), d) > a.dias + 1).map((a) => ({ nome: a.nome, em: a.sucesso })) : [],
    };
  });
  app.get("/api/calendario", async (req) => { const q = req.query as Linha; return calendario(db, String(q.de ?? hoje()), q.ate ? String(q.ate) : undefined); });
  app.get("/api/compatibilidade/:id", async (req) => analisarProjeto(db, inteiro((req.params as Linha).id), (req.query as Linha).encerrados === "1"));

  // ---- Alertas
  app.get("/api/alertas", async () => db.prepare("SELECT * FROM alertas ORDER BY lido, id DESC LIMIT 300").all());
  app.post("/api/alertas/lidos", async (req) => {
    const ids = (req.body as Linha)?.ids;
    if (Array.isArray(ids)) { const s = db.prepare("UPDATE alertas SET lido = 1 WHERE id = ?"); ids.forEach((i) => s.run(Number(i))); }
    else db.prepare("UPDATE alertas SET lido = 1").run();
    return { ok: true };
  });

  // ---- SALIC
  const doSalic = async <T>(f: () => Promise<T>) => { try { return await f(); } catch (e: any) { throw e instanceof ErroRegra ? e : new ErroRegra(`Não foi possível consultar o SALIC. ${e.message}`, 502); } };
  app.post("/api/salic/projetos/:id", { ...editor, ...caro }, async (req) => doSalic(() => conferirProjeto(db, inteiro((req.params as Linha).id))));
  app.post("/api/salic/projetos/:id/aplicar", editor, async (req) => aplicarSalic(db, inteiro((req.params as Linha).id), req.usuario.nome));
  app.get("/api/salic/patrocinadores", caro, async (req) => { const q = req.query as Linha; return doSalic(() => pesquisarPatrocinadores(String(q.q ?? ""), String(q.uf ?? "").toUpperCase())); });

  // ---- Biblioteca jurídica
  app.get("/api/biblioteca", async () => db.prepare(`SELECT n.*, v.numero versao, v.coletada_em, (SELECT count(*) FROM norma_versoes WHERE norma_id = n.id AND estado = 'pendente') pendentes,
    (SELECT count(*) FROM dispositivos WHERE versao_id = v.id AND tipo = 'artigo') artigos, (SELECT count(*) FROM trechos WHERE versao_id = v.id) trechos,
    (SELECT detalhe FROM consultas WHERE alvo = 'norma' AND alvo_id = n.id AND ok = 0 AND id = (SELECT max(id) FROM consultas WHERE alvo = 'norma' AND alvo_id = n.id)) falha
    FROM normas n LEFT JOIN norma_versoes v ON v.norma_id = n.id AND v.estado = 'atual' ORDER BY n.mecanismo, n.data`).all());
  app.get("/api/biblioteca/busca", async (req) => {
    const q = req.query as Linha;
    const normaId = q.norma ? inteiro(q.norma) : undefined;
    if (q.artigo || q.paragrafo || q.inciso) return { dispositivos: buscarDispositivos(db, { artigo: q.artigo, paragrafo: q.paragrafo, inciso: q.inciso, normaId }), trechos: [] };
    const t = String(q.q ?? "").trim();
    if (!t) return { dispositivos: [], trechos: [] };
    return { dispositivos: [], trechos: buscarTrechos(db, t, { normaId, mecanismos: q.mecanismo ? [String(q.mecanismo)] : normaId ? undefined : detectarMecanismo(t).length ? [...detectarMecanismo(t), "geral"] : undefined, tipo: q.tipo || undefined, limite: 30 }) };
  });
  app.get("/api/biblioteca/:id", async (req) => {
    const id = inteiro((req.params as Linha).id);
    const n = db.prepare("SELECT * FROM normas WHERE id = ?").get(id) as Linha | undefined;
    if (!n) throw new ErroRegra("Norma não encontrada.", 404);
    const versoes = db.prepare("SELECT v.id, v.numero, v.estado, v.origem, v.arquivo_nome, v.tipo_mime, v.hash_arquivo, v.coletada_em, v.validada_em, v.nota, u.nome validada_por, length(v.texto) tamanho FROM norma_versoes v LEFT JOIN usuarios u ON u.id = v.validada_por WHERE norma_id = ? ORDER BY numero DESC").all(id) as Linha[];
    const atual = versoes.find((v) => v.estado === "atual");
    return {
      ...n, versoes, dispositivos: atual ? db.prepare("SELECT id, tipo, artigo, estrutura, rotulo, texto FROM dispositivos WHERE versao_id = ? ORDER BY ordem").all(atual.id) : [],
      trechos_livres: atual ? db.prepare("SELECT id, rotulo, texto FROM trechos WHERE versao_id = ? AND artigo IS NULL ORDER BY ordem").all(atual.id) : [],
      relacoes: db.prepare("SELECT r.id, r.tipo, n.id norma_id, n.nome, 'origem' lado FROM norma_relacoes r JOIN normas n ON n.id = r.relacionada_id WHERE r.norma_id = ? UNION ALL SELECT r.id, r.tipo, n.id, n.nome, 'destino' FROM norma_relacoes r JOIN normas n ON n.id = r.norma_id WHERE r.relacionada_id = ?").all(id, id),
      consultas: db.prepare("SELECT * FROM consultas WHERE alvo = 'norma' AND alvo_id = ? ORDER BY id DESC LIMIT 20").all(id), auditoria: db.prepare("SELECT * FROM historico WHERE entidade = 'normas' AND entidade_id = ? ORDER BY id DESC LIMIT 50").all(id),
    };
  });
  app.post("/api/biblioteca/:id/verificar", { ...editor, ...caro }, async (req) => {
    try { return await verificarNorma(db, inteiro((req.params as Linha).id), req.usuario.nome); } catch (e: any) { throw e instanceof ErroRegra ? e : new ErroRegra(`${e.message} Você pode baixar o arquivo no site oficial e enviá-lo aqui.`, 502); }
  });
  app.post("/api/biblioteca/:id/arquivo", editor, async (req) => {
    const f = await req.file();
    if (!f) throw new ErroRegra("Escolha um arquivo.");
    if (!/\.(pdf|html?|txt)$/i.test(f.filename)) throw new ErroRegra("Envie um arquivo PDF, HTML ou TXT.");
    const corpo = await f.toBuffer();
    const mime = /\.pdf$/i.test(f.filename) ? "application/pdf" : /\.txt$/i.test(f.filename) ? "text/plain" : "text/html";
    return registrarVersao(db, inteiro((req.params as Linha).id), { corpo, mime, nome: path.basename(f.filename), origem: `Enviado por ${req.usuario.nome}` }, req.usuario.nome);
  });
  app.post("/api/biblioteca/:id/relacoes", editor, async (req) => {
    const b = req.body as Linha, id = inteiro((req.params as Linha).id), outra = inteiro(b.relacionada_id);
    if (!["altera", "revoga", "regulamenta", "complementa"].includes(b.tipo)) throw new ErroRegra("Tipo de relação inválido.");
    if (id === outra) throw new ErroRegra("Escolha outra norma.");
    db.prepare("INSERT OR IGNORE INTO norma_relacoes (norma_id, relacionada_id, tipo) VALUES (?,?,?)").run(id, outra, b.tipo);
    return { ok: true };
  });
  app.get("/api/versoes/:id/arquivo", async (req, resp) => {
    const v = db.prepare("SELECT * FROM norma_versoes WHERE id = ?").get(inteiro((req.params as Linha).id)) as Linha | undefined;
    if (!v) throw new ErroRegra("Versão não encontrada.", 404);
    const ext = path.extname(v.arquivo);
    // Sempre como download: um HTML de terceiros nunca é executado na origem do aplicativo.
    return resp.header("content-disposition", `attachment; filename="norma-${v.norma_id}-v${v.numero}${ext}"`).type("application/octet-stream").send(fs.createReadStream(path.join(pastas.documentos, v.arquivo)));
  });
  app.get("/api/versoes/:id/comparar", async (req) => {
    const v = db.prepare("SELECT * FROM norma_versoes WHERE id = ?").get(inteiro((req.params as Linha).id)) as Linha | undefined;
    if (!v) throw new ErroRegra("Versão não encontrada.", 404);
    const base = (v.estado === "pendente" ? db.prepare("SELECT * FROM norma_versoes WHERE norma_id = ? AND estado = 'atual'").get(v.norma_id) : db.prepare("SELECT * FROM norma_versoes WHERE norma_id = ? AND numero < ? ORDER BY numero DESC LIMIT 1").get(v.norma_id, v.numero)) as Linha | undefined;
    return { versao: v.numero, base: base?.numero ?? null, mudancas: base ? compararVersoes(base.texto, v.texto) : [] };
  });
  app.post("/api/versoes/:id/decidir", editor, async (req) => { const b = req.body as Linha; decidirVersao(db, inteiro((req.params as Linha).id), b.aprovar === true, req.usuario, b.nota); return { ok: true }; });

  // ---- Assistentes
  app.post("/api/assistentes/:qual", caro, async (req) => {
    const qual = (req.params as Linha).qual, pergunta = String((req.body as Linha)?.pergunta ?? "").trim();
    if (!["normativo", "captacao"].includes(qual)) throw new ErroRegra("Assistente não encontrado.", 404);
    if (pergunta.length < 5 || pergunta.length > 2000) throw new ErroRegra("Escreva uma pergunta com 5 a 2.000 caracteres.");
    const r = qual === "normativo" ? await responderNorma(db, pergunta) : await responderCaptacao(db, pergunta);
    db.prepare("INSERT INTO conversas (usuario_id, assistente, pergunta, resposta, em) VALUES (?,?,?,?,?)").run(req.usuario.id, qual, pergunta, JSON.stringify(r), agora());
    return r;
  });
  app.get("/api/assistentes/:qual", async (req) => (db.prepare("SELECT id, pergunta, resposta, em FROM conversas WHERE usuario_id = ? AND assistente = ? ORDER BY id DESC LIMIT 20").all(req.usuario.id, (req.params as Linha).qual) as Linha[]).reverse().map((c) => ({ ...c, resposta: JSON.parse(c.resposta) })));
  app.delete("/api/assistentes/:qual", async (req) => { db.prepare("DELETE FROM conversas WHERE usuario_id = ? AND assistente = ?").run(req.usuario.id, (req.params as Linha).qual); return { ok: true }; });

  // ---- Atualizações e novidades
  app.post("/api/atualizacoes", { ...editor, config: { rateLimit: { max: 6, timeWindow: "10 minutes" } } }, async (req) => {
    const { id, fim } = iniciarAtualizacao(db, String((req.body as Linha)?.tipo ?? "completa") as "completa", "manual", req.usuario.nome);
    fim.catch((e) => console.error("Atualização:", e));
    return { id };
  });
  app.get("/api/atualizacoes/atual", async () => atualizacaoAtual(db));
  app.get("/api/atualizacoes", admin, async () => listarAtualizacoes(db));
  app.get("/api/atualizacoes/:id", async (req) => detalharAtualizacao(db, inteiro((req.params as Linha).id)));
  app.get("/api/novidades", async (req) => { const q = req.query as Linha; return listarNovidades(db, { atualizacao: q.atualizacao ? inteiro(q.atualizacao) : undefined, categoria: q.categoria || undefined, dias: q.dias ? inteiro(q.dias) : undefined, pendentes: q.pendentes === "1" }); });
  app.post("/api/novidades/:id/conferir", editor, async (req) => conferirNovidade(db, inteiro((req.params as Linha).id), req.usuario.nome, (req.body as Linha)?.aplicar === true));

  // ---- Monitoramento
  app.get("/api/monitoramento", async () => ({
    agenda: verAgenda(db),
    achados: db.prepare("SELECT * FROM achados WHERE situacao = 'novo' ORDER BY id DESC LIMIT 200").all(), consultas: db.prepare("SELECT * FROM consultas ORDER BY id DESC LIMIT 50").all(),
  }));
  app.post("/api/monitoramento/rotinas/:chave", { ...editor, ...caro }, async (req) => executarRotina(db, (req.params as Linha).chave, "manual", req.usuario.nome));
  app.put("/api/agenda/:chave", admin, async (req) => mudarAgenda(db, (req.params as Linha).chave, (req.body ?? {}) as Linha, req.usuario.nome));
  app.post("/api/monitoramento/fontes/:id", { ...editor, ...caro }, async (req) => { try { return { resumo: await verificarFonte(db, inteiro((req.params as Linha).id)) }; } catch (e: any) { throw e instanceof ErroRegra ? e : new ErroRegra(e.message, 502); } });
  app.post("/api/monitoramento/pesquisar", { ...editor, config: { rateLimit: { max: 3, timeWindow: "10 minutes" } } }, async () => pesquisarOportunidades(db));
  app.post("/api/achados/:id/empresa", editor, async (req) => incluirEmpresa(db, inteiro((req.params as Linha).id), req.usuario.nome));
  app.post("/api/achados/:id", editor, async (req) => {
    const b = req.body as Linha, id = inteiro((req.params as Linha).id);
    if (!["descartado", "cadastrado"].includes(b.situacao)) throw new ErroRegra("Situação inválida.");
    db.prepare("UPDATE achados SET situacao = ?, edital_id = ? WHERE id = ?").run(b.situacao, b.edital_id ?? null, id);
    return { ok: true };
  });

  // ---- Relatórios
  app.get("/api/relatorios/:chave", caro, async (req, resp) => {
    const { chave } = req.params as Linha, f = (req.query as Linha).formato;
    const r = gerarRelatorio(db, chave), nome = `radar-${chave}-${hoje()}`;
    if (f === "xlsx") return resp.header("content-disposition", `attachment; filename="${nome}.xlsx"`).type("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet").send(await paraExcel(r));
    if (f === "pdf") return resp.header("content-disposition", `attachment; filename="${nome}.pdf"`).type("application/pdf").send(await paraPdf(r));
    return r;
  });

  // ---- Administração
  app.get("/api/historico", admin, async () => db.prepare("SELECT * FROM historico ORDER BY id DESC LIMIT 300").all());
  app.get("/api/usuarios", admin, async () => db.prepare("SELECT id, nome, email, papel, ativo, criado_em FROM usuarios ORDER BY nome").all());
  app.post("/api/usuarios", admin, async (req) => { const b = req.body as Linha; const id = await criarUsuario(db, b); registrar(db, req.usuario.nome, "inclusão", "usuarios", id, b.nome, null, { papel: b.papel }); return { id }; });
  app.put("/api/usuarios/:id", admin, async (req) => {
    const id = inteiro((req.params as Linha).id), b = req.body as Linha;
    const u = db.prepare("SELECT * FROM usuarios WHERE id = ?").get(id) as Linha | undefined;
    if (!u) throw new ErroRegra("Usuário não encontrado.", 404);
    const papel = b.papel ?? u.papel, ativo = b.ativo === undefined ? u.ativo : b.ativo ? 1 : 0;
    if (!Object.hasOwn(nivel, papel)) throw new ErroRegra("Perfil inválido.");
    const outros = (db.prepare("SELECT count(*) n FROM usuarios WHERE papel = 'admin' AND ativo = 1 AND id <> ?").get(id) as Linha).n;
    if (!outros && (papel !== "admin" || !ativo)) throw new ErroRegra("É preciso manter pelo menos um administrador ativo.", 409);
    let hash = u.senha_hash;
    if (b.senha) { exigirSenhaForte(b.senha); hash = await gerarHash(b.senha); }
    db.prepare("UPDATE usuarios SET papel = ?, ativo = ?, senha_hash = ? WHERE id = ?").run(papel, ativo, hash, id);
    if (!ativo || b.senha || papel !== u.papel) db.prepare("DELETE FROM sessoes WHERE usuario_id = ?").run(id);
    registrar(db, req.usuario.nome, "alteração", "usuarios", id, u.nome, { papel: u.papel, ativo: u.ativo, senha: null }, { papel, ativo, senha: b.senha ? "redefinida" : null });
    return { ok: true };
  });

  // ---- Interface
  const web = path.resolve("dist");
  if (fs.existsSync(web)) {
    await app.register(estatico, { root: web, setHeaders: (r, p) => { r.header("cache-control", /[\\/]assets[\\/]/.test(p) ? "public, max-age=31536000, immutable" : "no-cache"); } });
    app.setNotFoundHandler((req, resp) => (req.url.startsWith("/api/") || req.method !== "GET" ? resp.code(404).send({ erro: "Endereço não encontrado." }) : resp.sendFile("index.html")));
  } else app.setNotFoundHandler((_r, resp) => resp.code(404).send({ erro: "Endereço não encontrado." }));
  return app;
}
