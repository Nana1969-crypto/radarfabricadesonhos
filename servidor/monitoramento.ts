import fs from "node:fs";
import path from "node:path";
import nodemailer from "nodemailer";
import { agora, diasEntre, hoje, somarDias, type Banco, type Linha } from "./banco.ts";
import { config, pastas } from "./config.ts";
import { br, ErroRegra, listar } from "./crud.ts";
import { alertar } from "./historico.ts";
import { verificarNorma } from "./norma/biblioteca.ts";
import { arquivoParaTexto, decodificarHtml, htmlParaTexto } from "./norma/interpretar.ts";
import { conferirProjeto } from "./salic.ts";
import { baixar, type Baixado } from "./rede.ts";
import { normalizar, sha256 } from "./texto.ts";

const palavrasPadrao = ["edital", "editais", "chamada", "chamamento", "selecao", "patrocinio", "inscricoes", "projetos culturais"];

export async function verificarFonte(db: Banco, id: number, obter: (u: string) => Promise<Baixado> = baixar): Promise<string> {
  const f = db.prepare("SELECT * FROM fontes WHERE id = ?").get(id) as Linha | undefined;
  if (!f) throw new ErroRegra("Fonte não encontrada.", 404);
  const fim = (ok: boolean, detalhe: string) => {
    db.prepare("INSERT INTO consultas (alvo, alvo_id, url, em, ok, detalhe) VALUES ('fonte',?,?,?,?,?)").run(id, f.url, agora(), ok ? 1 : 0, detalhe);
    db.prepare("UPDATE fontes SET ultima_consulta = ?, ultimo_resultado = ? WHERE id = ?").run(agora(), ok ? detalhe : `Falha: ${detalhe}`, id);
    return detalhe;
  };
  try {
    const b = await obter(f.url);
    if (f.tipo === "portal") {
      const { links } = htmlParaTexto(decodificarHtml(b.corpo, b.mime));
      const chaves = (f.palavras_chave ? String(f.palavras_chave).split(",") : palavrasPadrao).map((x) => normalizar(x)).filter(Boolean);
      let novos = 0, vistos = 0;
      for (const l of links) {
        const t = normalizar(l.texto);
        if (l.texto.length < 12 || !chaves.some((k) => t.includes(k))) continue;
        let u: URL; try { u = new URL(l.href, b.urlFinal); } catch { continue; }
        if (!u.protocol.startsWith("http")) continue;
        u.hash = ""; vistos++;
        novos += db.prepare("INSERT OR IGNORE INTO achados (titulo, url, origem, criado_em) VALUES (?,?,?,?)").run(l.texto.slice(0, 300), u.href, f.nome, agora()).changes;
      }
      if (novos) alertar(db, { chave: `fonte-${id}-${agora()}`, tipo: "novo_edital", titulo: `${novos} link(s) novo(s) em ${f.nome}`, mensagem: "Confira na triagem se são oportunidades de interesse.", link: "/monitoramento" });
      if (!vistos) return fim(false, "A página abriu, mas nenhum link corresponde às palavras-chave. O portal pode montar a lista por JavaScript.");
      return fim(true, novos ? `${novos} link(s) novo(s) para triagem` : "Sem novidades");
    }
    const texto = await arquivoParaTexto(b.corpo, b.mime);
    if (normalizar(texto).length < 80) return fim(false, "A página não tem texto legível (pode depender de JavaScript).");
    const h = sha256(normalizar(texto));
    if (f.hash === h) return fim(true, "Sem alteração");
    db.prepare("UPDATE fontes SET hash = ?, texto = ? WHERE id = ?").run(h, texto, id);
    if (!f.hash) return fim(true, "Primeira leitura registrada");
    const antes = new Set(String(f.texto).split("\n").map(normalizar));
    const novas = texto.split("\n").filter((l) => l.length > 15 && !antes.has(normalizar(l))).slice(0, 4).join(" … ").slice(0, 500);
    alertar(db, { chave: `fonte-${id}-${h}`, tipo: "regulamento", titulo: `Página alterada: ${f.nome}`, mensagem: novas || "O conteúdo mudou.", link: f.edital_id ? `/editais/${f.edital_id}` : f.empresa_id ? `/empresas/${f.empresa_id}` : "/monitoramento" });
    return fim(true, "Alteração detectada");
  } catch (e: any) { fim(false, e.message); throw e; }
}

