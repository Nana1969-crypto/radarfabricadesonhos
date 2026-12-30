import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, data, dataHora, rot, useApi, useEditor, useRadar, type Linha } from "../api.ts";
import { Cabecalho, Confirmar, Dialogo, Estado, Externo, Filtro, Selo, Tabela } from "../componentes.tsx";

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const corrida = (a: Linha) => a.gatilho === "manual" ? `Manual, por ${a.usuario}` : `Automática, ${a.usuario.toLowerCase()}`;
const duracao = (a: Linha) => { if (!a.fim) return ""; const s = Math.max(1, Math.round((Date.parse(a.fim) - Date.parse(a.inicio)) / 1000)); return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`; };

/** Botão do painel, andamento e resultado. O trabalho é do servidor: sair da página não o interrompe. */
export function AtualizarRadar({ aoTerminar }: { aoTerminar: () => void }) {
  const editor = useEditor(), { avisar, atualizarUsuario } = useRadar();
  const { dados, erro, recarregar } = useApi<Linha>("/atualizacoes/atual");
  const [ocupado, setOcupado] = useState(false), [fim, setFim] = useState<number | null>(null), seguindo = useRef<number | null>(null);
  const a = dados?.andamento;
  useEffect(() => {
    if (a) { seguindo.current = a.id; const t = setTimeout(recarregar, 1500); return () => clearTimeout(t); }
    if (dados && seguindo.current) { setFim(seguindo.current); seguindo.current = null; aoTerminar(); atualizarUsuario(); }
  }, [dados]);
  useEffect(() => { if (erro && seguindo.current) { const t = setTimeout(recarregar, 4000); return () => clearTimeout(t); } }, [erro]);
  const iniciar = async () => {
    setOcupado(true); setFim(null);
    try { seguindo.current = (await api("/atualizacoes", { corpo: { tipo: "completa" } })).id; } catch (e: any) { avisar(e.message, true); }
    setOcupado(false); recarregar();
  };
  const u = dados?.ultima, pct = a?.total ? Math.round((100 * a.feitos) / a.total) : 0;
  return <section className="painel atualizar">
    <div className="atualizar-topo"><div><h2>{a ? "Atualizando o Radar" : "Atualização do Radar"}</h2>
      <p>{a ? "Você pode sair desta página: a pesquisa continua no servidor." : u ? <>Última: {dataHora(u.inicio)}. {plural(u.novidades, "novidade", "novidades")}, {plural(u.falhas, "falha", "falhas")} de acesso. <Link to={`/novidades?atualizacao=${u.id}`}>Ver o que mudou</Link></> : "O Radar ainda não foi atualizado."}</p></div>
      {editor && <button className="botao destaque" disabled={ocupado || Boolean(a) || !dados} onClick={iniciar}>{a ? "Atualizando…" : "Atualizar Radar agora"}</button>}</div>
    {a && <div className="andamento"><div className="medidor" role="progressbar" aria-label="Andamento da atualização" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${pct}%` }} /></div><small>{a.total ? `${a.feitos} de ${a.total} consultas` : "Preparando"}{a.etapa && a.total > 0 ? `. ${a.etapa}` : ""}</small></div>}
    {fim && !a && <Resultado id={fim} fechar={() => setFim(null)} />}
  </section>;
}

function Resultado({ id, fechar }: { id: number; fechar: () => void }) {
  const { meta: { vocabulario: v } } = useRadar(), { dados: d, erro } = useApi<Linha>(`/atualizacoes/${id}`);
  if (!d) return <Estado erro={erro} />;
  const grupos = v.categoriasNovidade.map((c) => ({ ...c, n: d.lista.filter((x: Linha) => x.categoria === c.valor).length })).filter((c) => c.n);
  return <div className="resultado" role="status"><div className="painel-topo"><h3>Resultado</h3><Selo valor={d.estado}>{rot(v.estadosAtualizacao, d.estado)}</Selo></div>
    <p>{plural(d.consultadas, "consulta concluída", "consultas concluídas")} e {plural(d.falhas, "falha", "falhas")} de acesso em {duracao(d)}.{d.erro ? ` ${d.erro}` : ""}</p>
    {grupos.length ? <ul>{grupos.map((g) => <li key={g.valor}><Link to={`/novidades?atualizacao=${id}&categoria=${g.valor}`}>{g.rotulo}</Link>: {g.n}</li>)}</ul> : <p>Nada mudou nas fontes que responderam.</p>}
    <Falhas consultas={d.consultas} />
    <div className="acoes"><Link className="botao secundario pequeno" to={`/novidades?atualizacao=${id}`}>Ver o que mudou</Link><button className="link" onClick={fechar}>Fechar resultado</button></div></div>;
}

