import { useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api, data, plano, reais, rot, useApi, useEditor, useRadar, type Linha } from "../api.ts";
import { Busca, Cabecalho, Confirmar, Dialogo, Estado, Externo, Ficha, Filtro, Formulario, Historico, Selo, Tabela, Verificacao } from "../componentes.tsx";

const contem = (l: Linha, q: string, ks: string[]) => !q || plano(ks.map((k) => l[k] ?? "").join(" ")).includes(plano(q));
const nomes = (o: any[], xs: string[]) => xs.map((x) => rot(o, x)).join(", ");

export function useFiltros() {
  const [p, set] = useSearchParams();
  return { f: (k: string) => p.get(k) ?? "", mudar: (k: string) => (v: string) => set((a) => { const n = new URLSearchParams(a); v ? n.set(k, v) : n.delete(k); return n; }, { replace: true }), limpar: () => set({}, { replace: true }), ativo: [...p.keys()].length > 0 };
}

export function Editais() {
  const { meta: { vocabulario: v } } = useRadar(), editor = useEditor();
  const { dados, erro } = useApi<Linha[]>("/editais");
  const { f, mudar, limpar, ativo } = useFiltros(), ir = useNavigate();
  const [novo, setNovo] = useState(false);
  const ordem = v.situacoesEdital.map((x) => x.valor);
  const l = useMemo(() => (dados ?? []).filter((e) => contem(e, f("q"), ["nome", "instituicao", "descricao", "objetivo"]) && (!f("situacao") || e.situacao === f("situacao")) && (!f("mecanismo") || e.mecanismos.includes(f("mecanismo"))) && (!f("area") || e.areas.includes(f("area"))) && (!f("abrangencia") || e.abrangencia === f("abrangencia"))
    && (!f("local") || (f("local") === "poa" ? plano(`${e.municipio ?? ""}`).includes("porto alegre") : (e.ufs ?? "").includes("RS")) || (f("alcance") === "1" && e.abrangencia === "nacional" && !e.ufs)))
    .sort((a, b) => ordem.indexOf(a.situacao) - ordem.indexOf(b.situacao) || (a.data_encerramento ?? "9").localeCompare(b.data_encerramento ?? "9")), [dados, f]);
  return <>
    <Cabecalho titulo="Editais" sub="“Aberto” só aparece quando o prazo foi conferido na fonte oficial." acoes={editor && <button className="botao" onClick={() => setNovo(true)}>Incluir edital</button>} />
    <div className="filtros"><Busca valor={f("q")} mudar={mudar("q")} /><Filtro rotulo="Situação" valor={f("situacao")} mudar={mudar("situacao")} opcoes={v.situacoesEdital} /><Filtro rotulo="Mecanismo" valor={f("mecanismo")} mudar={mudar("mecanismo")} opcoes={v.mecanismos} /><Filtro rotulo="Área" valor={f("area")} mudar={mudar("area")} opcoes={v.areas} /><Filtro rotulo="Abrangência" valor={f("abrangencia")} mudar={mudar("abrangencia")} opcoes={v.abrangencias} /><Filtro rotulo="Local" valor={f("local")} mudar={mudar("local")} opcoes={[{ valor: "rs", rotulo: "Rio Grande do Sul" }, { valor: "poa", rotulo: "Porto Alegre" }]} />
      {f("local") && <label className="marcar"><input type="checkbox" checked={f("alcance") === "1"} onChange={(e) => mudar("alcance")(e.target.checked ? "1" : "")} /> Incluir nacionais</label>}{ativo && <button className="link" onClick={limpar}>Limpar filtros</button>}</div>
    {!dados ? <Estado erro={erro} /> : !l.length ? <Estado vazio={ativo ? "Nenhum edital com esses filtros." : "Nenhum edital cadastrado."} /> : <Tabela linhas={l} colunas={[
      { titulo: "Edital", valor: (e) => <><Link to={`/editais/${e.id}`}>{e.nome}</Link><small>{e.instituicao}</small></> },
      { titulo: "Situação", valor: (e) => <Selo valor={e.situacao}>{rot(v.situacoesEdital, e.situacao)}</Selo> },
      { titulo: "Inscrições", valor: (e) => e.data_encerramento ? <>{e.situacao === "futuro" && e.data_abertura ? `${data(e.data_abertura)} ` : ""}até {data(e.data_encerramento)}{e.dias_restantes != null && <small>{e.dias_restantes === 0 ? "encerra hoje" : `faltam ${e.dias_restantes} dias`}</small>}</> : e.fluxo_continuo ? "Fluxo contínuo" : e.data_abertura ? `a partir de ${data(e.data_abertura)}` : <span className="ausente">Não informado</span> },
      { titulo: "Mecanismo", valor: (e) => nomes(v.mecanismos, e.mecanismos) }, { titulo: "Máximo por projeto", num: true, valor: (e) => reais(e.valor_maximo) || <span className="ausente">Não informado</span> }, { titulo: "Verificação", valor: (e) => <Verificacao l={e} /> },
    ]} />}
    {novo && <Formulario entidade="editais" fechar={() => setNovo(false)} aoSalvar={(e) => ir(`/editais/${e.id}`)} />}
  </>;
}

