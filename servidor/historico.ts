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
