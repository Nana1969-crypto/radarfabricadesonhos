import fs from "node:fs";
import path from "node:path";
import nodemailer from "nodemailer";
import { agora, diasEntre, hoje, somarDias, type Banco, type Linha } from "./banco.ts";
import { config, pastas } from "./config.ts";
import { br, ErroRegra, listar } from "./crud.ts";
import { registrarAchado } from "./achados.ts";
import { linhasRelevantes } from "./datas.ts";
import { alertar, novidade, registrarConsulta } from "./historico.ts";
import { arquivoParaTexto, decodificarHtml, htmlParaTexto, type Link } from "./norma/interpretar.ts";
import { obterJson, pesquisarPatrocinadores } from "./salic.ts";
import { baixar, type Baixado } from "./rede.ts";
import { normalizar, sha256 } from "./texto.ts";

const palavrasPadrao = ["edital", "editais", "chamada", "chamamento", "selecao", "patrocinio", "inscricoes", "projetos culturais"];
const LIMITE_NOVIDADES = 15;
/** "Veja aqui o edital" não diz de qual edital se trata: usa o título da seção. */
const vago = /^(veja|leia|confira|acesse|clique|baixe|link|integra|errata|edital( completo)?$|aqui)/;
const tituloDoLink = (l: Link) => (vago.test(normalizar(l.texto)) && l.titulo ? `${l.titulo}: ${l.texto}` : l.texto);
type ObterPagina = (u: string) => Promise<Baixado>;

