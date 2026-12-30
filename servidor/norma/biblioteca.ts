import fs from "node:fs";
import path from "node:path";
import { agora, hoje, type Banco, type Linha } from "../banco.ts";
import { pastas } from "../config.ts";
import { ErroRegra } from "../crud.ts";
import { alertar, novidade, registrar, registrarConsulta } from "../historico.ts";
import { baixar, type Baixado } from "../rede.ts";
import { normalizar, radicais, sha256 } from "../texto.ts";
import { compararVersoes } from "./comparar.ts";
import { arquivoParaTexto, interpretarArticulado, montarTrechos, trechosLivres } from "./interpretar.ts";

export type ResultadoVersao = { situacao: "inalterada" | "primeira" | "pendente"; versaoId: number; mudancas?: number };

/**
 * Registra um arquivo como versão de uma norma. A primeira versão entra em uso (com vigência ainda "não verificada");
 * as seguintes ficam pendentes até uma pessoa validar.
 */
export async function registrarVersao(db: Banco, normaId: number, arq: { corpo: Buffer; mime: string; nome: string; origem: string }, usuario = "sistema"): Promise<ResultadoVersao> {
  const norma = db.prepare("SELECT * FROM normas WHERE id = ?").get(normaId) as Linha | undefined;
  if (!norma) throw new ErroRegra("Norma não encontrada.", 404);
  const texto = await arquivoParaTexto(arq.corpo, arq.mime);
  if (normalizar(texto).length < 400) throw new ErroRegra("O arquivo não tem texto legível suficiente. Se for um PDF digitalizado, use uma versão com texto pesquisável.");
  if (/É necessário autenticar para visualizar|Conteúdo Restrito\n/.test(texto.slice(0, 3000))) throw new ErroRegra("O endereço leva a uma página que exige acesso, e não ao documento. Corrija o link oficial ou envie o arquivo.");
  // Índices e notícias não podem entrar na biblioteca como se fossem o texto da norma.
  if (["lei", "lei_complementar", "decreto", "instrucao_normativa", "portaria", "resolucao"].includes(norma.tipo) && !interpretarArticulado(texto).length)
    throw new ErroRegra("Não foi encontrado nenhum artigo neste documento. O endereço parece ser de um índice ou notícia, e não do texto da norma. Corrija o link oficial ou envie o arquivo.");
  // Marcadores de página não fazem parte do conteúdo.
  const hashTexto = sha256(normalizar(texto.replace(/^\[Página \d+\]$/gm, "")));
  const anteriores = db.prepare("SELECT * FROM norma_versoes WHERE norma_id = ? ORDER BY numero DESC").all(normaId) as Linha[];
  const atual = anteriores.find((v) => v.estado === "atual");
  const igual = anteriores.find((v) => v.hash_texto === hashTexto && v.estado !== "substituida");
  if (igual) return { situacao: "inalterada", versaoId: igual.id };

  const pdf = arq.mime.includes("pdf") || arq.corpo.subarray(0, 5).toString("latin1") === "%PDF-";
  const numero = (anteriores[0]?.numero ?? 0) + 1;
  const dir = path.join(pastas.documentos, String(normaId));
  fs.mkdirSync(dir, { recursive: true });
  const arquivo = path.join(String(normaId), `v${numero}-${sha256(arq.corpo).slice(0, 12)}.${pdf ? "pdf" : arq.mime.includes("html") ? "html" : "txt"}`);
  fs.writeFileSync(path.join(pastas.documentos, arquivo), arq.corpo);

  const mudancas = atual ? compararVersoes(atual.texto, texto) : [];
  const nota = atual && texto.length < atual.texto.length * 0.6 ? "Atenção: o texto novo é bem menor que o atual. Confira se a página foi coletada por inteiro." : null;
  const versaoId = db.transaction(() => {
    if (atual) db.prepare("UPDATE norma_versoes SET estado = 'substituida', nota = 'Superada por coleta mais recente antes da validação.' WHERE norma_id = ? AND estado = 'pendente'").run(normaId);
    const id = Number(db.prepare(`INSERT INTO norma_versoes (norma_id, numero, estado, origem, arquivo, arquivo_nome, tipo_mime, hash_arquivo, hash_texto, texto, coletada_em, nota) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(normaId, numero, atual ? "pendente" : "atual", arq.origem, arquivo, arq.nome, pdf ? "application/pdf" : arq.mime, sha256(arq.corpo), hashTexto, texto, agora(), nota).lastInsertRowid);
    indexar(db, id, texto, norma.tipo);
    registrar(db, usuario, atual ? "nova versão coletada" : "primeira versão coletada", "normas", normaId, norma.nome, null, { versao: numero, origem: arq.origem, dispositivos_modificados: mudancas.length });
    if (atual) novidade(db, { chave: `norma-${normaId}-v${numero}`, categoria: "norma", titulo: `Possível alteração: ${norma.apelido || norma.nome}`, detalhe: `${mudancas.length} dispositivo(s) com diferença${mudancas.length ? `: ${mudancas.slice(0, 5).map((m) => m.rotulo).join(", ")}` : ""}. A versão atual continua em uso até a validação.`, fonte_url: arq.origem.startsWith("http") ? arq.origem : norma.link_oficial, link: `/biblioteca/${normaId}`, conferir: true, tipoAlerta: false });
    if (atual) alertar(db, { chave: `norma-${normaId}-v${numero}`, tipo: "norma", titulo: `Possível alteração: ${norma.apelido || norma.nome}`, mensagem: `${mudancas.length} dispositivo(s) com diferença. A versão atual continua em uso até a validação.`, link: `/biblioteca/${normaId}` });
    return id;
  })();
  return { situacao: atual ? "pendente" : "primeira", versaoId, mudancas: mudancas.length };
}

function indexar(db: Banco, versaoId: number, texto: string, tipo: string) {
  // Manuais transcrevem artigos de leis: citá-los como "art. 3º do Manual" atribuiria à norma errada.
  const disp = ["manual", "orientacao"].includes(tipo) ? [] : interpretarArticulado(texto);
  const insD = db.prepare("INSERT INTO dispositivos (versao_id, ordem, tipo, artigo, paragrafo, inciso, alinea, estrutura, rotulo, texto) VALUES (?,?,?,?,?,?,?,?,?,?)");
  disp.forEach((d, i) => insD.run(versaoId, i, d.tipo, d.artigo, d.paragrafo, d.inciso, d.alinea, d.estrutura, d.rotulo, d.texto));
  const insT = db.prepare("INSERT INTO trechos (versao_id, ordem, artigo, rotulo, estrutura, texto, radicais) VALUES (?,?,?,?,?,?,?)");
  (disp.length ? montarTrechos(disp) : trechosLivres(texto)).forEach((t, i) => insT.run(versaoId, i, t.artigo, t.rotulo, t.estrutura, t.texto, radicais(`${t.estrutura} ${t.texto}`).join(" ")));
}

export function decidirVersao(db: Banco, versaoId: number, aprovar: boolean, usuario: { id: number; nome: string }, nota?: string) {
  db.transaction(() => {
    const v = db.prepare("SELECT v.*, n.nome FROM norma_versoes v JOIN normas n ON n.id = v.norma_id WHERE v.id = ?").get(versaoId) as Linha | undefined;
    if (!v) throw new ErroRegra("Versão não encontrada.", 404);
    if (v.estado !== "pendente") throw new ErroRegra("Esta versão já foi analisada.", 409);
    if (aprovar) db.prepare("UPDATE norma_versoes SET estado = 'substituida' WHERE norma_id = ? AND estado = 'atual'").run(v.norma_id);
    db.prepare("UPDATE norma_versoes SET estado = ?, validada_em = ?, validada_por = ?, nota = COALESCE(?, nota) WHERE id = ?").run(aprovar ? "atual" : "rejeitada", agora(), usuario.id, nota || null, versaoId);
    // Texto novo aprovado não prova vigência: a conferência volta a ser exigida.
    if (aprovar) db.prepare("UPDATE normas SET vigencia = 'nao_verificada', vigencia_verificada_em = NULL, atualizado_em = ? WHERE id = ?").run(agora(), v.norma_id);
    registrar(db, usuario.nome, aprovar ? "versão validada" : "versão rejeitada", "normas", v.norma_id, v.nome, null, { versao: v.numero, nota: nota || null });
  })();
}

export async function verificarNorma(db: Banco, normaId: number, usuario = "sistema", obter: (u: string) => Promise<Baixado> = baixar): Promise<ResultadoVersao> {
  const n = db.prepare("SELECT * FROM normas WHERE id = ?").get(normaId) as Linha | undefined;
  if (!n) throw new ErroRegra("Norma não encontrada.", 404);
  const log = (ok: boolean, detalhe: string) => registrarConsulta(db, "norma", normaId, n.link_oficial, ok, detalhe);
  try {
    const b = await obter(n.link_oficial);
    const r = await registrarVersao(db, normaId, { ...b, nome: decodeURIComponent(new URL(b.urlFinal).pathname.split("/").pop() || "documento"), origem: b.urlFinal }, usuario);
    db.prepare("UPDATE normas SET ultima_verificacao = ? WHERE id = ?").run(hoje(), normaId);
    log(true, { inalterada: "Sem alteração", primeira: "Primeira versão armazenada", pendente: "Alteração detectada, aguardando validação" }[r.situacao]);
    return r;
  } catch (e: any) { log(false, e.message); throw e; }
}