function Falhas({ consultas }: { consultas: Linha[] }) {
  const f = consultas.filter((c) => !c.ok);
  if (!f.length) return null;
  return <details><summary>{plural(f.length, "fonte não pôde ser consultada", "fontes não puderam ser consultadas")}</summary><ul className="lista consultas">{f.map((c) => <li key={c.id}><strong>{c.nome}</strong><div>{c.detalhe}</div><Externo href={c.url} /></li>)}</ul></details>;
}

export function Novidades() {
  const { meta: { vocabulario: v }, avisar } = useRadar(), editor = useEditor(), [sp, setSp] = useSearchParams(), [aplicar, setAplicar] = useState<Linha | null>(null);
  const at = sp.get("atualizacao"), cat = sp.get("categoria") ?? "", dias = sp.get("dias") ?? "30", pend = sp.get("pendentes") === "1";
  const mudar = (k: string, x: string) => { const n = new URLSearchParams(sp); if (x) n.set(k, x); else n.delete(k); setSp(n, { replace: true }); };
  const { dados, erro, recarregar } = useApi<Linha[]>(`/novidades?${new URLSearchParams({ ...(at ? { atualizacao: at } : { dias }), ...(pend ? { pendentes: "1" } : {}) })}`), qual = useApi<Linha>(at ? `/atualizacoes/${at}` : null);
  const conferir = async (n: Linha, ap: boolean) => { try { await api(`/novidades/${n.id}/conferir`, { corpo: { aplicar: ap } }); avisar(ap ? "Prazo atualizado no cadastro." : "Marcada como conferida."); recarregar(); } catch (e: any) { avisar(e.message, true); } };
  const lista = (dados ?? []).filter((n) => !cat || n.categoria === cat);
  const grupos = v.categoriasNovidade.map((c) => ({ ...c, itens: lista.filter((n) => n.categoria === c.valor) })).filter((g) => g.itens.length);
  return <><Cabecalho titulo="O que mudou no Radar" sub={at ? qual.dados ? <>{rot(v.tiposAtualizacao, qual.dados.tipo)}, {dataHora(qual.dados.inicio)}. {corrida(qual.dados)}. <button className="link" onClick={() => setSp({})}>Ver todas as novidades</button></> : "Uma atualização" : "Só o que as atualizações encontraram de novo. Nada aqui altera um prazo ou uma norma sem a sua conferência."} />
    <div className="filtros">{!at && <Filtro rotulo="Período" valor={dias} mudar={(x) => mudar("dias", x)} opcoes={[{ valor: "7", rotulo: "Últimos 7 dias" }, { valor: "30", rotulo: "Últimos 30 dias" }, { valor: "365", rotulo: "Último ano" }]} />}<Filtro rotulo="Tipo" valor={cat} mudar={(x) => mudar("categoria", x)} opcoes={v.categoriasNovidade} /><label className="marcar filtro-marca"><input type="checkbox" checked={pend} onChange={(e) => mudar("pendentes", e.target.checked ? "1" : "")} />Só o que falta conferir</label></div>
    {!dados ? <Estado erro={erro} /> : grupos.length ? grupos.map((g) => <section key={g.valor} className="painel"><h2>{g.rotulo} ({g.itens.length})</h2><ul className="lista">{g.itens.map((n) => <li key={n.id}>
      <strong>{n.link ? <Link to={n.link}>{n.titulo}</Link> : n.titulo}</strong>{n.detalhe && <div className="quebra">{n.detalhe}</div>}
      <div className="meta"><span>Identificada em {dataHora(n.em)}</span>{n.fonte_url && <span className="quebra">Fonte: <Externo href={n.fonte_url} /></span>}
        {n.conferida_em ? <Selo valor="atual">Conferida por {n.conferida_por}</Selo> : n.conferir ? <><Selo valor="pendente">Falta conferir</Selo>{editor && n.sugestao && <button className="link" onClick={() => setAplicar(n)}>Atualizar prazo</button>}{editor && <button className="link" onClick={() => conferir(n, false)}>{n.sugestao ? "Manter prazo atual" : "Marcar como conferida"}</button>}</> : null}</div></li>)}</ul></section>)
      : <Estado vazio={cat || pend ? "Nenhuma novidade com esses filtros." : at ? "Nada mudou nas fontes que responderam." : "Nenhuma novidade no período."} />}
    {at && qual.dados && <Falhas consultas={qual.dados.consultas} />}
    {aplicar && <Confirmar perigo={false} titulo="Atualizar prazo" texto={`Abra a fonte antes de confirmar. “${aplicar.titulo}” passará a encerrar em ${data(aplicar.sugestao.data_encerramento)}${aplicar.sugestao.data_abertura ? `, com abertura em ${data(aplicar.sugestao.data_abertura)}` : ""}. A mudança fica registrada em seu nome.`} acao="Conferi a fonte, atualizar" fechar={() => setAplicar(null)} aoConfirmar={() => conferir(aplicar, true)} />}</>;
}

