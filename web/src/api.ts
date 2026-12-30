import { createContext, useCallback, useContext, useEffect, useState } from "react";

export type Linha = Record<string, any>;
export type Opcao = { valor: string; rotulo: string };
export type Campo = { nome: string; rotulo: string; tipo: string; obrigatorio?: boolean; opcoes?: Opcao[]; ref?: string; secao?: string; ajuda?: string };
export type Meta = { vocabulario: Record<string, Opcao[]>; entidades: Record<string, { singular: string; titulo: string; campos: Campo[] }>; ia: boolean; email: boolean; agendador: boolean; diasValidade: number; relatorios: { chave: string; titulo: string }[]; hoje: string };
export type Usuario = { id: number; nome: string; email: string; papel: "admin" | "editor" | "leitor"; alertas: number };

export class ErroApi extends Error { status: number; campo?: string; constructor(m: string, s: number, c?: string) { super(m); this.status = s; this.campo = c; } }

export async function api<T = any>(caminho: string, opcoes: { metodo?: string; corpo?: unknown; arquivo?: File } = {}): Promise<T> {
  const headers: Record<string, string> = { "x-radar": "1" };
  let body: BodyInit | undefined;
  if (opcoes.arquivo) { const f = new FormData(); f.append("arquivo", opcoes.arquivo); body = f; }
  else if (opcoes.corpo !== undefined) { headers["content-type"] = "application/json"; body = JSON.stringify(opcoes.corpo); }
  let r: Response;
  try { r = await fetch(`/api${caminho}`, { method: opcoes.metodo ?? (body ? "POST" : "GET"), headers, body }); }
  catch { throw new ErroApi("Sem conexão com o servidor. Confira a internet e tente de novo.", 0); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401 && caminho !== "/entrar" && caminho !== "/eu") window.dispatchEvent(new Event("sessao-encerrada"));
    throw new ErroApi(d.erro ?? "Não foi possível concluir.", r.status, d.campo);
  }
  return d;
}

export function useApi<T = any>(caminho: string | null) {
  const [estado, definir] = useState<{ dados: T | null; erro: string | null; de: string | null }>({ dados: null, erro: null, de: null });
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!caminho) return;
    let vivo = true;
    api<T>(caminho).then((dados) => vivo && definir({ dados, erro: null, de: caminho }), (e) => vivo && definir({ dados: null, erro: e.message, de: caminho }));
    return () => { vivo = false; };
  }, [caminho, n]);
  const recarregar = useCallback(() => setN((x) => x + 1), []);
  const atual = estado.de === caminho;
  return { dados: atual ? estado.dados : null, erro: atual ? estado.erro : null, recarregar };
}

export type Contexto = { meta: Meta; usuario: Usuario; atualizarUsuario: () => void; avisar: (m: string, erro?: boolean) => void };
export const Ctx = createContext<Contexto>(null as never);
export const useRadar = () => useContext(Ctx);
export const useEditor = () => useRadar().usuario.papel !== "leitor";

export const data = (d?: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "");
export const dataHora = (d?: string | null) => (d ? new Date(d).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }) : "");
export const reais = (n?: number | null) => (n == null ? "" : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: n % 1 ? 2 : 0 }));
export const rot = (l: Opcao[] | undefined, v: unknown) => l?.find((x) => x.valor === v)?.rotulo ?? String(v ?? "");
export const plano = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
