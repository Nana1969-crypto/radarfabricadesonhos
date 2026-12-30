import { agora, diasEntre, hoje, somarDias, type Banco, type Linha } from "./banco.ts";
import { iniciarAtualizacao, partes, type Dependencias, type Parte } from "./atualizacao.ts";
import { ErroRegra } from "./crud.ts";
import { registrar } from "./historico.ts";
import { enviarAlertas, fazerBackup } from "./monitoramento.ts";

/** Rotinas executadas pelo próprio servidor, com ou sem o aplicativo aberto. A frequência fica na tabela `agenda`. */
const nomes: Record<string, string> = { editais: "Editais abertos, novas chamadas e prazos", patrocinadores: "Empresas patrocinadoras e programas de patrocínio", normas: "Legislação, normas e regulamentos", backup: "Cópia de segurança", email: "Enviar alertas por e-mail" };
const simples: Record<string, (db: Banco) => Promise<string>> = { backup: fazerBackup, email: enviarAlertas };
export const rotinas = Object.keys(nomes);
const ehParte = (k: string): k is Parte => (partes as readonly string[]).includes(k);

const emAndamento = new Set<string>();
export async function executarRotina(db: Banco, chave: string, gatilho: "manual" | "automatica" = "manual", usuario = "sistema", dep?: Dependencias): Promise<{ ok: boolean; resumo: string }> {
  if (ehParte(chave)) {
    const a = await iniciarAtualizacao(db, chave, gatilho, usuario, dep).fim;
    return { ok: a.estado === "concluida" || a.estado === "parcial", resumo: `${a.novidades} novidade(s); ${a.consultadas} fonte(s) consultadas, ${a.falhas} com falha` };
  }
  const f = simples[chave];
  if (!f) throw new ErroRegra("Rotina desconhecida.", 404);
  if (emAndamento.has(chave)) throw new ErroRegra("Esta rotina já está em andamento.", 409);
  emAndamento.add(chave);
  const id = db.prepare("INSERT INTO execucoes (rotina, inicio) VALUES (?, ?)").run(chave, agora()).lastInsertRowid;
  let ok = true, resumo: string;
  try { resumo = await f(db); } catch (e: any) { ok = false; resumo = e.message; }
  finally { emAndamento.delete(chave); }
  db.prepare("UPDATE execucoes SET fim = ?, ok = ?, resumo = ? WHERE id = ?").run(agora(), ok ? 1 : 0, resumo, id);
  return { ok, resumo };
}

function ultimas(db: Banco, chave: string): { sucesso?: string; falha?: string } {
  const um = (sql: string, ...p: unknown[]) => (db.prepare(sql).get(...p) as Linha | undefined)?.inicio as string | undefined;
  // Uma atualização completa vale para as três partes.
  if (ehParte(chave)) return {
    sucesso: um("SELECT inicio FROM atualizacoes WHERE tipo IN (?, 'completa') AND estado IN ('concluida','parcial') ORDER BY id DESC LIMIT 1", chave),
    falha: um("SELECT inicio FROM atualizacoes WHERE tipo IN (?, 'completa') AND estado IN ('falhou','interrompida') ORDER BY id DESC LIMIT 1", chave),
  };
  return { sucesso: um("SELECT inicio FROM execucoes WHERE rotina = ? AND ok = 1 ORDER BY id DESC LIMIT 1", chave), falha: um("SELECT inicio FROM execucoes WHERE rotina = ? AND ok = 0 ORDER BY id DESC LIMIT 1", chave) };
}
const horaLocal = (t: Date) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", hourCycle: "h23" }).format(t));

/** Devida: nunca deu certo, ou já passou o intervalo e chegou a hora marcada. Após falha, espera três horas. */
export function rotinaDevida(db: Banco, chave: string, t = new Date()): boolean {
  const a = db.prepare("SELECT * FROM agenda WHERE chave = ?").get(chave) as Linha | undefined;
  if (!a?.ativa) return false;
  const { sucesso, falha } = ultimas(db, chave);
  if (falha && (!sucesso || falha > sucesso) && t.getTime() - Date.parse(falha) < 3 * 3_600_000) return false;
  if (!sucesso) return true;
  const passados = diasEntre(hoje(new Date(sucesso)), hoje(t));
  return passados > a.dias || (passados === a.dias && horaLocal(t) >= a.hora);
}

export function verAgenda(db: Banco): Linha[] {
  return (db.prepare("SELECT * FROM agenda").all() as Linha[]).sort((a, b) => rotinas.indexOf(a.chave) - rotinas.indexOf(b.chave)).map((a) => {
    const { sucesso, falha } = ultimas(db, a.chave), dia = sucesso ? somarDias(hoje(new Date(sucesso)), a.dias) : null;
    return { ...a, nome: nomes[a.chave], sucesso: sucesso ?? null, falha: falha && (!sucesso || falha > sucesso) ? falha : null, proxima: !a.ativa ? null : dia && !rotinaDevida(db, a.chave) ? { dia: dia < hoje() ? hoje() : dia, hora: a.hora } : { agora: true } };
  });
}
export function mudarAgenda(db: Banco, chave: string, b: Linha, usuario: string): Linha {
  const a = db.prepare("SELECT * FROM agenda WHERE chave = ?").get(chave) as Linha | undefined;
  if (!a) throw new ErroRegra("Rotina desconhecida.", 404);
  const n = { dias: Number(b.dias ?? a.dias), hora: Number(b.hora ?? a.hora), ativa: b.ativa === undefined ? a.ativa : b.ativa ? 1 : 0 };
  if (!Number.isInteger(n.dias) || n.dias < 1 || n.dias > 31) throw new ErroRegra("Escolha um intervalo de 1 a 31 dias.", 422, "dias");
  if (!Number.isInteger(n.hora) || n.hora < 0 || n.hora > 23) throw new ErroRegra("Escolha uma hora de 0 a 23.", 422, "hora");
  db.prepare("UPDATE agenda SET dias = ?, hora = ?, ativa = ? WHERE chave = ?").run(n.dias, n.hora, n.ativa, chave);
  registrar(db, usuario, "alteração", "agenda", null, nomes[chave], { dias: a.dias, hora: a.hora, ativa: a.ativa }, n);
  return { ok: true };
}

export function iniciarAgendador(db: Banco) {
  let rodando = false;
  const passo = async () => {
    if (rodando) return;
    rodando = true;
    try { for (const k of rotinas) if (rotinaDevida(db, k)) await executarRotina(db, k, "automatica", "Agendador").catch((e) => { if (e?.status !== 409) throw e; }); }
    catch (e) { console.error("Agendador:", e); }
    finally { rodando = false; }
  };
  setTimeout(passo, 10_000).unref();
  return setInterval(passo, 60_000).unref();
}
