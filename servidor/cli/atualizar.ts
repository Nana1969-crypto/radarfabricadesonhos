import { abrirBanco } from "../banco.ts";
import { enviarAlertas } from "../monitoramento.ts";
import { iniciarAtualizacao, type TipoAtualizacao } from "../atualizacao.ts";

// Alternativa ao agendador interno: pode ser chamada pelo cron ou systemd do servidor.
const db = abrirBanco();
try {
  const a = await iniciarAtualizacao(db, (process.argv[2] ?? "completa") as TipoAtualizacao, "automatica", "Linha de comando").fim;
  console.log(`Atualização ${a.id}: ${a.estado}. ${a.novidades} novidade(s), ${a.consultadas} consulta(s) com sucesso, ${a.falhas} com falha.${a.erro ? ` ${a.erro}` : ""}`);
  console.log(`E-mail: ${await enviarAlertas(db).catch((e) => `falhou (${e.message})`)}.`);
  process.exitCode = a.estado === "falhou" ? 1 : 0;
} catch (e: any) { console.error(e.message); process.exitCode = 1; }
