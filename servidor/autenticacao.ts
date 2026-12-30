import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { agora, type Banco, type Linha } from "./banco.ts";
import { ErroRegra } from "./crud.ts";
import { sha256 } from "./texto.ts";

const kdf = promisify(scrypt) as (s: string, sal: Buffer, n: number, o: object) => Promise<Buffer>;
const parametros = { N: 2 ** 16, r: 8, p: 1, maxmem: 128 * 1024 * 1024 };
export const DIAS_SESSAO = 7;

export type Usuario = { id: number; nome: string; email: string; papel: "admin" | "editor" | "leitor" };

export function exigirSenhaForte(s: unknown): asserts s is string {
  if (typeof s !== "string" || s.length < 12) throw new ErroRegra("A senha precisa ter pelo menos 12 caracteres.", 422, "senha");
  if (s.length > 200) throw new ErroRegra("A senha é longa demais.", 422, "senha");
}
export async function gerarHash(senha: string) {
  const sal = randomBytes(16);
  return `scrypt$${sal.toString("base64")}$${(await kdf(senha, sal, 64, parametros)).toString("base64")}`;
}
export async function conferirSenha(senha: string, guardado: string) {
  const [, sal, h] = guardado.split("$");
  const a = Buffer.from(h, "base64"), b = await kdf(senha, Buffer.from(sal, "base64"), 64, parametros);
  return a.length === b.length && timingSafeEqual(a, b);
}

const hashFalso = gerarHash(randomBytes(12).toString("hex"));

export async function entrar(db: Banco, email: unknown, senha: unknown): Promise<{ token: string; usuario: Usuario }> {
  const u = db.prepare("SELECT * FROM usuarios WHERE email = ? AND ativo = 1").get(String(email ?? "").trim()) as Linha | undefined;
  // Mesmo tempo de resposta para e-mail inexistente e senha errada.
  const ok = await conferirSenha(String(senha ?? "").slice(0, 200), u?.senha_hash ?? (await hashFalso));
  if (!u || !ok) throw new ErroRegra("E-mail ou senha incorretos.", 401);
  const token = randomBytes(32).toString("base64url");
  db.prepare("DELETE FROM sessoes WHERE expira_em < ?").run(agora());
  db.prepare("INSERT INTO sessoes (token_hash, usuario_id, expira_em) VALUES (?,?,?)").run(sha256(token), u.id, new Date(Date.now() + DIAS_SESSAO * 86_400_000).toISOString());
  return { token, usuario: { id: u.id, nome: u.nome, email: u.email, papel: u.papel } };
}

export function usuarioDaSessao(db: Banco, token?: string): Usuario | null {
  if (!token) return null;
  return (db.prepare("SELECT u.id, u.nome, u.email, u.papel FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id WHERE s.token_hash = ? AND s.expira_em > ? AND u.ativo = 1").get(sha256(token), agora()) as Usuario) ?? null;
}
export const sair = (db: Banco, token?: string) => { if (token) db.prepare("DELETE FROM sessoes WHERE token_hash = ?").run(sha256(token)); };

export async function criarUsuario(db: Banco, d: Linha): Promise<number> {
  exigirSenhaForte(d.senha);
  if (!d.nome?.trim()) throw new ErroRegra("Informe o nome.", 422, "nome");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email ?? "")) throw new ErroRegra("Informe um e-mail válido.", 422, "email");
  if (!["admin", "editor", "leitor"].includes(d.papel)) throw new ErroRegra("Escolha o perfil de acesso.", 422, "papel");
  const h = await gerarHash(d.senha);
  try { return Number(db.prepare("INSERT INTO usuarios (nome, email, senha_hash, papel, criado_em) VALUES (?,?,?,?,?)").run(d.nome.trim(), d.email.trim(), h, d.papel, agora()).lastInsertRowid); }
  catch (e: any) { if (String(e.code).includes("UNIQUE")) throw new ErroRegra("Já existe usuário com este e-mail.", 409, "email"); throw e; }
}

export async function criarPrimeiroAdmin(db: Banco) {
  if ((db.prepare("SELECT count(*) n FROM usuarios").get() as Linha).n) return false;
  const { ADMIN_EMAIL: email, ADMIN_SENHA: senha, ADMIN_NOME: nome } = process.env;
  if (!email || !senha) return false;
  await criarUsuario(db, { nome: nome || "Administração", email, senha, papel: "admin" });
  return true;
}
