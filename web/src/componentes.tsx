import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { api, data, dataHora, reais, rot, useApi, useRadar, type Campo, type ErroApi, type Linha } from "./api.ts";

export function Marca({ claro = false }: { claro?: boolean }) {
  return <div className={`marca ${claro ? "marca-clara" : ""}`}><img src="/icone.svg" alt="" width="40" height="40" /><div><strong>Radar</strong><span>Fábrica de Sonhos</span></div></div>;
}

export function Cabecalho({ titulo, sub, acoes, voltar }: { titulo: ReactNode; sub?: ReactNode; acoes?: ReactNode; voltar?: { para: string; rotulo: string } }) {
  return <header className="cabecalho"><div>{voltar && <Link className="voltar" to={voltar.para}>← {voltar.rotulo}</Link>}<h1>{titulo}</h1>{sub && <p>{sub}</p>}</div>{acoes && <div className="acoes">{acoes}</div>}</header>;
}

export function Estado({ erro, vazio, children }: { erro?: string | null; vazio?: ReactNode; children?: ReactNode }) {
  if (erro) return <div className="aviso aviso-erro" role="alert">{erro}</div>;
  return <div className="vazio">{vazio ?? children ?? "Carregando…"}</div>;
}

const tons: Record<string, string> = {
  aberto: "ok", continuo: "ok", futuro: "info", a_confirmar: "atencao", sem_data: "neutro", suspenso: "neutro", encerrado: "neutro",
  confirmado_oficial: "ok", fonte_secundaria: "atencao", nao_confirmado: "atencao",
  edital_aberto: "ok", cadastro_continuo: "ok", selecao_periodica: "info", sob_consulta: "info", programa_sem_chamada: "neutro", sem_canal: "neutro",
  alta: "ok", media: "info", baixa: "neutro", vigente: "ok", alterada: "info", nao_verificada: "atencao", revogada: "erro", minuta: "neutro",
  aprovada: "ok", patrocinio_formalizado: "ok", recusada: "erro", proposta_enviada: "info", em_analise: "info", contato_pendente: "atencao", sem_retorno: "neutro",
  concluida: "ok", parcial: "atencao", falhou: "erro", interrompida: "atencao", andamento: "info",
  em_captacao: "info", captacao_concluida: "ok", financiada: "ok", a_captar: "atencao", atual: "ok", pendente: "atencao", substituida: "neutro", rejeitada: "neutro",
};
const marcas: Record<string, string> = { ok: "●", info: "◐", atencao: "▲", neutro: "○", erro: "■" };
export function Selo({ valor, children }: { valor: string; children: ReactNode }) {
  const t = tons[valor] ?? "neutro";
  return <span className={`selo selo-${t}`}><span aria-hidden="true">{marcas[t]}</span>{children}</span>;
}

export function Verificacao({ l }: { l: Linha }) {
  const { meta } = useRadar();
  return <span className="verificacao"><Selo valor={l.confianca}>{rot(meta.vocabulario.confiancas, l.confianca)}</Selo><small className={l.verificacao_vencida ? "vencida" : ""}>{l.ultima_verificacao ? `Verificado em ${data(l.ultima_verificacao)}` : "Nunca verificado"}{l.verificacao_vencida && l.ultima_verificacao ? " (desatualizado)" : ""}</small></span>;
}

const encurtar = (u: string) => { const x = u.replace(/^https?:\/\/(www\.)?/, ""); return x.length > 60 ? `${x.slice(0, 58)}…` : x; };
export const Externo = ({ href, children }: { href?: string | null; children?: ReactNode }) => (href && /^https?:/i.test(href) ? <a href={href} target="_blank" rel="noopener noreferrer">{children ?? encurtar(href)} ↗</a> : null);

