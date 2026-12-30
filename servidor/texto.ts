import { createHash } from "node:crypto";

export const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
export const normalizar = (s: string) => semAcento(s.toLowerCase()).replace(/[^a-z0-9]+/g, " ").trim();
export const sha256 = (b: string | Buffer) => createHash("sha256").update(b).digest("hex");

const vazias = new Set(
  ("a o as os um uma uns umas de do da dos das em no na nos nas por pelo pela pelos pelas para com sem sob sobre entre ate e ou que se ao aos ser sao foi sera e esta este esse essa isso isto como qual quais quando onde " +
   "quem quanto quantos quantas mais menos muito ja nao sim seu sua seus suas meu minha nosso nossa ele ela eles elas eu nos me lhe ha tem ter pode podem deve devem posso podemos preciso precisa fazer diz lei norma artigo art " +
   "caso cada outro outra outros outras mesmo mesma tambem so apenas qualquer todo toda todos todas nem mas porem pois porque segundo conforme").split(" "),
);

const sufixos: [string, string][] = [
  ["amentos", ""], ["imentos", ""], ["amento", ""], ["imento", ""], ["adoras", ""], ["adores", ""], ["adora", ""], ["ador", ""],
  ["acoes", ""], ["acao", ""], ["icoes", ""], ["icao", ""], ["coes", ""], ["cao", ""], ["soes", ""], ["sao", ""],
  ["idades", ""], ["idade", ""], ["mente", ""], ["aveis", ""], ["avel", ""], ["iveis", ""], ["ivel", ""], ["ancia", ""], ["encia", ""],
  ["ados", ""], ["adas", ""], ["idos", ""], ["idas", ""], ["ado", ""], ["ada", ""], ["ido", ""], ["ida", ""], ["ando", ""], ["endo", ""], ["indo", ""],
  ["arao", ""], ["erao", ""], ["irao", ""], ["ais", "al"], ["eis", "el"], ["ois", "ol"], ["oes", ""], ["aes", ""], ["ar", ""], ["er", ""], ["ir", ""], ["res", ""], ["ns", "m"],
];

/** Radicalização leve do português: aproxima "captação", "captar" e "captados" sem dicionário externo. */
export function radical(palavra: string): string {
  let p = palavra;
  if (/^\d/.test(p) || p.length < 4) return p;
  for (const [s, r] of sufixos) {
    if (p.endsWith(s) && p.length - s.length + r.length >= 3) { p = p.slice(0, p.length - s.length) + r; break; }
  }
  if (p.length > 4 && p.endsWith("s")) p = p.slice(0, -1);
  if (p.length > 4 && /[aeio]$/.test(p)) p = p.slice(0, -1);
  return p;
}

export const radicais = (s: string) => normalizar(s).split(" ").filter((w) => w && !vazias.has(w) && (w.length > 1 || /\d/.test(w))).map(radical);

/** Semelhança entre dois textos curtos (0 a 1), por radicais em comum. */
export function semelhanca(a: string, b: string): number {
  const A = new Set(radicais(a)), B = new Set(radicais(b));
  if (!A.size || !B.size) return 0;
  let comum = 0;
  for (const x of A) if (B.has(x)) comum++;
  return comum / (A.size + B.size - comum);
}
