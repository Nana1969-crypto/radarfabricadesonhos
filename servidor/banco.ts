import Database from "better-sqlite3";
import path from "node:path";
import { config, prepararPastas } from "./config.ts";

export type Linha = Record<string, any>;

const migracoes: string[] = [
  `
CREATE TABLE usuarios (
  id INTEGER PRIMARY KEY, nome TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE, senha_hash TEXT NOT NULL,
  papel TEXT NOT NULL CHECK (papel IN ('admin','editor','leitor')), ativo INTEGER NOT NULL DEFAULT 1, criado_em TEXT NOT NULL
);
CREATE TABLE sessoes (token_hash TEXT PRIMARY KEY, usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE, expira_em TEXT NOT NULL);

CREATE TABLE empresas (
  id INTEGER PRIMARY KEY, nome TEXT NOT NULL UNIQUE COLLATE NOCASE, setor TEXT, localizacao TEXT, uf TEXT, abrangencia TEXT,
  site TEXT, historico TEXT, mecanismos TEXT NOT NULL DEFAULT '[]', areas TEXT NOT NULL DEFAULT '[]', perfil_projetos TEXT,
  canal TEXT NOT NULL DEFAULT 'sem_canal', periodo_propostas TEXT, contato_institucional TEXT, canal_inscricao TEXT, regulamento TEXT,
  observacoes TEXT, fonte_url TEXT, confianca TEXT NOT NULL DEFAULT 'nao_confirmado', ultima_verificacao TEXT,
  criado_em TEXT NOT NULL, atualizado_em TEXT NOT NULL
);
CREATE TABLE apoios (
  id INTEGER PRIMARY KEY, empresa_id INTEGER NOT NULL REFERENCES empresas(id) ON DELETE CASCADE, projeto_apoiado TEXT NOT NULL, ano INTEGER,
  mecanismo TEXT, descricao TEXT, fonte_url TEXT NOT NULL, criado_em TEXT NOT NULL, atualizado_em TEXT NOT NULL
);
CREATE TABLE editais (
  id INTEGER PRIMARY KEY, nome TEXT NOT NULL, instituicao TEXT NOT NULL, empresa_id INTEGER REFERENCES empresas(id) ON DELETE SET NULL,
  descricao TEXT, objetivo TEXT, areas TEXT NOT NULL DEFAULT '[]', mecanismos TEXT NOT NULL DEFAULT '[]',
  valor_total REAL, valor_maximo REAL, abrangencia TEXT, ufs TEXT, municipio TEXT, perfil_proponentes TEXT, requisitos TEXT, documentacao TEXT,
  fluxo_continuo INTEGER NOT NULL DEFAULT 0, data_abertura TEXT, data_encerramento TEXT, data_resultado TEXT,
  execucao_inicio TEXT, execucao_fim TEXT, suspenso INTEGER NOT NULL DEFAULT 0,
  link_oficial TEXT, regulamento TEXT, fonte_url TEXT, confianca TEXT NOT NULL DEFAULT 'nao_confirmado', ultima_verificacao TEXT, observacoes TEXT,
  criado_em TEXT NOT NULL, atualizado_em TEXT NOT NULL
);
CREATE TABLE projetos (
  id INTEGER PRIMARY KEY, nome TEXT NOT NULL UNIQUE, pronac TEXT, mecanismo TEXT NOT NULL, situacao TEXT NOT NULL, resumo TEXT, objetivos TEXT,
  metodologia TEXT, publico TEXT, impacto_social TEXT, areas TEXT NOT NULL DEFAULT '[]', municipio TEXT, uf TEXT,
  valor_aprovado REAL, valor_captado REAL, captacao_fim TEXT, execucao_inicio TEXT, execucao_fim TEXT,
  salic_confirmado_em TEXT, salic_observacao TEXT, observacoes TEXT, criado_em TEXT NOT NULL, atualizado_em TEXT NOT NULL
);
CREATE TABLE despesas (
  id INTEGER PRIMARY KEY, projeto_id INTEGER NOT NULL REFERENCES projetos(id) ON DELETE CASCADE, descricao TEXT NOT NULL, quantidade REAL,
  valor REAL, situacao TEXT NOT NULL, justificativa_distincao TEXT, criado_em TEXT NOT NULL, atualizado_em TEXT NOT NULL
);
CREATE TABLE relacionamentos (
  id INTEGER PRIMARY KEY, empresa_id INTEGER NOT NULL REFERENCES empresas(id), projeto_id INTEGER REFERENCES projetos(id), edital_id INTEGER REFERENCES editais(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'identificada', responsavel TEXT, cargo TEXT, email TEXT, telefone TEXT, data_abordagem TEXT,
  valor_formalizado REAL, resposta TEXT, proxima_acao TEXT, data_acompanhamento TEXT, criado_em TEXT NOT NULL, atualizado_em TEXT NOT NULL
);
CREATE TABLE interacoes (
  id INTEGER PRIMARY KEY, relacionamento_id INTEGER NOT NULL REFERENCES relacionamentos(id) ON DELETE CASCADE, data TEXT NOT NULL, tipo TEXT NOT NULL,
  resumo TEXT NOT NULL, criado_em TEXT NOT NULL, atualizado_em TEXT NOT NULL
);
CREATE TABLE propostas (
  id INTEGER PRIMARY KEY, relacionamento_id INTEGER NOT NULL REFERENCES relacionamentos(id) ON DELETE CASCADE, data_envio TEXT NOT NULL, documento TEXT NOT NULL,
  valor_solicitado REAL, resultado TEXT NOT NULL DEFAULT 'enviada', resposta TEXT, data_resposta TEXT, criado_em TEXT NOT NULL, atualizado_em TEXT NOT NULL
);
CREATE TABLE eventos (
  id INTEGER PRIMARY KEY, titulo TEXT NOT NULL, tipo TEXT NOT NULL, data TEXT NOT NULL, data_fim TEXT, edital_id INTEGER REFERENCES editais(id) ON DELETE CASCADE,
  empresa_id INTEGER REFERENCES empresas(id) ON DELETE CASCADE, estimativa INTEGER NOT NULL DEFAULT 0, observacoes TEXT, fonte_url TEXT, criado_em TEXT NOT NULL, atualizado_em TEXT NOT NULL
);

CREATE TABLE normas (
  id INTEGER PRIMARY KEY, nome TEXT NOT NULL UNIQUE, apelido TEXT, tipo TEXT NOT NULL, numero TEXT, data TEXT, orgao TEXT, mecanismo TEXT NOT NULL, tema TEXT, ementa TEXT,
  link_oficial TEXT NOT NULL, data_publicacao TEXT, vigencia TEXT NOT NULL DEFAULT 'nao_verificada', vigencia_verificada_em TEXT, ultima_verificacao TEXT,
  observacoes TEXT, criado_em TEXT NOT NULL, atualizado_em TEXT NOT NULL
);
CREATE TABLE norma_relacoes (
  id INTEGER PRIMARY KEY, norma_id INTEGER NOT NULL REFERENCES normas(id) ON DELETE CASCADE, relacionada_id INTEGER NOT NULL REFERENCES normas(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL, UNIQUE (norma_id, relacionada_id, tipo)
);
CREATE TABLE norma_versoes (
  id INTEGER PRIMARY KEY, norma_id INTEGER NOT NULL REFERENCES normas(id) ON DELETE CASCADE, numero INTEGER NOT NULL, estado TEXT NOT NULL CHECK (estado IN ('pendente','atual','substituida','rejeitada')),
  origem TEXT NOT NULL, arquivo TEXT NOT NULL, arquivo_nome TEXT NOT NULL, tipo_mime TEXT NOT NULL, hash_arquivo TEXT NOT NULL, hash_texto TEXT NOT NULL, texto TEXT NOT NULL,
  coletada_em TEXT NOT NULL, validada_em TEXT, validada_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL, nota TEXT, UNIQUE (norma_id, numero)
);
CREATE UNIQUE INDEX uma_versao_atual ON norma_versoes(norma_id) WHERE estado = 'atual';
CREATE TABLE dispositivos (
  id INTEGER PRIMARY KEY, versao_id INTEGER NOT NULL REFERENCES norma_versoes(id) ON DELETE CASCADE, ordem INTEGER NOT NULL, tipo TEXT NOT NULL,
  artigo TEXT, paragrafo TEXT, inciso TEXT, alinea TEXT, estrutura TEXT, rotulo TEXT NOT NULL, texto TEXT NOT NULL
);
CREATE INDEX disp_versao ON dispositivos(versao_id, ordem);
CREATE TABLE trechos (
  id INTEGER PRIMARY KEY, versao_id INTEGER NOT NULL REFERENCES norma_versoes(id) ON DELETE CASCADE, ordem INTEGER NOT NULL, artigo TEXT, rotulo TEXT NOT NULL,
  estrutura TEXT, texto TEXT NOT NULL, radicais TEXT NOT NULL
);
CREATE INDEX trechos_versao ON trechos(versao_id, ordem);
CREATE VIRTUAL TABLE trechos_fts USING fts5(radicais, content='trechos', content_rowid='id', tokenize="unicode61 remove_diacritics 2");
CREATE TRIGGER trechos_ai AFTER INSERT ON trechos BEGIN INSERT INTO trechos_fts(rowid, radicais) VALUES (new.id, new.radicais); END;
CREATE TRIGGER trechos_ad AFTER DELETE ON trechos BEGIN INSERT INTO trechos_fts(trechos_fts, rowid, radicais) VALUES ('delete', old.id, old.radicais); END;

CREATE TABLE fontes (
  id INTEGER PRIMARY KEY, nome TEXT NOT NULL, url TEXT NOT NULL UNIQUE, tipo TEXT NOT NULL, palavras_chave TEXT, edital_id INTEGER REFERENCES editais(id) ON DELETE CASCADE,
  empresa_id INTEGER REFERENCES empresas(id) ON DELETE CASCADE, ativa INTEGER NOT NULL DEFAULT 1, hash TEXT, texto TEXT, ultima_consulta TEXT, ultimo_resultado TEXT,
  criado_em TEXT NOT NULL, atualizado_em TEXT NOT NULL
);
CREATE TABLE consultas (id INTEGER PRIMARY KEY, alvo TEXT NOT NULL, alvo_id INTEGER, url TEXT NOT NULL, em TEXT NOT NULL, ok INTEGER NOT NULL, detalhe TEXT);
CREATE TABLE achados (
  id INTEGER PRIMARY KEY, titulo TEXT NOT NULL, url TEXT NOT NULL UNIQUE, resumo TEXT, origem TEXT NOT NULL, situacao TEXT NOT NULL DEFAULT 'novo', edital_id INTEGER REFERENCES editais(id) ON DELETE SET NULL, criado_em TEXT NOT NULL
);
CREATE TABLE alertas (
  id INTEGER PRIMARY KEY, chave TEXT NOT NULL UNIQUE, tipo TEXT NOT NULL, titulo TEXT NOT NULL, mensagem TEXT NOT NULL, link TEXT, lido INTEGER NOT NULL DEFAULT 0, enviado_email INTEGER NOT NULL DEFAULT 0, criado_em TEXT NOT NULL
);
CREATE TABLE historico (
  id INTEGER PRIMARY KEY, em TEXT NOT NULL, usuario TEXT NOT NULL, acao TEXT NOT NULL, entidade TEXT NOT NULL, entidade_id INTEGER, titulo TEXT, mudancas TEXT
);
CREATE INDEX hist_ent ON historico(entidade, entidade_id);
CREATE TABLE execucoes (id INTEGER PRIMARY KEY, rotina TEXT NOT NULL, inicio TEXT NOT NULL, fim TEXT, ok INTEGER, resumo TEXT);
CREATE TABLE conversas (id INTEGER PRIMARY KEY, usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE, assistente TEXT NOT NULL, pergunta TEXT NOT NULL, resposta TEXT NOT NULL, em TEXT NOT NULL);
`,
  `ALTER TABLE projetos ADD COLUMN salic_retrato TEXT; ALTER TABLE projetos ADD COLUMN salic_consultado_em TEXT;`,
];

export type Banco = Database.Database;

export function abrirBanco(arquivo?: string): Banco {
  if (!arquivo) {
    prepararPastas();
    arquivo = path.join(config.pasta, "radar.db");
  }
  const db = new Database(arquivo);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  const atual = db.pragma("user_version", { simple: true }) as number;
  for (let i = atual; i < migracoes.length; i++) {
    db.transaction(() => {
      db.exec(migracoes[i]);
      db.pragma(`user_version = ${i + 1}`);
    })();
  }
  return db;
}

export const agora = () => new Date().toISOString();

/** Data de hoje no fuso de Porto Alegre, em AAAA-MM-DD. Prazos vencem no horário local, não em UTC. */
export const hoje = (d = new Date()) => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(d);

export const diasEntre = (de: string, ate: string) => Math.round((Date.parse(ate.slice(0, 10)) - Date.parse(de.slice(0, 10))) / 86_400_000);
export const somarDias = (data: string, n: number) => new Date(Date.parse(data) + n * 86_400_000).toISOString().slice(0, 10);

export const lista = (v: unknown): string[] => {
  if (Array.isArray(v)) return v;
  try { return JSON.parse(String(v || "[]")); } catch { return []; }
};
