# Documentação técnica

## Arquitetura

Um processo Node.js 22 serve a API, a interface e as rotinas. TypeScript roda direto no Node, sem etapa de compilação no servidor.

```
web/ (React + Vite) ── /api ──► servidor/app.ts (Fastify)
                                 ├─ crud.ts, entidades.ts, situacao.ts   cadastros e regras
                                 ├─ compatibilidade.ts                   critérios e pontuação
                                 ├─ norma/                               biblioteca e busca
                                 ├─ assistentes.ts, ia.ts                assistentes e Claude API
                                 ├─ monitoramento.ts, rede.ts            rotinas e coleta
                                 ├─ salic.ts                            leitura da API pública do SALIC
                                 └─ relatorios.ts                        PDF e Excel
                                        │
                              PASTA_DADOS/ radar.db, documentos/, backups/
```

**Por que SQLite:** equipe pequena, um servidor, cópia de segurança simples e busca textual embutida (FTS5). Se houver necessidade de várias instâncias, a troca natural é PostgreSQL.

## Navegação

| Grupo | Telas |
|---|---|
| Oportunidades | Painel, Editais, Empresas, Cadastro contínuo, Calendário, Alertas |
| Captação | Projetos, Compatibilidade, Contatos |
| Conhecimento | Biblioteca jurídica, Assistentes |
| Gestão | Relatórios, Monitoramento, Administração |

## Banco de dados

Definido em `servidor/banco.ts`. As migrações são uma lista ordenada controlada por `PRAGMA user_version`: acrescente itens ao fim, nunca altere os existentes.

| Tabelas | Conteúdo |
|---|---|
| `empresas`, `apoios` | Patrocinadores e apoios, cada um com fonte obrigatória |
| `editais`, `eventos` | Oportunidades e datas |
| `projetos`, `despesas` | Projetos com valores e despesas próprios |
| `relacionamentos`, `interacoes`, `propostas` | CRM |
| `normas`, `norma_versoes`, `norma_relacoes`, `dispositivos`, `trechos` | Biblioteca, versões e índice |
| `fontes`, `achados`, `consultas`, `execucoes`, `alertas` | Monitoramento |
| `usuarios`, `sessoes`, `historico`, `conversas` | Acesso e auditoria |

Os cadastros são descritos em `servidor/entidades.ts`. A mesma descrição valida a entrada, gera os formulários e monta as fichas. Para criar um campo: nova migração e uma linha em `entidades.ts`.

## Regras de confiabilidade

| Regra | Onde |
|---|---|
| “Aberto” exige datas válidas e confirmação oficial | `situacao.ts` |
| “Confirmado” exige endereço e data da verificação | `crud.ts` |
| Empresa que recebe projetos e apoio cadastrado exigem fonte | `crud.ts`, `entidades.ts` |
| Despesa semelhante já financiada em outro projeto é bloqueada | `crud.ts` |
| Projeto com captação concluída não pode ser oferecido | `crud.ts` |
| Consulta ao SALIC nunca altera o cadastro sozinha; pessoas físicas são descartadas | `salic.ts` |
| Proposta de projeto Rouanet exige conferência no SALIC, com PRONAC, valor e prazo | `crud.ts` |
| Versão nova de norma só substitui a atual após validação | `norma/biblioteca.ts` |
| Índice ou notícia não entra como texto de norma | `norma/biblioteca.ts` |

## Biblioteca e busca (RAG)

1. **Coleta** por HTTPS ou arquivo (HTML, PDF, texto). Texto tachado, isto é, revogado no Planalto, é descartado.
2. **Interpretação** em título, capítulo, artigo, parágrafo, inciso e alínea. O artigo longo é dividido em trechos sem perder a referência.
3. **Busca híbrida local:** BM25 (FTS5 sobre radicais em português e termos equivalentes) combinado com vetores LSA, com ajuste pela proporção da pergunta coberta. Nenhum texto sai do servidor nesta etapa.
4. **Resposta:** abaixo de 55% de cobertura (70% sem IA), o assistente declara insuficiência e não chama a IA. Acima, a IA recebe só os trechos e devolve JSON estruturado; cada citação é conferida literalmente com o texto armazenado e descartada se não existir.

## Segurança

- Senhas com scrypt (N=2¹⁶) e sal; sessões de 7 dias, guardadas apenas como hash.
- Cookie `HttpOnly`, `SameSite=Strict` e `Secure` em produção, mais o cabeçalho `x-radar` contra CSRF.
- Três perfis conferidos no servidor; limite de 8 tentativas de acesso a cada 5 minutos.
- CSP restritiva, sem scripts externos. SQL sempre parametrizado.
- A coleta só aceita HTTP(S) público: endereços internos são recusados a cada redirecionamento, com limite de tamanho e tempo.
- Textos coletados e resultados da web são tratados como dados, nunca como instruções à IA.
- Campos marcados com `pessoal` ficam fora do histórico e da IA.

O banco não é cifrado pelo aplicativo. Use disco cifrado na hospedagem se for necessário.

## API

Todas as rotas ficam em `/api`, exigem sessão (exceto `/entrar` e `/saude`) e o cabeçalho `x-radar: 1` em operações de escrita. Cada cadastro de `entidades.ts` tem `GET /nome`, `GET /nome/:id`, `POST`, `PUT` e `DELETE`. As demais rotas estão em `servidor/app.ts`.

## Rotinas

O agendador verifica a cada 10 minutos o que está vencido: prazos, páginas monitoradas, cópia de segurança e e-mail diariamente; normas a cada 7 dias. Após falha, tenta de novo em 3 horas. Datas usam o fuso de São Paulo.

## Testes

`npm test` cobre interpretação e versões de normas, busca e insuficiência, situação dos editais, separação de projetos, bloqueios, permissões, monitoramento, relatórios e dados iniciais. O texto legal dos testes é fictício e identificado como tal.
