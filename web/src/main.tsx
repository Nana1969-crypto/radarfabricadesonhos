import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, NavLink, Route, Routes, useLocation } from "react-router-dom";
import "@fontsource-variable/source-sans-3";
import "@fontsource-variable/source-serif-4";
import "./estilo.css";
import { api, Ctx, type Contexto, type ErroApi, type Meta, type Usuario } from "./api.ts";
import { Estado, Marca } from "./componentes.tsx";
import { Conta, Entrar } from "./paginas/Entrar.tsx";
import { Painel } from "./paginas/Painel.tsx";
import { CadastroContinuo, Edital, Editais, Empresa, Empresas } from "./paginas/Oportunidades.tsx";
import { Calendario, Compatibilidade, Contato, Contatos, Projeto, Projetos } from "./paginas/Captacao.tsx";
import { Assistentes, Biblioteca, Norma } from "./paginas/Conhecimento.tsx";
import { HistoricoAtualizacoes, Novidades } from "./paginas/Atualizacoes.tsx";
import { Administracao, Alertas, Monitoramento, Relatorios } from "./paginas/Gestao.tsx";

const menu: [string, [string, string][]][] = [
  ["Oportunidades", [["/", "Painel"], ["/novidades", "O que mudou no Radar"], ["/editais", "Editais"], ["/empresas", "Empresas"], ["/cadastro-continuo", "Cadastro contínuo"], ["/calendario", "Calendário"], ["/alertas", "Alertas"]]],
  ["Captação", [["/projetos", "Projetos"], ["/compatibilidade", "Compatibilidade"], ["/contatos", "Contatos"]]],
  ["Conhecimento", [["/biblioteca", "Biblioteca jurídica"], ["/assistentes", "Assistentes"]]],
  ["Gestão", [["/relatorios", "Relatórios"], ["/monitoramento", "Monitoramento"], ["/historico-atualizacoes", "Histórico de atualizações"], ["/administracao", "Administração"]]],
];

function Casca({ sair }: { sair: () => void }) {
  const [aberto, setAberto] = useState(false), [senha, setSenha] = useState(false);
  const local = useLocation(), u = useRadarUsuario();
  useEffect(() => { setAberto(false); window.scrollTo(0, 0); }, [local.pathname]);
  return <div className="casca">
    <div className="barra"><Marca claro /><button onClick={() => setAberto(true)} aria-expanded={aberto}>Menu</button></div>
    {aberto && <div className="veu" onClick={() => setAberto(false)} />}
    <aside className={`lateral ${aberto ? "aberta" : ""}`}><Marca claro />
      <nav aria-label="Principal">{menu.map(([g, itens]) => <div key={g}><h2>{g}</h2>{itens.filter(([p]) => !["/administracao", "/historico-atualizacoes"].includes(p) || u.papel === "admin").map(([p, r]) => <NavLink key={p} to={p} end={p === "/"}>{r}{p === "/alertas" && u.alertas > 0 && <span className="contador">{u.alertas}</span>}</NavLink>)}</div>)}</nav>
      <div className="conta"><div>{u.nome}</div><button onClick={() => setSenha(true)}>Trocar senha</button><button onClick={sair}>Sair</button></div>
    </aside>
    <main><Routes>
      <Route path="/" element={<Painel />} /><Route path="/novidades" element={<Novidades />} /><Route path="/historico-atualizacoes" element={<HistoricoAtualizacoes />} /><Route path="/editais" element={<Editais />} /><Route path="/editais/:id" element={<Edital />} /><Route path="/empresas" element={<Empresas />} /><Route path="/empresas/:id" element={<Empresa />} />
      <Route path="/cadastro-continuo" element={<CadastroContinuo />} /><Route path="/calendario" element={<Calendario />} /><Route path="/alertas" element={<Alertas />} />
      <Route path="/projetos" element={<Projetos />} /><Route path="/projetos/:id" element={<Projeto />} /><Route path="/compatibilidade" element={<Compatibilidade />} /><Route path="/contatos" element={<Contatos />} /><Route path="/contatos/:id" element={<Contato />} />
      <Route path="/biblioteca" element={<Biblioteca />} /><Route path="/biblioteca/:id" element={<Norma />} /><Route path="/assistentes" element={<Assistentes />} />
      <Route path="/relatorios" element={<Relatorios />} /><Route path="/monitoramento" element={<Monitoramento />} /><Route path="/administracao" element={<Administracao />} />
      <Route path="*" element={<Estado vazio="Esta página não existe." />} />
    </Routes></main>
    {senha && <Conta fechar={() => setSenha(false)} aoTrocar={sair} />}
  </div>;
}
const useRadarUsuario = () => useContext(Ctx).usuario;

function App() {
  const [usuario, setU] = useState<Usuario | null>(null), [meta, setMeta] = useState<Meta | null>(null), [pronto, setPronto] = useState(false), [falha, setFalha] = useState<string | null>(null);
  const [recado, setRecado] = useState<{ m: string; erro?: boolean } | null>(null);
  const tempo = useRef<number>(0);
  const carregar = useCallback(async () => {
    try { const u = await api<Usuario>("/eu"); setMeta(await api<Meta>("/meta")); setU(u); setFalha(null); }
    catch (e) { setU(null); if ((e as ErroApi).status !== 401) setFalha((e as Error).message); }
    setPronto(true);
  }, []);
  const atualizarUsuario = useCallback(() => { api<Usuario>("/eu").then(setU, () => {}); }, []);
  const avisar = useCallback((m: string, erro?: boolean) => { setRecado({ m, erro }); clearTimeout(tempo.current); tempo.current = window.setTimeout(() => setRecado(null), erro ? 7000 : 3000); }, []);
  useEffect(() => { carregar(); const f = () => setU(null); window.addEventListener("sessao-encerrada", f); return () => window.removeEventListener("sessao-encerrada", f); }, [carregar]);
  const ctx = useMemo<Contexto | null>(() => (usuario && meta ? { usuario, meta, atualizarUsuario, avisar } : null), [usuario, meta, atualizarUsuario, avisar]);
  if (!pronto) return null;
  if (!ctx) return <Entrar aoEntrar={carregar} falha={falha} />;
  return <Ctx.Provider value={ctx}><Casca sair={async () => { await api("/sair", { metodo: "POST" }).catch(() => {}); setU(null); }} />{recado && <div className={`recado ${recado.erro ? "erro" : ""}`} role="status">{recado.m}</div>}</Ctx.Provider>;
}

createRoot(document.getElementById("app")!).render(<BrowserRouter><App /></BrowserRouter>);
if ("serviceWorker" in navigator && import.meta.env.PROD) window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