function AcoesVerificar({ entidade, l, recarregar, para }: { entidade: string; l: Linha; recarregar: () => void; para: string }) {
  const [t, setT] = useState<"" | "editar" | "verificar" | "excluir">(""), { meta } = useRadar(), ir = useNavigate(), editor = useEditor();
  if (!editor) return null;
  return <><button className="botao" onClick={() => setT("verificar")}>Registrar verificação</button><button className="botao secundario" onClick={() => setT("editar")}>Editar</button><button className="botao secundario" onClick={() => setT("excluir")}>Excluir</button>
    {t === "editar" && <Formulario entidade={entidade} registro={l} fechar={() => setT("")} aoSalvar={recarregar} />}
    {t === "verificar" && <Formulario entidade={entidade} registro={l} titulo="Registrar verificação" somente={entidade === "editais" ? ["data_abertura", "data_encerramento", "link_oficial", "confianca", "ultima_verificacao"] : ["canal", "canal_inscricao", "fonte_url", "confianca", "ultima_verificacao"]} fixos={{ ultima_verificacao: meta.hoje }} fechar={() => setT("")} aoSalvar={recarregar} />}
    {t === "excluir" && <Confirmar titulo="Excluir registro" texto={`“${l.nome}” será excluído. O histórico da exclusão é mantido.`} acao="Excluir" fechar={() => setT("")} aoConfirmar={async () => { await api(`/${entidade}/${l.id}`, { metodo: "DELETE" }); ir(para); }} />}</>;
}

export function Edital() {
  const { id } = useParams(), { meta: { vocabulario: v } } = useRadar();
  const { dados: e, erro, recarregar } = useApi<Linha>(`/editais/${id}`);
  if (!e) return <Estado erro={erro} />;
  return <>
    <Cabecalho voltar={{ para: "/editais", rotulo: "Editais" }} titulo={e.nome} sub={e.instituicao} acoes={<AcoesVerificar entidade="editais" l={e} recarregar={recarregar} para="/editais" />} />
    <div className="painel meta" style={{ gap: "14px 32px", color: "inherit", alignItems: "flex-start" }}><Selo valor={e.situacao}>{rot(v.situacoesEdital, e.situacao)}{e.dias_restantes != null && `: ${e.dias_restantes} dia(s)`}</Selo><Verificacao l={e} /><Externo href={e.link_oficial}>Página oficial</Externo><Externo href={e.regulamento}>Regulamento</Externo></div>
    {e.confianca !== "confirmado_oficial" && <div className="aviso">As informações abaixo ainda não foram conferidas na página oficial. Confira antes de usar em uma proposta.</div>}
    <Ficha entidade="editais" l={e} /><section className="painel"><h2>Histórico</h2><Historico itens={e.auditoria} /></section>
  </>;
}

/** O SALIC usa a razão social: compara pelas palavras do nome cadastrado. */
const mesmaEmpresa = (cadastro: string, razao: string) => { const r = new Set(plano(razao).split(/[^a-z0-9]+/)), c = plano(cadastro.replace(/\(.*?\)/g, "")).split(/[^a-z0-9]+/).filter((x) => x.length > 1); return c.length > 0 && c.every((x) => r.has(x)); };