export async function verificarFonte(db: Banco, id: number, obter: ObterPagina = baixar, obterSalic: (u: string) => Promise<unknown> = obterJson): Promise<string> {
  const f = db.prepare("SELECT * FROM fontes WHERE id = ?").get(id) as Linha | undefined;
  if (!f) throw new ErroRegra("Fonte não encontrada.", 404);
  const fim = (ok: boolean, detalhe: string) => {
    registrarConsulta(db, "fonte", id, f.url, ok, detalhe);
    db.prepare("UPDATE fontes SET ultima_consulta = ?, ultimo_resultado = ?, primeira_leitura = CASE WHEN ? THEN COALESCE(primeira_leitura, ?) ELSE primeira_leitura END WHERE id = ?").run(agora(), ok ? detalhe : `Falha: ${detalhe}`, ok ? 1 : 0, agora(), id);
    // Uma falha isolada é comum; três seguidas indicam que o monitoramento desta fonte parou.
    if (!ok) {
      const seg = db.prepare("SELECT id, ok FROM consultas WHERE alvo = 'fonte' AND alvo_id = ? ORDER BY id DESC LIMIT 4").all(id) as Linha[];
      if (seg.filter((x) => !x.ok).length === 3 && seg.slice(0, 3).every((x) => !x.ok)) novidade(db, { chave: `fonte-parada-${id}-${seg[2].id}`, categoria: "conferencia", titulo: `Fonte sem acesso: ${f.nome}`, detalhe: `Três consultas seguidas falharam. ${detalhe} Confira manualmente.`, fonte_url: f.url, link: "/monitoramento", conferir: true, tipoAlerta: "verificacao" });
    }
    return detalhe;
  };
  const anunciar = (novos: { id: number; titulo: string; url: string; detalhe?: string }[], categoria: "oportunidade" | "norma" | "empresa") => {
    for (const x of novos.slice(0, LIMITE_NOVIDADES)) novidade(db, { chave: `achado-${x.id}`, categoria, titulo: x.titulo, detalhe: x.detalhe ?? `Link novo em ${f.nome}. Confira se interessa.`, fonte_url: x.url, link: "/monitoramento", conferir: true, tipoAlerta: false });
    if (novos.length > LIMITE_NOVIDADES) novidade(db, { chave: `achados-${id}-${novos[0].id}`, categoria, titulo: `Mais ${novos.length - LIMITE_NOVIDADES} item(ns) em ${f.nome}`, detalhe: "Todos estão na triagem.", fonte_url: f.url, link: "/monitoramento", conferir: true, tipoAlerta: false });
    if (novos.length) alertar(db, { chave: `fonte-${id}-${novos[0].id}`, tipo: { oportunidade: "novo_edital", norma: "norma", empresa: "empresa" }[categoria], titulo: `${novos.length} ${{ oportunidade: "link(s) novo(s)", norma: "ato(s) novo(s)", empresa: "empresa(s) nova(s)" }[categoria]} em ${f.nome}`, mensagem: novos.slice(0, 3).map((x) => x.titulo).join("; "), link: "/monitoramento" });
  };
  try {
    if (f.tipo === "salic") {
      const q = new URL(f.url).searchParams, r = await pesquisarPatrocinadores(q.get("nome") ?? "", (q.get("UF") ?? "").toUpperCase(), obterSalic, 12);
      if (r.falhas && !r.analisados) return fim(false, "O SALIC não respondeu às consultas de projetos.");
      const novos = [];
      for (const p of r.patrocinadores) {
        const url = `${p.projetos[0].fonte}#${encodeURIComponent(normalizar(p.nome).replace(/ /g, "-"))}`, resumo = p.projetos.map((x) => `${x.nome}: R$ ${x.valor.toLocaleString("pt-BR")}`).join("; ");
        const a = registrarAchado(db, { tipo: "empresa", titulo: p.nome, url, origem: f.nome, resumo, dados: p });
        if (a) novos.push({ id: a, titulo: p.nome, url, detalhe: `Patrocínio registrado no SALIC. ${resumo}. Isso não significa que receba propostas.` });
      }
      anunciar(novos, "empresa");
      return fim(true, `${r.analisados} projeto(s) analisado(s), ${novos.length} empresa(s) nova(s)`);
    }
    const b = await obter(f.url);
    if (f.tipo === "portal") {
      const { links } = htmlParaTexto(decodificarHtml(b.corpo, b.mime));
      const chaves = (f.palavras_chave ? String(f.palavras_chave).split(",") : palavrasPadrao).map((x) => normalizar(x)).filter(Boolean);
      const norma = f.grupo === "normas", novos = [];
      let vistos = 0, antigos = 0;
      for (const l of links) {
        const t = normalizar(l.texto);
        if (l.texto.length < 12 || !chaves.some((k) => t.includes(k))) continue;
        let u: URL; try { u = new URL(l.href, b.urlFinal); } catch { continue; }
        if (!u.protocol.startsWith("http")) continue;
        u.hash = ""; vistos++;
        // Na primeira leitura de um índice de normas, os atos listados são o acervo existente, não novidade.
        const titulo = tituloDoLink(l), anos = titulo.match(/\b20\d{2}\b/g);
        // Editais que só citam anos passados ficam registrados, mas não são anunciados como oportunidade.
        const antigo = !norma && Boolean(anos) && Math.max(...anos!.map(Number)) < Number(hoje().slice(0, 4));
        const a = registrarAchado(db, { tipo: norma ? "norma" : "edital", titulo, url: u.href, origem: f.nome, base: antigo || (norma && !f.primeira_leitura) });
        if (a && antigo) antigos++;
        else if (a) novos.push({ id: a, titulo, url: u.href });
      }
      if (!vistos) return fim(false, "A página abriu, mas nenhum link corresponde às palavras-chave. O portal pode montar a lista por JavaScript.");
      if (norma && !f.primeira_leitura) return fim(true, `Primeira leitura: ${novos.length} ato(s) já publicados registrados como base`);
      anunciar(novos, norma ? "norma" : "oportunidade");
      return fim(true, `${novos.length ? `${novos.length} link(s) novo(s) para triagem` : "Sem novidades"}${antigos ? `; ${antigos} de anos anteriores, fora da triagem` : ""}`);
    }
    const texto = await arquivoParaTexto(b.corpo, b.mime);
    if (normalizar(texto).length < 80) return fim(false, "A página não tem texto legível (pode depender de JavaScript).");
    const h = sha256(normalizar(texto));
    if (f.hash === h) return fim(true, "Sem alteração");
    db.prepare("UPDATE fontes SET hash = ?, texto = ? WHERE id = ?").run(h, texto, id);
    if (!f.hash) return fim(true, "Primeira leitura registrada");
    const novas = linhasRelevantes(String(f.texto), texto).join(" … ").slice(0, 500);
    if (!novas) return fim(true, "Mudança sem relação com inscrições ou patrocínio");
    novidade(db, { chave: `fonte-${id}-${h}`, categoria: "conferencia", titulo: `Página alterada: ${f.nome}`, detalhe: novas, fonte_url: f.url, link: f.edital_id ? `/editais/${f.edital_id}` : f.empresa_id ? `/empresas/${f.empresa_id}` : "/monitoramento", conferir: true, tipoAlerta: "regulamento" });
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
    // Transições desde a última atualização. Na primeira vez só se registra a situação de partida.
    if (e.situacao_vista !== e.situacao) {
      const n = { fonte_url: e.link_oficial ?? e.regulamento ?? e.fonte_url, link, tipoAlerta: false as const }, k = `${e.id}-${e.situacao}-${dia}`;
      if (e.situacao_vista && ["aberto", "continuo"].includes(e.situacao)) novidade(db, { ...n, chave: `abriu-${k}`, categoria: "abertura", titulo: e.nome, detalhe: e.data_encerramento ? `Inscrições até ${br(e.data_encerramento)}.` : "Fluxo contínuo." });
      if (e.situacao_vista && e.situacao === "encerrado") novidade(db, { ...n, chave: `encerrou-${k}`, categoria: "encerramento", titulo: e.nome, detalhe: `Encerrou em ${br(e.data_encerramento)}.` });
      if (e.situacao_vista === "futuro" && e.situacao === "a_confirmar") novidade(db, { ...n, chave: `confirmar-${k}`, categoria: "conferencia", titulo: `Abertura prevista chegou: ${e.nome}`, detalhe: "Confirme na página oficial se as inscrições abriram.", conferir: true });
      db.prepare("UPDATE editais SET situacao_vista = ? WHERE id = ?").run(e.situacao, e.id);
    }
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
    .sendMail({ from: s.remetente, to: s.destinatarios, subject: `Radar Fábrica de Sonhos: ${l.length} alerta(s)`, text: l.map((x) => `• ${x.titulo}\n  ${x.mensagem}${config.urlPublica && x.link ? `\n  ${config.urlPublica}${x.link}` : ""}`).join("\n\n") });
  db.prepare(`UPDATE alertas SET enviado_email = 1 WHERE id IN (${l.map(() => "?").join(",")})`).run(...l.map((x) => x.id));
  return `${l.length} alerta(s) enviados`;
}
