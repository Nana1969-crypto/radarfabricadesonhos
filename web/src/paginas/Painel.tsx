import { useRef, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { data, dataHora, reais, rot, useApi, useRadar, type Linha } from "../api.ts";
import { Cabecalho, Estado, Selo } from "../componentes.tsx";
import { AtualizarRadar } from "./Atualizacoes.tsx";

const meses = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const DataCurta = ({ d }: { d: string }) => <time dateTime={d}>{d.slice(8, 10)}<small>{meses[Number(d.slice(5, 7)) - 1]}</small></time>;

const Barras = ({ itens, unidade }: { itens: { valor: string; rotulo: string; n: number }[]; unidade: string }) => {
  const max = Math.max(1, ...itens.map((x) => x.n));
  return <div className="barras">{itens.map((x) => <div key={x.valor} title={`${x.rotulo}: ${x.n} ${unidade}`} className={x.n ? "" : "zero"}><span>{x.rotulo}</span><span className="trilho">{x.n > 0 && <i style={{ width: `${(100 * x.n) / max}%` }} />}</span><b>{x.n}</b></div>)}</div>;
};
const Ind = ({ n, r, s, para }: { n: ReactNode; r: string; s?: string; para: string }) => <Link to={para}><b>{n}</b><span>{r}</span>{s && <small>{s}</small>}</Link>;

export function Painel() {
  const { meta } = useRadar();
  const { dados: novo, erro, recarregar } = useApi<Linha>("/painel");
  // Mantém o painel na tela enquanto os números são recarregados.
  const guardado = useRef<Linha | null>(null);
  if (novo) guardado.current = novo;
  const d = guardado.current;
  if (!d) return <Estado erro={erro} />;
  const pend: [boolean, ReactNode][] = [
    [d.projetos.some((p: Linha) => p.salic_pendente && !p.captacao_encerrada), <>Há projeto em captação sem conferência no SALIC. <Link to="/projetos">Conferir projetos</Link></>],
    [d.a_confirmar > 0, <>{d.a_confirmar} edital(is) precisam de confirmação na fonte oficial. <Link to="/editais?situacao=a_confirmar">Ver editais</Link></>],
    [d.versoes_pendentes > 0, <>{d.versoes_pendentes} versão(ões) de norma aguardam validação. <Link to="/biblioteca">Abrir biblioteca</Link></>],
    [d.normas_sem_texto > 0, <>{d.normas_sem_texto} norma(s) ainda estão sem o texto armazenado. <Link to="/biblioteca">Abrir biblioteca</Link></>],
    [d.atrasadas.length > 0, <>Atualização automática atrasada: {d.atrasadas.map((a: Linha) => `${a.nome} (última em ${dataHora(a.em)})`).join("; ")}. Confira se o servidor ficou desligado.</>],
    [d.a_conferir > 0, <>{d.a_conferir} novidade(s) precisam de conferência. <Link to="/novidades?pendentes=1">Conferir</Link></>],
    [d.triagem > 0, <>{d.triagem} item(ns) aguardam triagem. <Link to="/monitoramento">Fazer triagem</Link></>],
  ];
  const ativas = pend.filter(([c]) => c);
  return <>
    <Cabecalho titulo="Painel" />
    <AtualizarRadar aoTerminar={recarregar} />
    <div className="indicadores">
      <Ind n={d.editais_abertos} r="Editais abertos" s={`${d.a_confirmar} a confirmar, ${d.futuros} futuros`} para="/editais" />
      <Ind n={d.continuos} r="Cadastro contínuo" s={`${d.continuos_a_confirmar} a confirmar`} para="/cadastro-continuo" />
      <Ind n={d.empresas} r="Empresas mapeadas" s={`${d.empresas_comprovadas} com apoio documentado`} para="/empresas" />
      <Ind n={d.contatos_andamento} r="Contatos em andamento" para="/contatos" />
      <Ind n={d.propostas} r="Propostas enviadas" s={`${d.respostas} com resposta`} para="/relatorios?r=propostas" />
      <Ind n={d.conquistados} r="Patrocínios conquistados" s={d.conquistados ? reais(d.valor_conquistado) : undefined} para="/relatorios?r=resultados" />
      <div className="largo"><b>{d.potencial ? reais(d.potencial.valor) : "–"}</b><span>Potencial de captação</span><small>{d.potencial ? `Soma dos tetos por projeto de ${d.potencial.base} edital(is) aberto(s) e confirmado(s)` : "Sem edital aberto confirmado com valor divulgado"}</small></div>
    </div>
    {ativas.length > 0 && <div className="aviso"><strong>Precisa da sua atenção</strong><ul>{ativas.map(([, x], i) => <li key={i}>{x}</li>)}</ul></div>}
    <div className="colunas">
      <section className="painel"><div className="painel-topo"><h2>Próximos prazos</h2><Link to="/calendario">Calendário</Link></div>
        {d.prazos.length ? <ul className="lista">{d.prazos.map((p: Linha, i: number) => <li key={i} className="prazo"><DataCurta d={p.data} /><div><Link to={p.link}>{p.titulo}</Link><br /><small>{p.tipo}{!p.confirmado && " (a confirmar)"}</small></div></li>)}</ul> : <Estado vazio="Nenhum prazo nos próximos 60 dias." />}</section>
      <section className="painel"><div className="painel-topo"><h2>Captação dos projetos</h2><Link to="/projetos">Projetos</Link></div>
        <ul className="lista">{d.projetos.map((p: Linha) => <li key={p.id}><Link to={`/projetos/${p.id}`}>{p.nome}</Link><br /><small>{rot(meta.vocabulario.situacoesProjeto, p.situacao)}</small>
          {p.valor_aprovado ? <><div className="medidor" role="img" aria-label={`Captado ${reais(p.valor_captado ?? 0)} de ${reais(p.valor_aprovado)}`}><i style={{ width: `${Math.min(100, (100 * (p.valor_captado ?? 0)) / p.valor_aprovado)}%` }} /></div><small>{reais(p.valor_captado ?? 0)} de {reais(p.valor_aprovado)}</small></> : <><br /><small>{p.valor_captado ? `Captado: ${reais(p.valor_captado)}. ` : ""}Valor aprovado não informado.</small></>}</li>)}</ul></section>
      <section className="painel"><h2>Contatos por etapa</h2>{d.funil.some((x: Linha) => x.n) ? <Barras itens={d.funil} unidade="contato(s)" /> : <Estado vazio={<>Nenhum contato registrado. <Link to="/contatos">Registrar o primeiro</Link></>} />}</section>
      <section className="painel"><h2>Oportunidades não encerradas por mecanismo</h2>{d.por_mecanismo.length ? <Barras itens={d.por_mecanismo} unidade="edital(is)" /> : <Estado vazio="Nenhuma oportunidade não encerrada." />}</section>
      <section className="painel"><div className="painel-topo"><h2>Oportunidades recentes</h2><Link to="/editais">Editais</Link></div>
        {d.recentes.length ? <ul className="lista">{d.recentes.map((e: Linha) => <li key={e.id}><Link to={`/editais/${e.id}`}>{e.nome}</Link><div className="meta"><Selo valor={e.situacao}>{rot(meta.vocabulario.situacoesEdital, e.situacao)}</Selo>{e.data_encerramento && `até ${data(e.data_encerramento)}`}</div></li>)}</ul> : <Estado vazio="Nenhuma oportunidade não encerrada." />}</section>
    </div>
  </>;
}
