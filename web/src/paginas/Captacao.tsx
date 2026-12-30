import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, data, dataHora, plano, reais, rot, useApi, useEditor, useRadar, type Linha } from "../api.ts";
import { Busca, Cabecalho, Confirmar, Dialogo, Estado, Externo, Ficha, Filtro, Formulario, Historico, Selo, Tabela } from "../componentes.tsx";
import { useFiltros } from "./Oportunidades.tsx";
import { DataCurta } from "./Painel.tsx";

export function Projetos() {
  const { meta: { vocabulario: v } } = useRadar(), editor = useEditor(), ir = useNavigate(), [novo, setNovo] = useState(false);
  const { dados, erro } = useApi<Linha[]>("/projetos");
  if (!dados) return <Estado erro={erro} />;
  return <><Cabecalho titulo="Projetos" sub="Cada projeto tem seus próprios valores, prazos e despesas." acoes={editor && <button className="botao" onClick={() => setNovo(true)}>Incluir projeto</button>} />
    {dados.length ? dados.map((p) => <section className="painel" key={p.id}><div className="painel-topo"><h2><Link to={`/projetos/${p.id}`}>{p.nome}</Link></h2><Selo valor={p.situacao}>{rot(v.situacoesProjeto, p.situacao)}</Selo></div><p style={{ maxWidth: "80ch", marginBottom: 14 }}>{p.resumo}</p>
      <dl className="ficha"><div><dt>PRONAC</dt><dd>{p.pronac ?? "Não informado"}</dd></div><div><dt>Aprovado</dt><dd>{reais(p.valor_aprovado) || "Não informado"}</dd></div><div><dt>Captado</dt><dd>{reais(p.valor_captado) || "Não informado"}</dd></div><div><dt>Saldo a captar</dt><dd>{p.saldo_captacao == null ? "Depende do valor aprovado" : reais(p.saldo_captacao)}</dd></div><div><dt>Conferência no SALIC</dt><dd>{p.salic_confirmado_em ? data(p.salic_confirmado_em) : <Selo valor="pendente">Pendente</Selo>}</dd></div></dl></section>) : <Estado vazio="Nenhum projeto cadastrado." />}
    {novo && <Formulario entidade="projetos" fechar={() => setNovo(false)} aoSalvar={(p) => ir(`/projetos/${p.id}`)} />}</>;
}

function ConferirSalic({ p, fechar, aoSalvar, informarPrazo }: { p: Linha; fechar: () => void; aoSalvar: () => void; informarPrazo: () => void }) {
  const { avisar } = useRadar(), [r, setR] = useState<Linha | null>(null), [erro, setErro] = useState(""), [ocupado, setOcupado] = useState(false);
  useEffect(() => { let vivo = true; api(`/salic/projetos/${p.id}`, { metodo: "POST" }).then((x) => vivo && setR(x), (e) => vivo && setErro(e.message)); return () => { vivo = false; }; }, [p.id]);
  const mostra = (k: string, x: unknown) => x == null ? <span className="ausente">Não informado</span> : k.startsWith("valor") ? reais(x as number) : data(x as string);
  const faltaPrazo = p.situacao === "em_captacao" && !p.captacao_fim;
  const aplicar = async () => { setOcupado(true); try { await api(`/salic/projetos/${p.id}/aplicar`, { metodo: "POST" }); aoSalvar(); if (faltaPrazo) informarPrazo(); else { avisar("Dados do SALIC aplicados."); fechar(); } } catch (e: any) { setErro(e.message); setOcupado(false); } };
  return <Dialogo titulo="Consulta ao SALIC" fechar={fechar} largo><div className="dialogo-corpo">{erro && <p className="erro" role="alert">{erro}</p>}{!r ? !erro && <p>Consultando o SALIC…</p> : <>
    <dl className="ficha"><div><dt>Nome no SALIC</dt><dd>{r.salic.nome}</dd></div><div><dt>Proponente</dt><dd>{r.salic.proponente}</dd></div><div><dt>Situação no SALIC</dt><dd>{r.salic.situacao}</dd></div></dl>
    <Tabela linhas={r.comparacao} chave={(c) => c.campo} colunas={[{ titulo: "Dado", valor: (c) => c.rotulo }, { titulo: "No Radar", valor: (c) => mostra(c.campo, c.radar) }, { titulo: "No SALIC", valor: (c) => mostra(c.campo, c.salic) }, { titulo: "Resultado", valor: (c) => c.igual ? "Igual" : <strong>Diferente</strong> }]} />
    {faltaPrazo && <p>O SALIC não informa o fim do prazo de captação nesta consulta. Depois de aplicar, informe a data que consta na portaria de autorização.</p>}
    <div className="dialogo-acoes"><Externo href={r.endereco}>Registro oficial</Externo><button className="botao secundario" onClick={fechar}>Fechar sem alterar</button><button className="botao" disabled={ocupado} onClick={aplicar}>Aplicar dados do SALIC</button></div></>}</div></Dialogo>;
}

