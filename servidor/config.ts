import path from "node:path";
import fs from "node:fs";

const env = process.env;

export const config = {
  producao: env.NODE_ENV === "production",
  porta: Number(env.PORT || 3000),
  host: env.HOST || "127.0.0.1",
  pasta: path.resolve(env.PASTA_DADOS || "./armazenamento"),
  atrasDeProxy: env.ATRAS_DE_PROXY === "true",
  modeloIA: env.MODELO_IA || "claude-opus-5-6",
  agendador: env.AGENDADOR !== "false",
  backupsMantidos: Number(env.BACKUPS_MANTIDOS || 14),
  /** Após quantos dias sem verificar uma informação ela passa a ser exibida como desatualizada. */
  diasValidadeVerificacao: 15,
  smtp: env.SMTP_HOST && env.EMAIL_ALERTAS && env.EMAIL_REMETENTE
    ? {
        host: env.SMTP_HOST,
        port: Number(env.SMTP_PORT || 587),
        usuario: env.SMTP_USUARIO || "",
        senha: env.SMTP_SENHA || "",
        remetente: env.EMAIL_REMETENTE,
        destinatarios: env.EMAIL_ALERTAS.split(",").map((s) => s.trim()).filter(Boolean),
      }
    : null,
};

export const pastas = {
  documentos: path.join(config.pasta, "documentos"),
  backups: path.join(config.pasta, "backups"),
};

export function prepararPastas() {
  for (const p of [config.pasta, pastas.documentos, pastas.backups]) fs.mkdirSync(p, { recursive: true, mode: 0o700 });
}

export const iaDisponivel = () => Boolean(process.env.ANTHROPIC_API_KEY);