/** Alertas que dependem só do calendário. */
export function verificarPrazos(db: Banco, dia = hoje()): string {
  let n = 0;
  const a = (x: Parameters<typeof alertar>[1]) => { if (alertar(db, x)) n++; };
  for (const e of listar(db, "editais")) {
    const link = `/editais/${e.id}`;
    if (e.dias_restantes != null) {
      const marco = [1, 3, 7, 15].find((m) => e.dias_restantes <= m);
      if (marco) a({ chave: `prazo-${e.id}-${e.data_encerramento}-${marco}`, tipo: "prazo", titulo: `${e.dias_restantes === 0 ? "Encerra hoje" : `Encerra em ${e.dias_restantes} dia(s)`}: ${e.nome}`, mensagem: `Inscrições até ${br(e.data_encerramento)}.${e.confianca !== "confirmado_oficial" ? " Prazo ainda não confirmado na fonte oficial." : ""}`, link });
    }
    if (e.data_encerramento && e.data_encerramento < dia && diasEntre(e.data_encerramento, dia) <= 3) a({ chave: `encerrou-${e.id}-${e.data_encerramento}`, tipo: "encerramento", titulo: `Inscrições encerradas: ${e.nome}`, mensagem: `Encerrou em ${br(e.data_encerramento)}.`, link });
    if (e.data_abertura && e.data_abertura <= dia && diasEntre(e.data_abertura, dia) <= 3) a({ chave: `abriu-${e.id}-${e.data_abertura}`, tipo: "novo_edital", titulo: `Abertura prevista chegou: ${e.nome}`, mensagem: "Confirme na página oficial se as inscrições abriram.", link });
    if (e.verificacao_vencida && ["aberto", "continuo", "a_confirmar", "futuro"].includes(e.situacao)) a({ chave: `reverificar-${e.id}-${e.ultima_verificacao}`, tipo: "verificacao", titulo: `Informação sem verificação recente: ${e.nome}`, mensagem: `Última verificação: ${br(e.ultima_verificacao)}.`, link });
  }
  for (const c of listar(db, "relacionamentos"))
    if (c.data_acompanhamento && c.data_acompanhamento <= dia && !["recusada", "patrocinio_formalizado"].includes(c.status))
      a({ chave: `contato-${c.id}-${c.data_acompanhamento}`, tipo: "acompanhamento", titulo: `Acompanhar contato: ${c.empresa}`, mensagem: c.proxima_acao || "Sem próxima ação definida.", link: `/contatos/${c.id}` });
  for (const p of listar(db, "projetos"))
    if (!p.captacao_encerrada && p.dias_captacao != null && p.dias_captacao >= 0) {
      const m = [15, 30, 60, 90].find((x) => p.dias_captacao <= x);
      if (m) a({ chave: `captacao-${p.id}-${p.captacao_fim}-${m}`, tipo: "prazo", titulo: `Prazo de captação termina em ${p.dias_captacao} dia(s)`, mensagem: `${p.nome}: até ${br(p.captacao_fim)}.`, link: `/projetos/${p.id}` });
    }
  for (const ev of db.prepare("SELECT * FROM eventos WHERE data BETWEEN ? AND ?").all(dia, somarDias(dia, 7)) as Linha[])
    a({ chave: `evento-${ev.id}-${ev.data}`, tipo: "agenda", titulo: `${br(ev.data)}: ${ev.titulo}`, mensagem: ev.estimativa ? "Data estimada, sem confirmação oficial." : "Data registrada no calendário.", link: "/calendario" });
  return `${n} alerta(s) novo(s)`;
}

const emSerie = async (ids: number[], f: (id: number) => Promise<unknown>) => {
  let ok = 0, falhas = 0;
  for (const id of ids) { try { await f(id); ok++; } catch { falhas++; } }
  return { ok, falhas };
};

export async function fazerBackup(db: Banco): Promise<string> {
  const nome = agora().replace(/[:.]/g, "-");
  const destino = path.join(pastas.backups, nome);
  fs.mkdirSync(destino, { recursive: true, mode: 0o700 });
  await db.backup(path.join(destino, "radar.db"));
  fs.cpSync(pastas.documentos, path.join(destino, "documentos"), { recursive: true });
  const todos = fs.readdirSync(pastas.backups).filter((x) => /^\d{4}-\d{2}-\d{2}T/.test(x)).sort();
  for (const v of todos.slice(0, Math.max(0, todos.length - config.backupsMantidos))) fs.rmSync(path.join(pastas.backups, v), { recursive: true });
  return `Cópia salva em backups/${nome}`;
}

export async function enviarAlertas(db: Banco): Promise<string> {
  if (!config.smtp) return "E-mail não configurado";
  const l = db.prepare("SELECT * FROM alertas WHERE enviado_email = 0 AND lido = 0 ORDER BY id LIMIT 50").all() as Linha[];
  if (!l.length) return "Nenhum alerta novo";
  const s = config.smtp;
  await nodemailer.createTransport({ host: s.host, port: s.port, secure: s.port === 465, auth: s.usuario ? { user: s.usuario, pass: s.senha } : undefined })
    .sendMail({ from: s.remetente, to: s.destinatarios, subject: `Radar Fábrica de Sonhos: ${l.length} alerta(s)`, text: l.map((x) => `• ${x.titulo}\n  ${x.mensagem}`).join("\n\n") });
  db.prepare(`UPDATE alertas SET enviado_email = 1 WHERE id IN (${l.map(() => "?").join(",")})`).run(...l.map((x) => x.id));
  return `${l.length} alerta(s) enviados`;
}

