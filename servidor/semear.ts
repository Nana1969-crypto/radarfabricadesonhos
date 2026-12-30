import type { Banco, Linha } from "./banco.ts";
import { salvar } from "./crud.ts";
import { editais, empresas, eventos, fontes, normas, projetos, relacoes } from "./sementes.ts";

const AUTOR = "Carga inicial";
export const bancoVazio = (db: Banco) => !(db.prepare("SELECT EXISTS(SELECT 1 FROM historico WHERE entidade IN ('empresas','projetos','editais','normas')) x").get() as Linha).x;

/** Insere o que ainda não existe (compara pelo nome). Nunca altera registros existentes. */
export function semear(db: Banco): string {
  let novos = 0;
  const achar = (tabela: string, campo: string, valor: unknown) => (db.prepare(`SELECT id FROM ${tabela} WHERE ${campo} = ?`).get(valor) as Linha | undefined)?.id as number | undefined;
  const incluir = (entidade: string, campo: string, item: Linha): number | null => {
    if (achar(entidade, campo, item[campo])) return null;
    novos++;
    return salvar(db, AUTOR, entidade, item).id;
  };
  const ref = (tabela: string, campo: string, valor?: string) => {
    if (!valor) return null;
    const id = achar(tabela, campo, valor);
    if (!id) throw new Error(`Semente inválida: “${valor}” não existe em ${tabela}.`);
    return id;
  };
  db.transaction(() => {
    for (const { despesas, ...p } of projetos) { const id = incluir("projetos", "nome", p); if (id) for (const d of despesas) salvar(db, AUTOR, "despesas", { ...d, projeto_id: id }); }
    for (const { apoios = [], ...e } of empresas) { const id = incluir("empresas", "nome", e); if (id) for (const a of apoios) salvar(db, AUTOR, "apoios", { ...a, empresa_id: id }); }
    for (const { empresa, ...e } of editais) incluir("editais", "nome", { ...e, empresa_id: ref("empresas", "nome", empresa) });
    for (const { empresa, ...e } of eventos) incluir("eventos", "titulo", { ...e, empresa_id: ref("empresas", "nome", empresa) });
    for (const n of normas) incluir("normas", "nome", n);
    for (const [a, tipo, b] of relacoes) db.prepare("INSERT OR IGNORE INTO norma_relacoes (norma_id, relacionada_id, tipo) VALUES (?,?,?)").run(ref("normas", "apelido", a), ref("normas", "apelido", b), tipo);
    for (const { empresa, edital, ...f } of fontes) incluir("fontes", "nome", { ...f, empresa_id: ref("empresas", "nome", empresa), edital_id: ref("editais", "nome", edital) });
    // A carga inicial não é novidade para a equipe: só ficam os alertas gerados pelo monitoramento.
    db.prepare("DELETE FROM alertas WHERE chave LIKE 'edital-novo-%' AND NOT EXISTS (SELECT 1 FROM historico h WHERE h.entidade = 'editais' AND h.acao = 'inclusão' AND h.usuario <> ? AND 'edital-novo-' || h.entidade_id = alertas.chave)").run(AUTOR);
  })();
  return `${novos} registro(s) incluído(s).`;
}