function PesquisaSalic({ fechar, existentes, aoIncluir }: { fechar: () => void; existentes: Linha[]; aoIncluir: () => void }) {
  const { avisar } = useRadar(), [q, setQ] = useState("orquestra jovem"), [uf, setUf] = useState("RS"), [r, setR] = useState<Linha | null>(null), [erro, setErro] = useState(""), [ocupado, setOcupado] = useState(false), [feitos, setFeitos] = useState<string[]>([]);
  const buscar = async (e: FormEvent) => { e.preventDefault(); setOcupado(true); setErro(""); setR(null); try { setR(await api(`/salic/patrocinadores?${new URLSearchParams({ q, uf })}`)); } catch (x: any) { setErro(x.message); } setOcupado(false); };
  const incluir = async (p: Linha) => {
    setOcupado(true); setErro("");
    try {
      const e = await api("/empresas", { corpo: { nome: p.nome, canal: "sem_canal", confianca: "nao_confirmado", mecanismos: ["rouanet"], areas: [], fonte_url: p.projetos[0].fonte, observacoes: "Incluída a partir de patrocínios registrados no SALIC. Falta pesquisar site, contato e forma de recebimento de propostas." } });
      for (const x of p.projetos) await api("/apoios", { corpo: { empresa_id: e.id, projeto_apoiado: `${x.nome} (PRONAC ${x.pronac})`, ano: x.ano, mecanismo: "rouanet", descricao: `${reais(x.valor)} registrados no SALIC.`, fonte_url: x.fonte } });
      setFeitos((l) => [...l, p.nome]); avisar("Empresa incluída com os apoios registrados no SALIC."); aoIncluir();
    } catch (x: any) { setErro(x.message); }
    setOcupado(false);
  };
  return <Dialogo titulo="Pesquisar patrocinadores no SALIC" fechar={fechar} largo><div className="dialogo-corpo">
    <p>Encontra empresas que já patrocinaram, pela Lei Rouanet, projetos com o termo no nome. Ter patrocinado não significa que a empresa esteja recebendo propostas.</p>
    <form className="filtros" onSubmit={buscar}><label className="filtro busca"><span>Termo no nome do projeto</span><input value={q} onChange={(e) => setQ(e.target.value)} minLength={4} maxLength={80} required /></label><label className="filtro"><span>UF</span><input value={uf} onChange={(e) => setUf(e.target.value.toUpperCase())} maxLength={2} size={4} /></label><button className="botao" disabled={ocupado}>{ocupado && !r ? "Pesquisando…" : "Pesquisar"}</button></form>
    {erro && <p className="erro" role="alert">{erro}</p>}
    {r && <><p>{r.encontrados ? `${r.encontrados} projeto(s) com captação; ${r.analisados} mais recente(s) analisado(s).${r.falhas ? ` ${r.falhas} não responderam.` : ""}` : "Nenhum projeto com captação encontrado."}</p>
      {r.patrocinadores.length > 0 && <Tabela linhas={r.patrocinadores} chave={(p) => p.nome} colunas={[{ titulo: "Empresa", valor: (p) => p.nome }, { titulo: "Projetos patrocinados", valor: (p) => p.projetos.map((x: Linha) => <div key={x.pronac}><Externo href={x.fonte}>{x.nome}</Externo><small>{x.municipio}{x.ano ? `, ${x.ano}` : ""}, {reais(x.valor)}</small></div>) }, { titulo: "Total", num: true, valor: (p) => reais(p.total) }, { titulo: "Ação", valor: (p) => feitos.includes(p.nome) || existentes.some((e) => mesmaEmpresa(e.nome, p.nome)) ? "Já cadastrada" : <button className="link" disabled={ocupado} onClick={() => incluir(p)}>Incluir</button> }]} />}</>}</div>
  </Dialogo>;
}