export function Projeto() {
  const { id } = useParams(), { meta } = useRadar(), v = meta.vocabulario, editor = useEditor(), ir = useNavigate();
  const { dados: p, erro, recarregar } = useApi<Linha>(`/projetos/${id}`), desp = useApi<Linha[]>(`/despesas?projeto_id=${id}`);
  const [t, setT] = useState<{ tipo: string; l?: Linha } | null>(null);
  if (!p) return <Estado erro={erro} />;
  const d = desp.dados ?? [];
  return <><Cabecalho voltar={{ para: "/projetos", rotulo: "Projetos" }} titulo={p.nome} sub={`${rot(v.mecanismos, p.mecanismo)}${p.pronac ? `, PRONAC ${p.pronac}` : ""}`} acoes={editor && <>{p.mecanismo === "rouanet" && <>{p.pronac && <button className="botao" onClick={() => setT({ tipo: "consultar" })}>Consultar o SALIC</button>}<button className={p.pronac ? "botao secundario" : "botao"} onClick={() => setT({ tipo: "salic" })}>Registrar conferência</button></>}<button className="botao secundario" onClick={() => setT({ tipo: "editar" })}>Editar</button><button className="botao secundario" onClick={() => setT({ tipo: "excluir" })}>Excluir</button></>} />
    {p.salic_pendente && <div className="aviso">A conferência deste projeto no SALIC ainda não foi concluída. O envio de propostas fica bloqueado até a conferência. <Externo href="https://salic.cultura.gov.br">Abrir o SALIC</Externo></div>}
    {p.captacao_encerrada && <div className="aviso aviso-info">A captação deste projeto está concluída. Ele não pode ser oferecido a novos patrocinadores, e suas despesas financiadas não podem ser pedidas em outro projeto.</div>}
    <div className="indicadores"><div><b>{reais(p.valor_aprovado) || "–"}</b><span>Aprovado</span></div><div><b>{reais(p.valor_captado) || "–"}</b><span>Captado</span></div><div><b>{p.saldo_captacao == null ? "–" : reais(p.saldo_captacao)}</b><span>Saldo a captar</span></div><div><b>{p.captacao_encerrada ? "–" : p.dias_captacao ?? "–"}</b><span>Dias para captar</span><small>{p.captacao_fim ? `até ${data(p.captacao_fim)}` : "Prazo não informado"}</small></div></div>
    {!p.captacao_encerrada && <p style={{ marginBottom: 20 }}><Link to={`/compatibilidade?projeto=${p.id}`}>Ver oportunidades compatíveis com este projeto</Link></p>}
    <section className="painel"><div className="painel-topo"><h2>Despesas</h2>{editor && <button className="botao secundario pequeno" onClick={() => setT({ tipo: "despesa" })}>Incluir despesa</button>}</div>{d.length ? <Tabela linhas={d} colunas={[{ titulo: "Descrição", valor: (x) => <>{x.descricao}{x.justificativa_distincao && <small>Distinta de despesa já financiada: {x.justificativa_distincao}</small>}</> }, { titulo: "Quantidade", num: true, valor: (x) => x.quantidade ?? "" }, { titulo: "Valor", num: true, valor: (x) => reais(x.valor) || <span className="ausente">Não informado</span> }, { titulo: "Situação", valor: (x) => <Selo valor={x.situacao}>{rot(v.situacoesDespesa, x.situacao)}</Selo> }, ...(editor ? [{ titulo: "Ações", valor: (x: Linha) => <><button className="link" onClick={() => setT({ tipo: "despesa", l: x })}>Editar</button>{" "}<button className="link" onClick={() => setT({ tipo: "excluir-despesa", l: x })}>Excluir</button></> }] : [])]} /> : <Estado vazio="Nenhuma despesa cadastrada. Cadastre as já financiadas para que o sistema impeça pedidos em duplicidade." />}</section>
    {p.salic && <section className="painel"><h2>Situação no SALIC</h2><p>{p.salic.situacao} <small>(consulta de {dataHora(p.salic_consultado_em)})</small></p>{p.salic.captacoes.length ? <Tabela linhas={p.salic.captacoes} chave={(_, i) => i} colunas={[{ titulo: "Patrocinador", valor: (c) => c.patrocinador }, { titulo: "Data", valor: (c) => data(c.data) }, { titulo: "Valor", num: true, valor: (c) => reais(c.valor) }]} /> : <p>Nenhuma captação registrada de empresas.</p>}</section>}
    <Ficha entidade="projetos" l={p} /><section className="painel"><h2>Histórico</h2><Historico itens={p.auditoria} /></section>
    {t?.tipo === "editar" && <Formulario entidade="projetos" registro={p} fechar={() => setT(null)} aoSalvar={recarregar} />}
    {t?.tipo === "consultar" && <ConferirSalic p={p} fechar={() => { setT(null); recarregar(); }} aoSalvar={recarregar} informarPrazo={() => setT({ tipo: "salic" })} />}
    {t?.tipo === "salic" && <Formulario entidade="projetos" registro={p} titulo="Conferência no SALIC" somente={["pronac", "situacao", "valor_aprovado", "valor_captado", "captacao_fim", "execucao_inicio", "execucao_fim", "salic_confirmado_em", "salic_observacao"]} fixos={{ salic_confirmado_em: meta.hoje }} fechar={() => setT(null)} aoSalvar={recarregar} />}
    {t?.tipo === "despesa" && <Formulario entidade="despesas" registro={t.l} fixos={{ projeto_id: p.id }} fechar={() => setT(null)} aoSalvar={desp.recarregar} />}
    {t?.tipo === "excluir-despesa" && <Confirmar titulo="Excluir despesa" texto={`“${t.l!.descricao}” será excluída.`} acao="Excluir" fechar={() => setT(null)} aoConfirmar={async () => { await api(`/despesas/${t.l!.id}`, { metodo: "DELETE" }); desp.recarregar(); }} />}
    {t?.tipo === "excluir" && <Confirmar titulo="Excluir projeto" texto={`“${p.nome}” e suas despesas serão excluídos.`} acao="Excluir" fechar={() => setT(null)} aoConfirmar={async () => { await api(`/projetos/${p.id}`, { metodo: "DELETE" }); ir("/projetos"); }} />}</>;
}