export const rotinas: Record<string, { nome: string; dias: number; executar: (db: Banco) => Promise<string> }> = {
  prazos: { nome: "Verificar prazos e acompanhamentos", dias: 1, executar: async (db) => verificarPrazos(db) },
  fontes: { nome: "Consultar páginas e portais monitorados", dias: 1, executar: async (db) => {
    const ids = (db.prepare("SELECT id FROM fontes WHERE ativa = 1").all() as Linha[]).map((x) => x.id);
    const r = await emSerie(ids, (id) => verificarFonte(db, id));
    if (ids.length && !r.ok) throw new Error(`Nenhuma das ${ids.length} fontes pôde ser consultada.`);
    return `${r.ok} fonte(s) consultadas, ${r.falhas} com falha`;
  } },
  normas: { nome: "Verificar alterações nas normas", dias: 7, executar: async (db) => {
    const ids = (db.prepare("SELECT id FROM normas WHERE vigencia <> 'revogada'").all() as Linha[]).map((x) => x.id);
    const r = await emSerie(ids, (id) => verificarNorma(db, id));
    if (ids.length && !r.ok) throw new Error(`Nenhuma das ${ids.length} normas pôde ser consultada.`);
    return `${r.ok} norma(s) consultadas, ${r.falhas} com falha`;
  } },
  salic: { nome: "Conferir projetos no SALIC", dias: 1, executar: async (db) => {
    const ids = (db.prepare("SELECT id FROM projetos WHERE mecanismo = 'rouanet' AND pronac IS NOT NULL AND situacao <> 'encerrado'").all() as Linha[]).map((x) => x.id);
    const r = await emSerie(ids, (id) => conferirProjeto(db, id));
    if (ids.length && !r.ok) throw new Error("O SALIC não respondeu.");
    return `${r.ok} projeto(s) consultados, ${r.falhas} com falha`;
  } },
  backup: { nome: "Cópia de segurança", dias: 1, executar: fazerBackup },
  email: { nome: "Enviar alertas por e-mail", dias: 1, executar: enviarAlertas },
};

const emAndamento = new Set<string>();
export async function executarRotina(db: Banco, chave: string): Promise<{ ok: boolean; resumo: string }> {
  const r = rotinas[chave];
  if (!r) throw new ErroRegra("Rotina desconhecida.", 404);
  if (emAndamento.has(chave)) throw new ErroRegra("Esta rotina já está em andamento.", 409);
  emAndamento.add(chave);
  const id = db.prepare("INSERT INTO execucoes (rotina, inicio) VALUES (?, ?)").run(chave, agora()).lastInsertRowid;
  let ok = true, resumo: string;
  try { resumo = await r.executar(db); } catch (e: any) { ok = false; resumo = e.message; }
  finally { emAndamento.delete(chave); }
  db.prepare("UPDATE execucoes SET fim = ?, ok = ?, resumo = ? WHERE id = ?").run(agora(), ok ? 1 : 0, resumo, id);
  return { ok, resumo };
}

/** Rotina devida: nunca deu certo, ou o último sucesso tem N dias. Após falha, espera 3 horas. */
export function rotinaDevida(db: Banco, chave: string, t = new Date()): boolean {
  const u = db.prepare("SELECT inicio FROM execucoes WHERE rotina = ? AND ok = 1 ORDER BY id DESC LIMIT 1").get(chave) as Linha | undefined;
  const f = db.prepare("SELECT inicio FROM execucoes WHERE rotina = ? AND ok = 0 ORDER BY id DESC LIMIT 1").get(chave) as Linha | undefined;
  if (f && t.getTime() - Date.parse(f.inicio) < 3 * 3_600_000) return false;
  return !u || diasEntre(hoje(new Date(u.inicio)), hoje(t)) >= rotinas[chave].dias;
}

export function iniciarAgendador(db: Banco) {
  let rodando = false;
  const tick = async () => {
    if (rodando) return;
    rodando = true;
    try { for (const k of Object.keys(rotinas)) if (rotinaDevida(db, k) && !emAndamento.has(k)) await executarRotina(db, k); }
    catch (e) { console.error("Agendador:", e); }
    finally { rodando = false; }
  };
  setTimeout(tick, 15_000).unref();
  return setInterval(tick, 10 * 60_000).unref();
}