export function Empresas() {
  const { meta: { vocabulario: v } } = useRadar(), editor = useEditor(), ir = useNavigate();
  const { dados, erro, recarregar } = useApi<Linha[]>("/empresas"), [salic, setSalic] = useState(false);
  const { f, mudar, limpar, ativo } = useFiltros(), [novo, setNovo] = useState(false);
  const l = (dados ?? []).filter((e) => contem(e, f("q"), ["nome", "setor", "localizacao", "historico"]) && (!f("canal") || e.canal === f("canal")) && (!f("mecanismo") || e.mecanismos.includes(f("mecanismo"))) && (!f("area") || e.areas.includes(f("area"))) && (!f("apoio") || (f("apoio") === "sim") === e.apoios_comprovados > 0));
  return <>
    <Cabecalho titulo="Empresas e patrocinadores" sub="Constar da lista não significa que a empresa esteja recebendo propostas." acoes={editor && <><button className="botao" onClick={() => setNovo(true)}>Incluir empresa</button><button className="botao secundario" onClick={() => setSalic(true)}>Pesquisar no SALIC</button></>} />
    <div className="filtros"><Busca valor={f("q")} mudar={mudar("q")} /><Filtro rotulo="Forma de recebimento" valor={f("canal")} mudar={mudar("canal")} opcoes={v.canais} /><Filtro rotulo="Mecanismo" valor={f("mecanismo")} mudar={mudar("mecanismo")} opcoes={v.mecanismos} /><Filtro rotulo="Área" valor={f("area")} mudar={mudar("area")} opcoes={v.areas} /><Filtro rotulo="Apoio documentado" valor={f("apoio")} mudar={mudar("apoio")} opcoes={[{ valor: "sim", rotulo: "Sim" }, { valor: "nao", rotulo: "Não" }]} />{ativo && <button className="link" onClick={limpar}>Limpar filtros</button>}</div>
    {!dados ? <Estado erro={erro} /> : !l.length ? <Estado vazio={ativo ? "Nenhuma empresa com esses filtros." : "Nenhuma empresa cadastrada."} /> : <Tabela linhas={l} colunas={[
      { titulo: "Empresa", valor: (e) => <><Link to={`/empresas/${e.id}`}>{e.nome}</Link><small>{[e.setor, e.localizacao].filter(Boolean).join(", ")}</small></> }, { titulo: "Forma de recebimento", valor: (e) => <Selo valor={e.canal}>{rot(v.canais, e.canal)}</Selo> },
      { titulo: "Mecanismos", valor: (e) => nomes(v.mecanismos, e.mecanismos) || <span className="ausente">Não informado</span> }, { titulo: "Apoios com fonte", num: true, valor: (e) => e.apoios_comprovados }, { titulo: "Verificação", valor: (e) => <Verificacao l={e} /> },
    ]} />}
    {salic && <PesquisaSalic existentes={dados ?? []} aoIncluir={recarregar} fechar={() => setSalic(false)} />}
    {novo && <Formulario entidade="empresas" fechar={() => setNovo(false)} aoSalvar={(e) => ir(`/empresas/${e.id}`)} />}
  </>;
}