const nomeClasse: Record<string, string> = { alta: "Alta", media: "Média", baixa: "Baixa" };
const nomeRes: Record<string, [string, string]> = { atende: ["Atende", "aberto"], parcial: ["Em parte", "futuro"], nao_atende: ["Não atende", "recusada"], sem_dados: ["Sem dados", "encerrado"] };
export function Compatibilidade() {
  const { f, mudar } = useFiltros(), projetos = useApi<Linha[]>("/projetos");
  const pid = f("projeto") || String(projetos.dados?.find((p) => !p.captacao_encerrada)?.id ?? projetos.dados?.[0]?.id ?? "");
  const { dados, erro } = useApi<Linha[]>(pid ? `/compatibilidade/${pid}${f("encerrados") ? "?encerrados=1" : ""}` : null);
  const l = (dados ?? []).filter((a) => (!f("classe") || a.classificacao === f("classe")) && (!f("alvo") || a.alvo === f("alvo")));
  return <><Cabecalho titulo="Compatibilidade" sub="Aderência alta exige mecanismo e área musical confirmados, dados suficientes e verificação na fonte oficial." />
    <div className="filtros"><label className="filtro busca"><span>Projeto</span><select value={pid} onChange={(e) => mudar("projeto")(e.target.value)}>{projetos.dados?.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label><Filtro rotulo="Aderência" valor={f("classe")} mudar={mudar("classe")} opcoes={Object.entries(nomeClasse).map(([valor, rotulo]) => ({ valor, rotulo }))} /><Filtro rotulo="Tipo" valor={f("alvo")} mudar={mudar("alvo")} opcoes={[{ valor: "edital", rotulo: "Editais" }, { valor: "empresa", rotulo: "Empresas" }]} /><label className="marcar"><input type="checkbox" checked={Boolean(f("encerrados"))} onChange={(e) => mudar("encerrados")(e.target.checked ? "1" : "")} /> Incluir encerrados</label></div>
    {projetos.dados && !projetos.dados.length ? <Estado vazio="Cadastre um projeto para comparar." /> : !dados ? <Estado erro={erro} /> : !l.length ? <Estado vazio="Nenhuma oportunidade com esses filtros." /> : l.map((a) => <section key={`${a.alvo}${a.alvo_id}`} className="painel"><div className="painel-topo"><div><h2><Link to={`/${a.alvo === "edital" ? "editais" : "empresas"}/${a.alvo_id}`}>{a.nome}</Link></h2><small>{a.alvo === "edital" ? `Edital, ${a.instituicao}` : `Empresa${a.instituicao ? `, ${a.instituicao}` : ""}`}</small></div><Selo valor={a.classificacao}>Aderência {nomeClasse[a.classificacao].toLowerCase()}</Selo></div><p style={{ maxWidth: "85ch" }}>{a.justificativa}</p>
      <details style={{ marginTop: 10 }}><summary>Critérios avaliados ({a.pontuacao} pontos, {a.completude}% com dados)</summary><ul className="criterios">{a.criterios.map((c: Linha) => <li key={c.nome}><strong>{c.nome}</strong><span><Selo valor={nomeRes[c.resultado][1]}>{nomeRes[c.resultado][0]}</Selo></span><span>{c.justificativa}</span></li>)}</ul></details></section>)}</>;
}

export function Contatos() {
  const { meta } = useRadar(), v = meta.vocabulario, editor = useEditor(), ir = useNavigate(), { f, mudar, limpar, ativo } = useFiltros(), [novo, setNovo] = useState(false);
  const { dados, erro } = useApi<Linha[]>("/relacionamentos");
  const l = (dados ?? []).filter((c) => (!f("status") || c.status === f("status")) && (!f("q") || plano(`${c.empresa} ${c.projeto ?? ""} ${c.proxima_acao ?? ""}`).includes(plano(f("q")))));
  return <><Cabecalho titulo="Contatos com patrocinadores" sub="Do acompanhamento mais próximo ao mais distante." acoes={editor && <button className="botao" onClick={() => setNovo(true)}>Incluir contato</button>} />
    <div className="filtros"><Busca valor={f("q")} mudar={mudar("q")} /><Filtro rotulo="Status" valor={f("status")} mudar={mudar("status")} opcoes={v.statusCrm} />{ativo && <button className="link" onClick={limpar}>Limpar filtros</button>}</div>
    {!dados ? <Estado erro={erro} /> : !l.length ? <Estado vazio={ativo ? "Nenhum contato com esses filtros." : "Nenhum contato registrado. Comece por uma empresa com aderência ao projeto."} /> : <Tabela linhas={l} colunas={[{ titulo: "Empresa", valor: (c) => <><Link to={`/contatos/${c.id}`}>{c.empresa}</Link><small>{c.projeto ?? "Sem projeto definido"}</small></> }, { titulo: "Status", valor: (c) => <Selo valor={c.status}>{rot(v.statusCrm, c.status)}</Selo> }, { titulo: "Próxima ação", valor: (c) => c.proxima_acao ?? <span className="ausente">Não definida</span> }, { titulo: "Acompanhar em", valor: (c) => c.data_acompanhamento ? <span className={c.data_acompanhamento < meta.hoje ? "vencida" : ""}>{data(c.data_acompanhamento)}{c.data_acompanhamento < meta.hoje && " (atrasado)"}</span> : "" }, { titulo: "Valor solicitado", num: true, valor: (c) => reais(c.valor_solicitado) }]} />}
    {novo && <Formulario entidade="relacionamentos" preencher={{ status: "identificada" }} fechar={() => setNovo(false)} aoSalvar={(c) => ir(`/contatos/${c.id}`)} />}</>;
}

export function Contato() {
  const { id } = useParams(), { meta: { vocabulario: v, hoje } } = useRadar(), editor = useEditor(), ir = useNavigate();
  const { dados: c, erro, recarregar } = useApi<Linha>(`/relacionamentos/${id}`), inter = useApi<Linha[]>(`/interacoes?relacionamento_id=${id}`), prop = useApi<Linha[]>(`/propostas?relacionamento_id=${id}`);
  const [t, setT] = useState<{ tipo: string; l?: Linha } | null>(null);
  if (!c) return <Estado erro={erro} />;
  return <><Cabecalho voltar={{ para: "/contatos", rotulo: "Contatos" }} titulo={c.empresa} sub={c.projeto ?? "Sem projeto definido"} acoes={editor && <><button className="botao" onClick={() => setT({ tipo: "interacoes" })}>Registrar comunicação</button><button className="botao secundario" onClick={() => setT({ tipo: "propostas" })}>Registrar proposta</button><button className="botao secundario" onClick={() => setT({ tipo: "editar" })}>Editar</button><button className="botao secundario" onClick={() => setT({ tipo: "excluir" })}>Excluir</button></>} />
    <div className="painel meta" style={{ gap: "14px 32px", color: "inherit" }}><Selo valor={c.status}>{rot(v.statusCrm, c.status)}</Selo><Link to={`/empresas/${c.empresa_id}`}>Ficha da empresa</Link>{c.projeto_id && <Link to={`/projetos/${c.projeto_id}`}>Projeto</Link>}{c.edital_id && <Link to={`/editais/${c.edital_id}`}>{c.edital}</Link>}</div>
    <div className="colunas"><section className="painel"><h2>Histórico de comunicação</h2>{inter.dados?.length ? <ul className="lista">{inter.dados.map((i) => <li key={i.id}><strong>{data(i.data)}</strong>, {rot(v.tiposInteracao, i.tipo).toLowerCase()}<div style={{ whiteSpace: "pre-line" }}>{i.resumo}</div></li>)}</ul> : <Estado vazio="Nenhuma comunicação registrada." />}</section>
      <section className="painel"><h2>Propostas</h2>{prop.dados?.length ? <ul className="lista">{prop.dados.map((x) => <li key={x.id}><strong>{x.documento}</strong><div className="meta">enviada em {data(x.data_envio)}{x.valor_solicitado != null && <span>{reais(x.valor_solicitado)}</span>}<Selo valor={x.resultado}>{rot(v.resultadosProposta, x.resultado)}</Selo>{editor && <button className="link" onClick={() => setT({ tipo: "propostas", l: x })}>Atualizar</button>}</div>{x.resposta}</li>)}</ul> : <Estado vazio="Nenhuma proposta enviada." />}</section></div>
    <Ficha entidade="relacionamentos" l={c} ocultar={["status"]} /><section className="painel"><h2>Alterações do registro</h2><Historico itens={c.auditoria} /></section>
    {t?.tipo === "editar" && <Formulario entidade="relacionamentos" registro={c} fechar={() => setT(null)} aoSalvar={recarregar} />}
    {t && ["interacoes", "propostas"].includes(t.tipo) && <Formulario entidade={t.tipo} registro={t.l} fixos={{ relacionamento_id: c.id }} preencher={t.tipo === "propostas" ? { data_envio: hoje, resultado: "enviada" } : { data: hoje }} fechar={() => setT(null)} aoSalvar={() => { inter.recarregar(); prop.recarregar(); recarregar(); }} key={t.tipo + hoje} />}
    {t?.tipo === "excluir" && <Confirmar titulo="Excluir contato" texto="O contato, os dados pessoais, as comunicações e as propostas serão apagados." acao="Excluir" fechar={() => setT(null)} aoConfirmar={async () => { await api(`/relacionamentos/${c.id}`, { metodo: "DELETE" }); ir("/contatos"); }} />}</>;
}

export function Calendario() {
  const { meta } = useRadar(), editor = useEditor();
  const [mes, setMes] = useState(meta.hoje.slice(0, 7)), [form, setForm] = useState<Linha | null | true>(null), [apagar, setApagar] = useState<Linha | null>(null);
  const [a, m] = mes.split("-").map(Number);
  const prim = new Date(Date.UTC(a, m - 1, 1)), ini = new Date(prim); ini.setUTCDate(1 - prim.getUTCDay());
  const semanas = Math.ceil((prim.getUTCDay() + new Date(Date.UTC(a, m, 0)).getUTCDate()) / 7);
  const dias = Array.from({ length: semanas * 7 }, (_, i) => { const d = new Date(ini); d.setUTCDate(d.getUTCDate() + i); return d.toISOString().slice(0, 10); });
  const { dados, erro, recarregar } = useApi<Linha[]>(`/calendario?de=${dias[0]}&ate=${dias.at(-1)}`), ev = useApi<Linha[]>("/eventos");
  const mudar = (n: number) => setMes(new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7));
  const lista = (dados ?? []).filter((x) => x.data.startsWith(mes));
  const manuais = (ev.dados ?? []).filter((x) => x.data.startsWith(mes));
  const refazer = () => { recarregar(); ev.recarregar(); };
  return <><Cabecalho titulo="Calendário" sub={prim.toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" })} acoes={<><button className="botao secundario" onClick={() => mudar(-1)}>← Anterior</button><button className="botao secundario" onClick={() => setMes(meta.hoje.slice(0, 7))}>Hoje</button><button className="botao secundario" onClick={() => mudar(1)}>Seguinte →</button>{editor && <button className="botao" onClick={() => setForm(true)}>Incluir data</button>}</>} />
    {erro ? <Estado erro={erro} /> : <><div className="mes">{["dom", "seg", "ter", "qua", "qui", "sex", "sáb"].map((d) => <b key={d}>{d}</b>)}{dias.map((d) => { const x = (dados ?? []).filter((e) => e.data === d); return <div key={d} className={`dia ${d.startsWith(mes) ? "" : "fora"} ${d === meta.hoje ? "hoje" : ""}`}><span>{Number(d.slice(8))}</span>{x.slice(0, 3).map((e, i) => <Link key={i} to={e.link} className={e.grupo} title={`${e.tipo}: ${e.titulo}${e.confirmado ? "" : " (a confirmar)"}`}>{e.titulo}</Link>)}{x.length > 3 && <small>mais {x.length - 3}</small>}</div>; })}</div>
      <section className="painel"><h2>Datas do mês</h2>{lista.length ? <ul className="lista">{lista.map((p, i) => <li key={i} className="prazo"><DataCurta d={p.data} /><div><Link to={p.link}>{p.titulo}</Link><br /><small>{p.tipo}{p.data_fim && ` até ${data(p.data_fim)}`}{!p.confirmado && " (a confirmar)"}</small></div></li>)}</ul> : <Estado vazio="Nenhuma data neste mês." />}</section>
      {editor && manuais.length > 0 && <section className="painel"><h2>Datas incluídas pela equipe</h2><ul className="lista">{manuais.map((x) => <li key={x.id}>{data(x.data)}: {x.titulo} <button className="link" onClick={() => setForm(x)}>Editar</button> <button className="link" onClick={() => setApagar(x)}>Excluir</button></li>)}</ul></section>}</>}
    {form && <Formulario entidade="eventos" registro={form === true ? undefined : form} fechar={() => setForm(null)} aoSalvar={refazer} />}
    {apagar && <Confirmar titulo="Excluir data" texto={`“${apagar.titulo}” será excluída do calendário.`} acao="Excluir" fechar={() => setApagar(null)} aoConfirmar={async () => { await api(`/eventos/${apagar.id}`, { metodo: "DELETE" }); refazer(); }} />}</>;
}