export function HistoricoAtualizacoes() {
  const { meta: { vocabulario: v } } = useRadar(), { dados, erro } = useApi<Linha[]>("/atualizacoes"), [ver, setVer] = useState<number | null>(null), [tipo, setTipo] = useState(""), [estado, setEstado] = useState("");
  if (!dados) return <Estado erro={erro} />;
  const l = dados.filter((a) => (!tipo || a.tipo === tipo) && (!estado || a.estado === estado));
  return <><Cabecalho titulo="Histórico de atualizações" sub="As 100 execuções mais recentes, automáticas e manuais." acoes={<Link className="botao secundario" to="/relatorios?r=atualizacoes">Exportar</Link>} />
    <div className="filtros"><Filtro rotulo="Pesquisa" valor={tipo} mudar={setTipo} opcoes={v.tiposAtualizacao} /><Filtro rotulo="Situação" valor={estado} mudar={setEstado} opcoes={v.estadosAtualizacao} /></div>
    {l.length ? <Tabela linhas={l} colunas={[{ titulo: "Execução", valor: (a) => <>{dataHora(a.inicio)}<small>{corrida(a)}</small></> }, { titulo: "Pesquisa", valor: (a) => <>{rot(v.tiposAtualizacao, a.tipo)}<small>{duracao(a)}</small></> }, { titulo: "Situação", valor: (a) => <><Selo valor={a.estado}>{rot(v.estadosAtualizacao, a.estado)}</Selo>{a.erro && <small>{a.erro}</small>}</> }, { titulo: "Consultas", num: true, valor: (a) => a.consultadas }, { titulo: "Falhas", num: true, valor: (a) => a.falhas }, { titulo: "Novidades", num: true, valor: (a) => a.novidades }, { titulo: "Ações", valor: (a) => <button className="link" onClick={() => setVer(a.id)}>Detalhes</button> }]} /> : <Estado vazio="Nenhuma atualização encontrada." />}
    {ver && <Detalhes id={ver} fechar={() => setVer(null)} />}</>;
}

