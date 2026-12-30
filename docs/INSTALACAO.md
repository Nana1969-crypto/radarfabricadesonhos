# Instalação

O sistema é um único programa Node.js com banco SQLite. Precisa de uma máquina ligada o tempo todo, com **disco persistente** e acesso à internet. Hospedagens “serverless” (Vercel, Netlify Functions) não servem: não mantêm o disco nem as rotinas diárias.

## Opção 1: servidor com Docker (recomendada)

Requisitos: um servidor Linux com Docker e um domínio (por exemplo, `radar.suaorquestra.org.br`) apontado para o endereço dele. As portas 80 e 443 precisam estar livres.

1. Copie o projeto para o servidor e crie a configuração:

   ```bash
   cp .env.example .env
   ```

2. Edite o `.env` e preencha `DOMINIO`, `ADMIN_NOME`, `ADMIN_EMAIL` e `ADMIN_SENHA` (mínimo de 12 caracteres). O restante é opcional.

3. Inicie:

   ```bash
   docker compose up -d --build
   ```

4. Acesse `https://seu-dominio`. O certificado HTTPS é emitido automaticamente pelo Caddy.

5. Depois do primeiro acesso, apague `ADMIN_SENHA` do `.env` e recrie o contêiner:

   ```bash
   docker compose up -d
   ```

## Opção 2: hospedagem com contêiner (Render, Railway, Fly.io)

Use o `Dockerfile` do projeto, crie um **volume persistente montado em `/dados`** e defina as variáveis do `.env.example` no painel da hospedagem, com `ATRAS_DE_PROXY=true`. Sem volume, todos os dados se perdem a cada publicação. Use uma única instância.

## Opção 3: no próprio computador

Siga o [README](../README.md). Sem `NODE_ENV=production`, o sistema só atende o próprio computador, e o cookie de acesso funciona sem HTTPS. Com `NODE_ENV=production`, o acesso **exige HTTPS**.

## Depois de instalar

1. Em **Administração**, crie um usuário para cada pessoa. Não compartilhe senhas.
2. Em **Monitoramento**, confira a **Agenda automática**. A primeira atualização começa sozinha segundos após a instalação; para acompanhar, veja o **Painel**.
3. Em **Biblioteca jurídica**, confira quais normas ficaram sem texto e envie o arquivo oficial das que faltarem.
4. Em **Projetos**, clique em **Consultar o SALIC** nos dois projetos e registre o prazo de captação do Violoncelos.
5. Configure uma cópia dos backups para fora do servidor ([como fazer](ATUALIZACAO.md)).

## Problemas comuns

| Sintoma | Causa provável |
|---|---|
| Entra e volta para a tela de acesso | Produção sem HTTPS. Use o domínio com certificado. |
| “Rode: npm run criar-admin” no registro | `ADMIN_EMAIL` e `ADMIN_SENHA` não foram definidos antes do primeiro início. |
| Dados somem após atualizar | A pasta de dados não está em volume persistente. |
| Normas com falha de coleta | O site oficial recusou o acesso automático. Baixe o arquivo e envie pela tela da norma. |
| Rede da empresa exige proxy | Defina `NODE_USE_ENV_PROXY=1` e `HTTPS_PROXY`. |
