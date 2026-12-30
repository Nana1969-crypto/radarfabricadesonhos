import { createInterface } from "node:readline/promises";
import { criarUsuario } from "../autenticacao.ts";
import { abrirBanco } from "../banco.ts";

const rl = createInterface({ input: process.stdin, output: process.stdout });
const nome = await rl.question("Nome: "), email = await rl.question("E-mail: "), senha = await rl.question("Senha (mínimo de 12 caracteres; ela aparecerá na tela): ");
rl.close();
try { await criarUsuario(abrirBanco(), { nome, email, senha, papel: "admin" }); console.log("Administrador criado."); }
catch (e: any) { console.error(e.message); process.exitCode = 1; }