function Detalhes({ id, fechar }: { id: number; fechar: () => void }) {
  const { meta: { vocabulario: v } } = useRadar(), { dados: d, erro } = useApi<Linha>(`/atualizacoes/${id}`);
  return <Dialogo largo titulo={`Atualização ${id}`} fechar={fechar}><div className="dialogo-corpo">{!d ? <Estado erro={erro} /> : <>
    <dl className="ficha"><div><dt>Pesquisa</dt><dd>{rot(v.tiposAtualizacao, d.tipo)}</dd></div><div><dt>Início e fim</dt><dd>{dataHora(d.inicio)}{d.fim && ` a ${dataHora(d.fim)}`}</dd></div><div><dt>Situação</dt><dd>{rot(v.estadosAtualizacao, d.estado)}{d.erro && `. ${d.erro}`}</dd></div><div><dt>Novidades</dt><dd><Link to={`/novidades?atualizacao=${id}`}>{d.novidades}</Link></dd></div></dl>
    <h3 className="espaco">Fontes consultadas ({d.consultas.length})</h3><ul className="lista consultas">{d.consultas.map((c: Linha) => <li key={c.id}><Selo valor={c.ok ? "concluida" : "falhou"}>{c.ok ? "Consultada" : "Falhou"}</Selo> <strong>{c.nome}</strong><div>{c.detalhe}</div><small>{dataHora(c.em)}</small> <Externo href={c.url} /></li>)}</ul></>}</div></Dialogo>;
}

const intervalos = [[1, "Todos os dias"], [2, "A cada 2 dias"], [7, "Toda semana"], [15, "A cada 15 dias"], [30, "A cada 30 dias"]] as const;
/** Frequência das rotinas. Só a administração altera. */
export function Agenda({ itens, recarregar }: { itens: Linha[]; recarregar: () => void }) {
  const { usuario, avisar, meta } = useRadar(), editor = useEditor(), admin = usuario.papel === "admin", [oc, setOc] = useState("");
  const mudar = async (k: string, corpo: Linha) => { try { await api(`/agenda/${k}`, { metodo: "PUT", corpo }); avisar("Agenda salva."); } catch (e: any) { avisar(e.message, true); } recarregar(); };
  const rodar = async (k: string) => { setOc(k); try { const r = await api(`/monitoramento/rotinas/${k}`, { metodo: "POST" }); avisar(r.resumo, !r.ok); } catch (e: any) { avisar(e.message, true); } setOc(""); recarregar(); };
  return <section className="painel"><h2>Agenda automática</h2><Tabela chave={(r) => r.chave} linhas={itens} colunas={[
    { titulo: "Rotina", valor: (r) => r.nome },
    { titulo: "Frequência", valor: (r) => admin ? <div className="agenda"><select aria-label={`Frequência: ${r.nome}`} value={r.ativa ? r.dias : 0} onChange={(e) => mudar(r.chave, Number(e.target.value) ? { dias: Number(e.target.value), ativa: true } : { ativa: false })}>{intervalos.map(([n, t]) => <option key={n} value={n}>{t}</option>)}{!intervalos.some(([n]) => n === r.dias) && <option value={r.dias}>A cada {r.dias} dias</option>}<option value={0}>Desligada</option></select><select aria-label={`Hora: ${r.nome}`} value={r.hora} disabled={!r.ativa} onChange={(e) => mudar(r.chave, { hora: Number(e.target.value) })}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>)}</select></div> : r.ativa ? `${intervalos.find(([n]) => n === r.dias)?.[1] ?? `A cada ${r.dias} dias`}, às ${r.hora}h` : "Desligada" },
    { titulo: "Último sucesso", valor: (r) => r.chave === "email" && !meta.email ? <span className="ausente">E-mail não configurado</span> : <>{r.sucesso ? dataHora(r.sucesso) : <span className="ausente">Nunca</span>}{r.falha && <small className="vencida">Falhou em {dataHora(r.falha)}</small>}</> },
    { titulo: "Próxima", valor: (r) => !meta.agendador ? "Agendador desligado" : !r.proxima ? "Desligada" : r.proxima.agora ? "Assim que possível" : `${data(r.proxima.dia)}, às ${r.proxima.hora}h` },
    ...(editor ? [{ titulo: "Ações", valor: (r: Linha) => <button className="botao secundario pequeno" disabled={Boolean(oc)} onClick={() => rodar(r.chave)}>{oc === r.chave ? "Executando…" : "Executar agora"}</button> }] : [])]} /></section>;
}
