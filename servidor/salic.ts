import { agora, hoje, type Banco, type Linha } from "./banco.ts";
import { ErroRegra, salvar } from "./crud.ts";
import { novidade, registrarConsulta } from "./historico.ts";
import { baixar } from "./rede.ts";

/** Consulta aos dados públicos do SALIC (Lei Rouanet). Só leitura; não exige chave. */
export const API_SALIC = "https://api.salic.cultura.gov.br/api/v1";
export const enderecoProjeto = (pronac: string) => `${API_SALIC}/projetos/${pronac}?format=json`;
type Obter = (url: string) => Promise<unknown>;

export const obterJson: Obter = async (url) => {
  const b = await baixar(url);
  try { return JSON.parse(b.corpo.toString("utf8")); } catch { throw new Error("O SALIC respondeu em formato inesperado."); }
};

export type Captacao = { patrocinador: string; valor: number; data: string | null };
export type ProjetoSalic = {
  pronac: string; nome: string; proponente: string; municipio: string; uf: string; situacao: string; segmento: string;
  valor_aprovado: number | null; valor_captado: number | null; execucao_inicio: string | null; execucao_fim: string | null; objetivos: string; resumo: string; captacoes: Captacao[];
};

const dinheiro = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? Math.round(x * 100) / 100 : null);
const dia = (x: unknown) => (/^\d{4}-\d{2}-\d{2}/.test(String(x ?? "")) ? String(x).slice(0, 10) : null);
const texto = (x: unknown) => String(x ?? "").replace(/\s+/g, " ").trim();

export async function consultarProjeto(pronac: string, obter: Obter = obterJson): Promise<ProjetoSalic> {
  const n = String(pronac).trim();
  if (!/^\d{5,8}$/.test(n)) throw new ErroRegra("O PRONAC deve ter só números.", 422, "pronac");
  const d = (await obter(enderecoProjeto(n))) as Linha;
  if (texto(d?.PRONAC) !== n || !d.nome) throw new Error(`O SALIC não devolveu o PRONAC ${n}.`);
  // Só pessoas jurídicas (CNPJ, 14 dígitos): dados de incentivadores pessoas físicas não são guardados.
  const captacoes = ((d._embedded?.captacoes ?? []) as Linha[]).filter((c) => /^\d{14}$/.test(texto(c.cgccpf))).map((c) => ({ patrocinador: texto(c.nome_doador), valor: dinheiro(c.valor) ?? 0, data: dia(c.data_recibo) }));
  return {
    pronac: n, nome: texto(d.nome), proponente: texto(d.proponente), municipio: texto(d.municipio), uf: texto(d.UF), situacao: texto(d.situacao), segmento: texto(d.segmento),
    valor_aprovado: dinheiro(d.valor_aprovado), valor_captado: dinheiro(d.valor_captado), execucao_inicio: dia(d.data_inicio), execucao_fim: dia(d.data_termino), objetivos: texto(d.objetivos), resumo: texto(d.resumo), captacoes,
  };
}

const comparados = [["valor_aprovado", "Valor aprovado"], ["valor_captado", "Valor captado"], ["execucao_inicio", "Início da execução"], ["execucao_fim", "Fim da execução"]] as const;
export type Comparacao = { campo: string; rotulo: string; radar: unknown; salic: unknown; igual: boolean };

function carregar(db: Banco, id: number): Linha {
  const p = db.prepare("SELECT * FROM projetos WHERE id = ?").get(id) as Linha | undefined;
  if (!p) throw new ErroRegra("Projeto não encontrado.", 404);
  if (p.mecanismo !== "rouanet") throw new ErroRegra("O SALIC só tem projetos da Lei Rouanet.", 409);
  if (!p.pronac) throw new ErroRegra("Informe o PRONAC do projeto para consultar o SALIC.", 422, "pronac");
  return p;
}

/** Consulta o SALIC, guarda o retrato e devolve a comparação. Não altera os dados cadastrados. */
export async function conferirProjeto(db: Banco, id: number, obter: Obter = obterJson): Promise<{ salic: ProjetoSalic; comparacao: Comparacao[]; endereco: string }> {
  const p = carregar(db, id), endereco = enderecoProjeto(p.pronac);
  const log = (ok: boolean, detalhe: string) => registrarConsulta(db, "salic", id, endereco, ok, detalhe);
  let salic: ProjetoSalic;
  try { salic = await consultarProjeto(p.pronac, obter); } catch (e: any) { log(false, e.message); throw e; }
  const comparacao = comparados.map(([campo, rotulo]) => ({ campo, rotulo, radar: p[campo], salic: salic[campo], igual: salic[campo] == null || p[campo] === salic[campo] }));
  const antes = p.salic_retrato ? (JSON.parse(p.salic_retrato) as ProjetoSalic) : null;
  const mudou = antes ? [...comparados, ["situacao", "Situação"] as const].filter(([k]) => antes[k] !== salic[k]).map(([k, r]) => `${r}: ${antes[k] ?? "vazio"} → ${salic[k] ?? "vazio"}`) : [];
  db.prepare("UPDATE projetos SET salic_retrato = ?, salic_consultado_em = ? WHERE id = ?").run(JSON.stringify(salic), agora(), id);
  if (mudou.length) novidade(db, { chave: `salic-${id}-${agora()}`, categoria: "conferencia", titulo: `Mudança no SALIC: ${p.nome}`, detalhe: mudou.join(". "), fonte_url: endereco, link: `/projetos/${id}`, conferir: true, tipoAlerta: "verificacao" });
  log(true, mudou.length ? `Mudança: ${mudou.join(". ")}` : "Consultado");
  return { salic, comparacao, endereco };
}

