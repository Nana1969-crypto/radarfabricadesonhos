import { normalizar } from "../texto.ts";
import { interpretarArticulado, trechosLivres } from "./interpretar.ts";

export type Mudanca = { rotulo: string; tipo: "incluido" | "excluido" | "alterado"; antes: string | null; depois: string | null };

/** Compara duas versões dispositivo a dispositivo; ignora só espaços, pontuação e caixa. */
export function compararVersoes(antes: string, depois: string): Mudanca[] {
  const mapa = (t: string) => {
    const d = interpretarArticulado(t);
    const m = new Map<string, string>();
    if (d.length) for (const x of d) m.set(m.has(x.rotulo) ? `${x.rotulo} (repetido ${m.size})` : x.rotulo, x.texto);
    return m;
  };
  const A = mapa(antes), B = mapa(depois);
  if (!A.size || !B.size) {
    const conj = (t: string) => new Map(trechosLivres(t.replace(/^\[Página \d+\]$/gm, ""), 400).map((x) => [normalizar(x.texto), x.texto]));
    const a = conj(antes), b = conj(depois);
    return [
      ...[...a].filter(([k]) => !b.has(k)).map(([, t]): Mudanca => ({ rotulo: "Trecho retirado ou alterado", tipo: "excluido", antes: t, depois: null })),
      ...[...b].filter(([k]) => !a.has(k)).map(([, t]): Mudanca => ({ rotulo: "Trecho novo ou alterado", tipo: "incluido", antes: null, depois: t })),
    ];
  }
  const saida: Mudanca[] = [];
  for (const [r, t] of B) {
    if (!A.has(r)) saida.push({ rotulo: r, tipo: "incluido", antes: null, depois: t });
    else if (normalizar(A.get(r)!) !== normalizar(t)) saida.push({ rotulo: r, tipo: "alterado", antes: A.get(r)!, depois: t });
  }
  for (const [r, t] of A) if (!B.has(r)) saida.push({ rotulo: r, tipo: "excluido", antes: t, depois: null });
  return saida;
}
