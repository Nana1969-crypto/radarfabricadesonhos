import { criarPrimeiroAdmin } from "./autenticacao.ts";
import { abrirBanco, type Linha } from "./banco.ts";
import { interromperDesteProcesso } from "./atualizacao.ts";
import { criarApp } from "./app.ts";
import { config, iaDisponivel } from "./config.ts";
import { iniciarAgendador } from "./agendador.ts";
import { bancoVazio, semear } from "./semear.ts";

const db = abrirBanco();
if (await criarPrimeiroAdmin(db)) console.log("Primeiro administrador criado. Remova ADMIN_SENHA do ambiente.");
if (!(db.prepare("SELECT count(*) n FROM usuarios").get() as Linha).n) console.warn("Nenhum usuário cadastrado. Rode: npm run criar-admin");
if (bancoVazio(db)) console.log("Dados iniciais:", semear(db));
const app = await criarApp(db);
if (config.agendador) iniciarAgendador(db);
await app.listen({ port: config.porta, host: config.host });
console.log(`Radar em http://${config.host}:${config.porta} | IA: ${iaDisponivel() ? "ativa" : "modo de consulta"} | rotinas: ${config.agendador ? "ativas" : "manuais"}`);
for (const s of ["SIGINT", "SIGTERM"] as const) process.on(s, async () => { interromperDesteProcesso(db); await app.close(); db.close(); process.exit(0); });