export function Dialogo({ titulo, fechar, children, largo }: { titulo: string; fechar: () => void; children: ReactNode; largo?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return <dialog ref={ref} className={largo ? "largo" : ""} onCancel={(e) => { e.preventDefault(); fechar(); }} aria-label={titulo}><div className="dialogo-topo"><h2>{titulo}</h2><button className="fechar" onClick={fechar} aria-label="Fechar">×</button></div>{children}</dialog>;
}

export function Confirmar({ titulo, texto, acao, aoConfirmar, fechar, perigo = true }: { titulo: string; texto: string; acao: string; perigo?: boolean; aoConfirmar: () => Promise<unknown>; fechar: () => void }) {
  const { avisar } = useRadar();
  const [ocupado, set] = useState(false);
  return <Dialogo titulo={titulo} fechar={fechar}><p className="dialogo-texto">{texto}</p><div className="dialogo-acoes"><button className="botao secundario" onClick={fechar}>Cancelar</button><button className={perigo ? "botao perigo" : "botao"} disabled={ocupado} onClick={async () => { set(true); try { await aoConfirmar(); } catch (e: any) { avisar(e.message, true); } finally { set(false); fechar(); } }}>{acao}</button></div></Dialogo>;
}

function Entrada({ c, valor, mudar, erro }: { c: Campo; valor: any; mudar: (v: any) => void; erro?: string }) {
  const id = `c-${c.nome}`;
  const refs = useApi<Linha[]>(c.tipo === "ref" ? `/${c.ref}` : null);
  const p = { id, name: c.nome, "aria-invalid": Boolean(erro), "aria-describedby": erro ? `${id}-e` : c.ajuda ? `${id}-a` : undefined };
  const v = valor ?? "";
  if (c.tipo === "booleano") return <label className="marcar"><input type="checkbox" checked={Boolean(valor)} onChange={(e) => mudar(e.target.checked)} /> {c.rotulo}</label>;
  let el: ReactNode;
  if (c.tipo === "opcoes") el = <div className="opcoes" role="group" aria-labelledby={`${id}-r`}>{c.opcoes!.map((o) => { const on = (valor ?? []).includes(o.valor); return <label key={o.valor} className={on ? "on" : ""}><input type="checkbox" checked={on} onChange={() => mudar(on ? valor.filter((x: string) => x !== o.valor) : [...(valor ?? []), o.valor])} />{o.rotulo}</label>; })}</div>;
  else if (c.tipo === "longo") el = <textarea {...p} rows={3} value={v} onChange={(e) => mudar(e.target.value)} />;
  else if (c.tipo === "opcao") el = <select {...p} value={v} onChange={(e) => mudar(e.target.value)}><option value="">Selecione</option>{c.opcoes!.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}</select>;
  else if (c.tipo === "ref") el = <select {...p} value={v} onChange={(e) => mudar(e.target.value)}><option value="">Nenhum</option>{refs.dados?.map((o) => <option key={o.id} value={o.id}>{o.nome ?? o.empresa ?? o.id}</option>)}</select>;
  else el = <input {...p} type={{ data: "date", dinheiro: "number", numero: "number", url: "url", email: "email" }[c.tipo] ?? "text"} step={c.tipo === "dinheiro" ? "0.01" : c.tipo === "numero" ? "any" : undefined} min={["dinheiro", "numero"].includes(c.tipo) ? 0 : undefined} value={v} onChange={(e) => mudar(e.target.value)} />;
  return <div className={`campo ${["longo", "opcoes"].includes(c.tipo) ? "inteiro" : ""}`}><label id={`${id}-r`} htmlFor={c.tipo === "opcoes" ? undefined : id}>{c.rotulo}{c.obrigatorio && <span aria-hidden="true"> *</span>}{c.tipo === "dinheiro" && " (R$)"}</label>{el}{erro ? <small id={`${id}-e`} className="erro-campo">{erro}</small> : c.ajuda && <small id={`${id}-a`}>{c.ajuda}</small>}</div>;
}

export function Formulario({ entidade, registro, fixos = {}, preencher = {}, somente, titulo, aoSalvar, fechar }: { entidade: string; registro?: Linha; fixos?: Linha; preencher?: Linha; somente?: string[]; titulo?: string; aoSalvar: (l: Linha) => void; fechar: () => void }) {
  const { meta, avisar } = useRadar();
  const ent = meta.entidades[entidade];
  const campos = ent.campos.filter((c) => (somente ? somente.includes(c.nome) : !(c.nome in fixos) || registro));
  const [v, setV] = useState<Linha>(() => { const base: Linha = {}; for (const c of ent.campos) base[c.nome] = registro?.[c.nome] ?? fixos[c.nome] ?? preencher[c.nome] ?? (c.tipo === "opcoes" ? [] : c.tipo === "booleano" ? c.nome === "ativa" : ""); return { ...base, ...(somente ? fixos : {}) }; });
  const [erro, setErro] = useState<{ m: string; campo?: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const salvar = async (e: React.FormEvent) => {
    e.preventDefault(); setOcupado(true); setErro(null);
    try {
      const corpo = somente ? Object.fromEntries(somente.map((k) => [k, v[k]])) : v;
      const l = await api(registro ? `/${entidade}/${registro.id}` : `/${entidade}`, { metodo: registro ? "PUT" : "POST", corpo });
      avisar("Salvo."); aoSalvar(l); fechar();
    } catch (x) { const k = x as ErroApi; setErro({ m: k.message, campo: k.campo }); setOcupado(false); if (k.campo) document.getElementById(`c-${k.campo}`)?.focus(); }
  };
  const secoes = [...new Set(campos.map((c) => c.secao ?? ""))];
  return <Dialogo largo titulo={titulo ?? `${registro ? "Editar" : "Incluir"} ${ent.singular}`} fechar={fechar}><form onSubmit={salvar} noValidate>
    <div className="dialogo-corpo">{secoes.map((s) => <fieldset key={s}>{s && <legend>{s}</legend>}<div className="grade-form">{campos.filter((c) => (c.secao ?? "") === s).map((c) => <Entrada key={c.nome} c={c} valor={v[c.nome]} mudar={(x) => setV((a) => ({ ...a, [c.nome]: x }))} erro={erro?.campo === c.nome ? erro.m : undefined} />)}</div></fieldset>)}</div>
    <div className="dialogo-acoes">{erro && <p className="erro-campo" role="alert">{erro.m}</p>}<button type="button" className="botao secundario" onClick={fechar}>Cancelar</button><button className="botao" disabled={ocupado}>{ocupado ? "Salvando…" : "Salvar"}</button></div>
  </form></Dialogo>;
}

export function Valor({ c, l }: { c: Campo; l: Linha }) {
  const v = l[c.nome];
  if (v == null || v === "" || (Array.isArray(v) && !v.length)) return <span className="ausente">Não informado</span>;
  switch (c.tipo) {
    case "data": return <>{data(v)}</>;
    case "dinheiro": return <>{reais(v)}</>;
    case "url": return <Externo href={v} />;
    case "booleano": return <>{v ? "Sim" : "Não"}</>;
    case "opcao": return <>{rot(c.opcoes, v)}</>;
    case "opcoes": return <>{v.map((x: string) => rot(c.opcoes, x)).join(", ")}</>;
    default: return <>{String(v)}</>;
  }
}

export function Ficha({ entidade, l, ocultar = [] }: { entidade: string; l: Linha; ocultar?: string[] }) {
  const { meta } = useRadar();
  const campos = meta.entidades[entidade].campos.filter((c) => !ocultar.includes(c.nome) && c.tipo !== "ref");
  return <>{[...new Set(campos.map((c) => c.secao ?? "Dados"))].map((s) => <section key={s} className="painel"><h2>{s}</h2><dl className="ficha">{campos.filter((c) => (c.secao ?? "Dados") === s).map((c) => <div key={c.nome} className={c.tipo === "longo" ? "inteiro" : ""}><dt>{c.rotulo}</dt><dd><Valor c={c} l={l} /></dd></div>)}</dl></section>)}</>;
}

export function Historico({ itens }: { itens: Linha[] }) {
  if (!itens.length) return <p className="ausente">Nenhuma alteração registrada.</p>;
  const curto = (x: unknown) => (x == null || x === "" ? "vazio" : String(x).slice(0, 80));
  return <ol className="historico">{itens.map((h) => { const m = Object.entries(JSON.parse(h.mudancas || "{}")) as [string, any][]; return <li key={h.id}><time>{dataHora(h.em)}</time> <strong>{h.usuario}</strong>: {h.acao}{h.titulo && ` de ${h.titulo}`}{m.length > 0 && <details><summary>{m.length} campo(s)</summary><ul>{m.map(([k, x]) => <li key={k}><b>{k.replace(/_/g, " ")}</b>: {curto(x.de)} → {curto(x.para)}</li>)}</ul></details>}</li>; })}</ol>;
}

export type Coluna = { titulo: string; valor: (l: any) => ReactNode; num?: boolean };
export function Tabela({ colunas, linhas, chave = (l: any) => l.id }: { colunas: Coluna[]; linhas: any[]; chave?: (l: any, i: number) => string | number }) {
  return <div className="tabela-caixa"><table><thead><tr>{colunas.map((c) => <th key={c.titulo} className={c.num ? "num" : ""}>{c.titulo}</th>)}</tr></thead><tbody>{linhas.map((l, i) => <tr key={chave(l, i)}>{colunas.map((c) => <td key={c.titulo} data-rotulo={c.titulo} className={c.num ? "num" : ""}>{c.valor(l)}</td>)}</tr>)}</tbody></table></div>;
}

export function Filtro({ rotulo, valor, mudar, opcoes }: { rotulo: string; valor: string; mudar: (v: string) => void; opcoes: { valor: string; rotulo: string }[] }) {
  return <label className="filtro"><span>{rotulo}</span><select value={valor} onChange={(e) => mudar(e.target.value)}><option value="">Todos</option>{opcoes.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}</select></label>;
}
export function Busca({ valor, mudar, rotulo = "Buscar" }: { valor: string; mudar: (v: string) => void; rotulo?: string }) {
  return <label className="filtro busca"><span>{rotulo}</span><input type="search" value={valor} onChange={(e) => mudar(e.target.value)} placeholder="Nome, instituição ou palavra" /></label>;
}