/** Grava os valores do SALIC no projeto, por decisão de uma pessoa, a partir do último retrato consultado. */
export function aplicarSalic(db: Banco, id: number, usuario: string): Linha {
  const p = carregar(db, id);
  if (!p.salic_retrato) throw new ErroRegra("Consulte o SALIC antes de aplicar os dados.", 409);
  const s = JSON.parse(p.salic_retrato) as ProjetoSalic;
  if (s.pronac !== p.pronac) throw new ErroRegra("O PRONAC mudou depois da consulta. Consulte de novo.", 409);
  const d: Linha = {};
  for (const [k] of comparados) if (s[k] != null) d[k] = s[k];
  if (!p.objetivos && s.objetivos) d.objetivos = s.objetivos;
  const completo = p.situacao !== "em_captacao" || p.captacao_fim;
  if (completo && s.valor_aprovado != null) Object.assign(d, { salic_confirmado_em: hoje(), salic_observacao: `Dados aplicados da API pública do SALIC. Situação no SALIC: ${s.situacao}.` });
  return salvar(db, usuario, "projetos", d, id);
}

export type Patrocinador = { nome: string; total: number; projetos: { pronac: string; nome: string; municipio: string; ano: number | null; valor: number; fonte: string }[] };

/** Descobre empresas que já patrocinaram projetos com um termo no nome. Cada resultado aponta para o registro oficial. */
export async function pesquisarPatrocinadores(termo: string, uf: string, obter: Obter = obterJson, limite = 8): Promise<{ analisados: number; encontrados: number; falhas: number; patrocinadores: Patrocinador[] }> {
  const q = termo.trim();
  if (q.length < 4 || q.length > 80) throw new ErroRegra("Escreva um termo com 4 a 80 letras.", 422);
  if (uf && !/^[A-Z]{2}$/.test(uf)) throw new ErroRegra("UF inválida.", 422);
  let lista: Linha;
  try { lista = (await obter(`${API_SALIC}/projetos?${new URLSearchParams({ nome: q, ...(uf ? { UF: uf } : {}), limit: "100", sort: "ano_projeto:desc", format: "json" })}`)) as Linha; }
  catch (e: any) { if (/404/.test(e.message)) return { analisados: 0, encontrados: 0, falhas: 0, patrocinadores: [] }; throw e; }
  const ano = (p: Linha) => { const a = Number(p.ano_projeto); return a > 80 ? 1900 + a : 2000 + a; };
  const com = ((lista._embedded?.projetos ?? []) as Linha[]).filter((p) => p.valor_captado > 0).sort((a, b) => ano(b) - ano(a));
  const alvo = com.slice(0, limite), mapa = new Map<string, Patrocinador>();
  let falhas = 0, lidos = 0;
  const fila = [...alvo];
  await Promise.all([0, 1, 2, 3].map(async () => {
    // Se o SALIC parou de responder, não insiste projeto a projeto.
    for (let p = fila.shift(); p && (falhas < 4 || falhas <= lidos); p = fila.shift()) {
      try {
        const d = await consultarProjeto(p.PRONAC, obter), soma = new Map<string, Captacao>();
        for (const c of d.captacoes) { const x = soma.get(c.patrocinador); soma.set(c.patrocinador, { ...c, valor: (x?.valor ?? 0) + c.valor, data: [x?.data, c.data].filter(Boolean).sort().at(-1) ?? null }); }
        for (const c of soma.values()) {
          const e = mapa.get(c.patrocinador) ?? { nome: c.patrocinador, total: 0, projetos: [] };
          e.total += c.valor; e.projetos.push({ pronac: d.pronac, nome: d.nome, municipio: `${d.municipio}/${d.uf}`, ano: c.data ? Number(c.data.slice(0, 4)) : null, valor: c.valor, fonte: enderecoProjeto(d.pronac) });
          mapa.set(c.patrocinador, e);
        }
        lidos++;
      } catch { falhas++; }
    }
  }));
  return { analisados: lidos, encontrados: com.length, falhas, patrocinadores: [...mapa.values()].sort((a, b) => b.projetos.length - a.projetos.length || b.total - a.total) };
}