export function Empresa() {
  const { id } = useParams(), { meta: { vocabulario: v } } = useRadar(), editor = useEditor(), ir = useNavigate();
  const { dados: e, erro, recarregar } = useApi<Linha>(`/empresas/${id}`), apoios = useApi<Linha[]>(`/apoios?empresa_id=${id}`), contatos = useApi<Linha[]>("/relacionamentos");
  const [t, setT] = useState<"" | "apoio" | "contato">("");
  if (!e) return <Estado erro={erro} />;
  const cs = (contatos.dados ?? []).filter((c) => c.empresa_id === e.id);
  return <>
    <Cabecalho voltar={{ para: "/empresas", rotulo: "Empresas" }} titulo={e.nome} sub={[e.setor, e.localizacao].filter(Boolean).join(", ")} acoes={<AcoesVerificar entidade="empresas" l={e} recarregar={recarregar} para="/empresas" />} />
    <div className="painel meta" style={{ gap: "14px 32px", color: "inherit", alignItems: "flex-start" }}><Selo valor={e.canal}>{rot(v.canais, e.canal)}</Selo><Verificacao l={e} /><Externo href={e.site}>Site oficial</Externo><Externo href={e.canal_inscricao}>Canal de inscrição</Externo></div>
    <div className="colunas">
      <section className="painel"><div className="painel-topo"><h2>Projetos já apoiados</h2>{editor && <button className="botao secundario pequeno" onClick={() => setT("apoio")}>Incluir apoio</button>}</div>{apoios.dados?.length ? <ul className="lista">{apoios.dados.map((a) => <li key={a.id}><strong>{a.projeto_apoiado}</strong>{a.ano && ` (${a.ano})`}<div>{a.descricao}</div><small><Externo href={a.fonte_url}>Fonte</Externo></small></li>)}</ul> : <Estado vazio="Nenhum apoio com fonte que comprove. A empresa ainda não é patrocinadora confirmada." />}</section>
      <section className="painel"><div className="painel-topo"><h2>Contatos</h2>{editor && <button className="botao secundario pequeno" onClick={() => setT("contato")}>Iniciar contato</button>}</div>{cs.length ? <ul className="lista">{cs.map((c) => <li key={c.id}><Link to={`/contatos/${c.id}`}>{c.projeto ?? "Sem projeto definido"}</Link><div className="meta"><Selo valor={c.status}>{rot(v.statusCrm, c.status)}</Selo>{c.data_acompanhamento && `acompanhar em ${data(c.data_acompanhamento)}`}</div></li>)}</ul> : <Estado vazio="Nenhum contato registrado." />}</section>
    </div>
    <Ficha entidade="empresas" l={e} /><section className="painel"><h2>Histórico</h2><Historico itens={e.auditoria} /></section>
    {t === "apoio" && <Formulario entidade="apoios" fixos={{ empresa_id: e.id }} fechar={() => setT("")} aoSalvar={() => { apoios.recarregar(); recarregar(); }} />}
    {t === "contato" && <Formulario entidade="relacionamentos" fixos={{ empresa_id: e.id }} preencher={{ status: "identificada" }} fechar={() => setT("")} aoSalvar={(c) => ir(`/contatos/${c.id}`)} />}
  </>;
}

const explicacao: Record<string, string> = {
  edital_aberto: "Há chamada pública com prazo em andamento.", selecao_periodica: "A empresa abre seleções em épocas definidas. Fora delas, não recebe projetos.", cadastro_continuo: "Recebe projetos o ano todo por formulário ou plataforma.",
  sob_consulta: "Recebe propostas por contato direto, sem processo público definido.", programa_sem_chamada: "Patrocina cultura, mas escolhe os projetos sem chamada aberta.", sem_canal: "Nenhuma forma pública de envio foi encontrada.",
};
export function CadastroContinuo() {
  const { meta: { vocabulario: v } } = useRadar();
  const { dados, erro } = useApi<Linha[]>("/empresas"), ed = useApi<Linha[]>("/editais");
  if (!dados) return <Estado erro={erro} />;
  const fluxo = (ed.dados ?? []).filter((e) => e.fluxo_continuo && !["encerrado", "suspenso"].includes(e.situacao));
  return <><Cabecalho titulo="Cadastro contínuo e patrocínios diretos" sub="Empresas separadas pela forma como recebem projetos. Cadastro contínuo não é edital aberto." />
    {fluxo.length > 0 && <section className="painel"><h2>Editais em fluxo contínuo</h2><ul className="lista">{fluxo.map((e) => <li key={e.id}><Link to={`/editais/${e.id}`}>{e.nome}</Link> <small>{e.instituicao}</small><div><Verificacao l={e} /></div></li>)}</ul></section>}
    {["cadastro_continuo", ...v.canais.map((c) => c.valor).filter((c) => c !== "cadastro_continuo")].map((c) => { const l = dados.filter((e) => e.canal === c); return <section key={c} className="painel"><div className="painel-topo"><div><h2>{rot(v.canais, c)} ({l.length})</h2><small>{explicacao[c]}</small></div></div>{l.length ? <Tabela linhas={l} colunas={[{ titulo: "Empresa", valor: (e) => <Link to={`/empresas/${e.id}`}>{e.nome}</Link> }, { titulo: "Período", valor: (e) => e.periodo_propostas ?? <span className="ausente">Não informado</span> }, { titulo: "Canal", valor: (e) => <Externo href={e.canal_inscricao} /> }, { titulo: "Verificação", valor: (e) => <Verificacao l={e} /> }]} /> : <Estado vazio="Nenhuma empresa nesta categoria." />}</section>; })}</>;
}
