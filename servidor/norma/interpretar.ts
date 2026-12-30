import { Parser } from "htmlparser2";
import { extractText, getDocumentProxy } from "unpdf";

/** Decodifica HTML respeitando o charset declarado (páginas do Planalto usam windows-1252). */
export function decodificarHtml(b: Buffer, contentType = ""): string {
  const inicio = b.subarray(0, 4096).toString("latin1");
  const cs = (/charset=["']?([\w-]+)/i.exec(contentType) ?? /charset=["']?([\w-]+)/i.exec(inicio))?.[1]?.toLowerCase();
  if (cs) { try { return new TextDecoder(cs === "iso-8859-1" ? "windows-1252" : cs).decode(b); } catch { /* charset desconhecido */ } }
  try { return new TextDecoder("utf-8", { fatal: true }).decode(b); } catch { return new TextDecoder("windows-1252").decode(b); }
}

const blocos = new Set(["p", "div", "br", "li", "tr", "h1", "h2", "h3", "h4", "h5", "h6", "table", "section", "article", "blockquote", "ul", "ol", "dd", "dt"]);
const mudos = new Set(["script", "style", "noscript", "head", "nav", "footer", "header", "svg", "button", "form", "iframe"]);
const vazios = new Set(["br", "img", "hr", "input", "meta", "link", "area", "base", "col", "source", "wbr"]);

/** `titulo` é o último título ou linha antes do link: dá sentido a textos como "Veja aqui o edital". */
export type Link = { href: string; texto: string; titulo: string };

/**
 * Converte HTML em texto. Trechos tachados (<strike>, <s>, <del>) são redações revogadas mantidas
 * pelas páginas oficiais: ficam fora do texto pesquisável para não serem citadas como vigentes.
 * O arquivo original, completo, continua guardado.
 */
export function htmlParaTexto(html: string): { texto: string; links: Link[]; tachados: number } {
  // Em portais como o gov.br, só o miolo interessa: menus e rodapés mudam sem que a norma mude.
  const alvo = /\bid=["']content-core["']/i.test(html) ? "content-core" : /<main[\s>]/i.test(html) ? "main" : null;
  if (alvo) {
    const r = extrair(html, alvo);
    if (r.texto.length >= 500) return r;
  }
  return extrair(html, null);
}

function extrair(html: string, alvo: string | null): { texto: string; links: Link[]; tachados: number } {
  let dentro = alvo ? 0 : 1;
  let saida = "", mudo = 0, tachados = 0;
  const pilha: { nome: string; mudo: boolean; alvo: boolean }[] = [];
  const links: Link[] = [];
  let link: Link | null = null, titulo = "", noTitulo = false;
  const p = new Parser({
    onopentag(nome, at) {
      if (nome === "br") { if (!mudo && dentro) saida += "\n"; return; }
      if (vazios.has(nome)) return;
      const riscado = nome === "strike" || nome === "s" || nome === "del" || /line-through/i.test(at.style ?? "");
      const m = mudos.has(nome) || riscado;
      if (riscado && !mudo) tachados++;
      const eAlvo = alvo !== null && (alvo === "main" ? nome === "main" : at.id === alvo);
      if (eAlvo) dentro++;
      pilha.push({ nome, mudo: m, alvo: eAlvo });
      if (m) mudo++;
      if (blocos.has(nome) && !mudo) saida += "\n";
      if (/^h[1-6]$/.test(nome) && !mudo && dentro) { titulo = ""; noTitulo = true; }
      if (nome === "a" && at.href && dentro) link = { href: at.href, texto: "", titulo: noTitulo ? "" : titulo.trim() || (saida.slice(-600).split("\n").map((l) => l.trim()).filter(Boolean).at(-1) ?? "").slice(-160) };
    },
    ontext(t) {
      if (mudo || !dentro) return;
      const x = t.replace(/[\s\u00a0]+/g, " ");
      saida += x;
      if (link) link.texto += x;
      if (noTitulo) titulo += x;
    },
    onclosetag(nome) {
      if (vazios.has(nome)) return;
      const i = pilha.findLastIndex((e) => e.nome === nome);
      if (i < 0) return;
      for (const e of pilha.splice(i)) { if (e.mudo) mudo--; if (e.alvo) dentro--; }
      if (blocos.has(nome) && !mudo) saida += "\n";
      if (/^h[1-6]$/.test(nome)) noTitulo = false;
      if (nome === "a" && link) { link.texto = link.texto.trim(); links.push(link); link = null; }
    },
  }, { decodeEntities: true });
  p.write(html); p.end();
  const linhas = saida.split("\n").map((l) => l.replace(/ +/g, " ").trim()).filter(Boolean);
  // Rodapé do gov.br e do Diário Oficial: muda a toda hora e não faz parte do ato.
  const fim = linhas.findIndex((l, i) => i > 5 && /^(Serviços recomendados para você|Este conteúdo não substitui o publicado)/.test(l));
  const texto = (fim > 0 ? linhas.slice(0, fim) : linhas).join("\n");
  return { texto, links, tachados };
}

export async function pdfParaTexto(b: Buffer): Promise<string> {
  const pdf = await getDocumentProxy(new Uint8Array(b));
  const { text } = await extractText(pdf, { mergePages: false });
  return (text as string[]).map((t, i) => `[Página ${i + 1}]\n${t}`).join("\n");
}

export async function arquivoParaTexto(b: Buffer, mime: string): Promise<string> {
  if (mime.includes("pdf") || b.subarray(0, 5).toString("latin1") === "%PDF-") return pdfParaTexto(b);
  if (mime.includes("html") || /^\s*(<!doctype|<html)/i.test(b.subarray(0, 300).toString("latin1"))) return htmlParaTexto(decodificarHtml(b, mime)).texto;
  return decodificarHtml(b, mime).replace(/\r\n?/g, "\n");
}

export type Dispositivo = {
  tipo: "artigo" | "paragrafo" | "inciso" | "alinea" | "pagina";
  artigo: string | null; paragrafo: string | null; inciso: string | null; alinea: string | null; estrutura: string; rotulo: string; texto: string;
};
export type Trecho = { artigo: string | null; rotulo: string; estrutura: string; texto: string };

const reArt = /^Art(?:igo)?\s*\.?\s*(\d{1,4}(?:\.\d{3})?)\s*(?:[ºo°ª]\b\.?|[º°ª]\.?)?\s*(?:-\s*([A-Z]{1,2})\b)?\s*[.\-–—:]?\s*/;
const rePar = /^(?:§\s*(\d{1,3})\s*(?:[º°ª]|o\b)?(?:\s*-\s*([A-Z])\b)?|(Par[áa]grafo [úu]nico))\s*[.\-–—:]?\s*/i;
const reInc = /^([IVXLCDM]{1,8})(?:\s*-\s*([A-Z])(?=\s*[-–—]))?\s*[-–—]\s*/;
const reAli = /^([a-z]{1,2})\)\s*/;
const reEst = /^(LIVRO|T[ÍI]TULO|CAP[ÍI]TULO|SE[ÇC][ÃA]O|Se[çc][ãa]o|Subse[çc][ãa]o|SUBSE[ÇC][ÃA]O|ANEXO)\b.{0,160}$/;
const niveis = ["LIVRO", "TITULO", "CAPITULO", "SECAO", "SUBSECAO"];

const quebrar = (texto: string) =>
  // PDFs juntam dispositivos na mesma linha; devolve cada um ao início da sua linha.
  texto.replace(/([.;:])\s+(?=(?:Art\.\s*\d|§\s*\d|Par[áa]grafo [úu]nico\s*[.\-–—:]))/g, "$1\n")
    .replace(/([;:]|;\s*(?:e|ou))\s+(?=[IVXLC]{1,7}\s*[-–—]\s)/g, "$1\n");

/** Separa artigos, parágrafos, incisos e alíneas. Devolve [] quando o documento não é articulado (manuais, cartilhas). */
export function interpretarArticulado(texto: string): Dispositivo[] {
  const saida: Dispositivo[] = [];
  const est: Record<string, string> = {};
  let atual: Dispositivo | null = null, artigo = "", paragrafo: string | null = null, inciso: string | null = null, ultimoArt = 0, esperaNome: string | null = null, noAnexo = false;
  const estrutura = () => [...niveis.map((n) => est[n]), est.ANEXO].filter(Boolean).join(" › ");
  const rot = (a: string, p: string | null, i: string | null, al: string | null) =>
    [noAnexo && est.ANEXO ? est.ANEXO.split(" — ")[0] + ", " : "", `art. ${a}`, p ? (p === "único" ? ", parágrafo único" : `, § ${p}`) : "", i ? `, inciso ${i}` : "", al ? `, alínea ${al}` : ""].join("");
  const novo = (d: Omit<Dispositivo, "estrutura" | "rotulo">) => {
    atual = { ...d, estrutura: estrutura(), rotulo: rot(d.artigo!, d.paragrafo, d.inciso, d.alinea) };
    saida.push(atual);
  };
  for (const linha of quebrar(texto).split("\n").map((l) => l.trim()).filter(Boolean)) {
    if (/^\[Página \d+\]$/.test(linha)) continue;
    let m: RegExpExecArray | null;
    if ((m = reEst.exec(linha)) && !/[;,]$/.test(linha)) {
      const n = m[1].normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
      if (n === "ANEXO") { for (const k of niveis) delete est[k]; est.ANEXO = linha; noAnexo = true; ultimoArt = 0; }
      else { const i = niveis.indexOf(n); for (const k of niveis.slice(i)) delete est[k]; est[n] = linha; }
      esperaNome = n; atual = null; continue;
    }
    if ((m = reArt.exec(linha))) {
      const n = Number(m[1].replace(".", ""));
      // Artigo citado dentro de outro (ex.: alteração de outra lei) não segue a sequência: continua no texto corrente.
      const segue = ultimoArt === 0 ? n <= 3 : n === ultimoArt + 1 || (n === ultimoArt && m[2]) || (n > ultimoArt && n <= ultimoArt + 3);
      if (segue) {
        esperaNome = null; ultimoArt = n; artigo = m[1] + (n < 10 ? "º" : "") + (m[2] ? `-${m[2]}` : ""); paragrafo = inciso = null;
        novo({ tipo: "artigo", artigo, paragrafo, inciso, alinea: null, texto: linha }); continue;
      }
    }
    if (artigo && atual) {
      if ((m = rePar.exec(linha))) {
        paragrafo = m[3] ? "único" : m[1] + (Number(m[1]) < 10 ? "º" : "") + (m[2] ? `-${m[2].toUpperCase()}` : ""); inciso = null;
        novo({ tipo: "paragrafo", artigo, paragrafo, inciso, alinea: null, texto: linha }); continue;
      }
      if ((m = reInc.exec(linha))) {
        inciso = m[1] + (m[2] ? `-${m[2]}` : "");
        novo({ tipo: "inciso", artigo, paragrafo, inciso, alinea: null, texto: linha }); continue;
      }
      if ((m = reAli.exec(linha))) { novo({ tipo: "alinea", artigo, paragrafo, inciso, alinea: m[1], texto: linha }); continue; }
    }
    if (esperaNome) { est[esperaNome] = `${est[esperaNome]} — ${linha}`; esperaNome = null; continue; }
    if (atual) (atual as Dispositivo).texto += (/-$/.test((atual as Dispositivo).texto) ? "" : " ") + linha;
  }
  return saida.filter((d) => d.tipo === "artigo").length >= 2 ? saida : [];
}

/** Agrupa os dispositivos por artigo em trechos de até ~1.800 caracteres para a recuperação. */
export function montarTrechos(disp: Dispositivo[], limite = 1800): Trecho[] {
  const saida: Trecho[] = [];
  let grupo: Dispositivo[] = [], caput = "";
  const fechar = () => {
    if (!grupo.length) return;
    const a = grupo[0], z = grupo.at(-1)!;
    const base = a.rotulo;
    saida.push({
      artigo: a.artigo, estrutura: a.estrutura,
      rotulo: a === z || a.tipo === "artigo" && z.tipo === "artigo" ? base : `${base} a ${z.rotulo.replace(/^.*?art\. [^,]+, /, "")}`,
      texto: (a.tipo === "artigo" ? "" : `[${caput}]\n`) + grupo.map((d) => d.texto).join("\n"),
    });
    grupo = [];
  };
  let tam = 0;
  for (const d of disp) {
    if (d.tipo === "artigo") { fechar(); tam = 0; caput = d.texto.length > 220 ? d.texto.slice(0, 220) + "…" : d.texto; }
    else if (tam + d.texto.length > limite) { fechar(); tam = 0; }
    grupo.push(d); tam += d.texto.length;
  }
  fechar();
  return saida;
}

/** Manuais e páginas sem artigos: um trecho a cada ~1.200 caracteres, com a página quando houver. */
export function trechosLivres(texto: string, alvo = 1200): Trecho[] {
  const saida: Trecho[] = [];
  let pagina: string | null = null, buf = "", n = 0;
  const fechar = () => { if (buf.trim().length > 40) saida.push({ artigo: null, estrutura: "", rotulo: pagina ? `página ${pagina}` : `trecho ${++n}`, texto: buf.trim() }); buf = ""; };
  for (const l of texto.split("\n")) {
    const m = /^\[Página (\d+)\]$/.exec(l.trim());
    if (m) { fechar(); pagina = m[1]; continue; }
    if (l.length > alvo) { // PDF sem quebras de linha
      for (const frase of l.split(/(?<=[.;:!?])\s+/)) { if (buf.length + frase.length > alvo) fechar(); buf += frase + " "; }
      continue;
    }
    if (buf.length + l.length > alvo) fechar();
    buf += l + "\n";
  }
  fechar();
  return saida;
}
