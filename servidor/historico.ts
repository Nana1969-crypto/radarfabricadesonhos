import { AsyncLocalStorage } from "node:async_hooks";
import { agora, type Banco, type Linha } from "./banco.ts";
import { entidades } from "./entidades.ts";

const ignorar = new Set(["criado_em", "atualizado_em"]);

export function registrar(db: Banco, usuario: string, acao: string, entidade: string, id: number | null, titulo: string, antes?: Linha | null, depois?: Linha | null) {
  const pessoais = new Set((entidades[entidade]?.campos ?? []).filter((x) => x.pessoal).map((x) => x.nome));
  const mudancas: Record<string, { de: unknown; para: unknown }> = {};
  for (const k of new Set([...Object.keys(antes ?? {}), ...Object.keys(depois ?? {})])) {
    if (ignorar.has(k) || k === "id") continue;
    const de = antes?.[k] ?? null, para = depois?.[k] ?? null;
    if (de === para) continue;
    mudancas[k] = pessoais.has(k) ? { de: de == null ? null : "[dado pessoal]", para: para == null ? null : "[dado pessoal]" } : { de, para };
  }
  if (acao === "alteração" && !Object.keys(mudancas).length) return;
  db.prepare("INSERT INTO historico (em, usuario, acao, entidade, entidade_id, titulo, mudancas) VALUES (?,?,?,?,?,?,?)").run(
    agora(), usuario, acao, entidade, id, titulo.slice(0, 200), JSON.stringify(mudancas));
}

export function alertar(db: Banco, a: { chave: string; tipo: string; titulo: string; mensagem: string; link?: string }): boolean {
  return db.prepare("INSERT OR IGNORE INTO alertas (chave, tipo, titulo, mensagem, link, criado_em) VALUES (?,?,?,?,?,?)").run(
    a.chave, a.tipo, a.titulo, a.mensagem, a.link ?? null, agora()).changes > 0;
}

/** Atualização em curso. Tudo o que é consultado ou descoberto dentro dela fica ligado a ela. */
export const emAtualizacao = new AsyncLocalStorage<number>();

export function registrarConsulta(db: Banco, alvo: string, alvoId: number | null, url: string, ok: boolean, detalhe: string) {
  db.prepare("INSERT INTO consultas (alvo, alvo_id, url, em, ok, detalhe, atualizacao_id) VALUES (?,?,?,?,?,?,?)").run(alvo, alvoId, url, agora(), ok ? 1 : 0, detalhe, emAtualizacao.getStore() ?? null);
}

export type Novidade = {
  chave: string; categoria: "oportunidade" | "abertura" | "encerramento" | "prazo" | "empresa" | "canal" | "norma" | "conferencia";
  titulo: string; detalhe?: string; fonte_url?: string | null; link?: string; conferir?: boolean; sugestao?: Linha; tipoAlerta?: string | false;
};
/** Registra uma novidade uma única vez e avisa a equipe. `tipoAlerta: false` quando outro alerta já cobre o assunto. */
export function novidade(db: Banco, n: Novidade): boolean {
  const novo = db.prepare("INSERT OR IGNORE INTO novidades (chave, atualizacao_id, categoria, titulo, detalhe, fonte_url, link, conferir, sugestao, em) VALUES (?,?,?,?,?,?,?,?,?,?)")
    .run(n.chave, emAtualizacao.getStore() ?? null, n.categoria, n.titulo.slice(0, 300), n.detalhe?.slice(0, 1000) ?? null, n.fonte_url ?? null, n.link ?? null, n.conferir ? 1 : 0, n.sugestao ? JSON.stringify(n.sugestao) : null, agora()).changes > 0;
  if (novo && n.tipoAlerta !== false) alertar(db, { chave: `nov-${n.chave}`, tipo: n.tipoAlerta ?? n.categoria, titulo: n.titulo, mensagem: n.detalhe ?? "Confira na fonte.", link: n.link ?? "/novidades" });
  return novo;
}
