import { useState } from "react";
import { api } from "../api.ts";
import { Dialogo, Marca } from "../componentes.tsx";

export function Entrar({ aoEntrar, falha }: { aoEntrar: () => Promise<void>; falha: string | null }) {
  const [erro, setErro] = useState<string | null>(null), [ocupado, set] = useState(false);
  return <div className="entrada">
    <div className="entrada-arte">
      <svg viewBox="0 0 600 800" preserveAspectRatio="xMaxYMax slice" aria-hidden="true" fill="none" stroke="#e3c58a">{[0, 1, 2, 3, 4].map((i) => <circle key={i} cx="600" cy="800" r={150 + i * 95} opacity={0.5 - i * 0.08} strokeWidth="1.5" />)}<circle cx="334" cy="521" r="8" fill="#e3c58a" stroke="none" /><circle cx="420" cy="667" r="5" fill="#fff" stroke="none" opacity=".7" /><circle cx="482" cy="531" r="5" fill="#fff" stroke="none" opacity=".7" /></svg>
      <Marca claro />
      <div><h1>Inteligência e captação de oportunidades culturais</h1><p>Orquestra Jovem da Fábrica de Sonhos</p></div>
    </div>
    <form onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); set(true); setErro(null); try { await api("/entrar", { corpo: { email: f.get("email"), senha: f.get("senha") } }); await aoEntrar(); } catch (x: any) { setErro(x.message); set(false); } }}>
      <div><h2>Entrar</h2><p>Acesso restrito à equipe da orquestra.</p></div>
      {(erro ?? falha) && <div className="aviso aviso-erro" role="alert" style={{ margin: 0 }}>{erro ?? falha}</div>}
      <div className="campo"><label htmlFor="email">E-mail</label><input id="email" name="email" type="email" autoComplete="username" required /></div>
      <div className="campo"><label htmlFor="senha">Senha</label><input id="senha" name="senha" type="password" autoComplete="current-password" required /></div>
      <button className="botao" style={{ justifyContent: "center" }} disabled={ocupado}>{ocupado ? "Entrando…" : "Entrar"}</button>
      <small>Esqueceu a senha? Peça a um administrador para redefini-la.</small>
    </form>
  </div>;
}

export function Conta({ fechar, aoTrocar }: { fechar: () => void; aoTrocar: () => void }) {
  const [erro, setErro] = useState<string | null>(null);
  return <Dialogo titulo="Trocar senha" fechar={fechar}><form onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); try { await api("/senha", { corpo: { atual: f.get("atual"), nova: f.get("nova") } }); aoTrocar(); } catch (x: any) { setErro(x.message); } }}>
    <div className="dialogo-corpo" style={{ display: "grid", gap: 14 }}>
      <div className="campo"><label htmlFor="atual">Senha atual</label><input id="atual" name="atual" type="password" autoComplete="current-password" /></div>
      <div className="campo"><label htmlFor="nova">Nova senha</label><input id="nova" name="nova" type="password" autoComplete="new-password" minLength={12} /><small>Pelo menos 12 caracteres. Você precisará entrar de novo.</small></div>
    </div>
    <div className="dialogo-acoes">{erro && <p className="erro-campo" role="alert">{erro}</p>}<button type="button" className="botao secundario" onClick={fechar}>Cancelar</button><button className="botao">Trocar senha</button></div>
  </form></Dialogo>;
}
