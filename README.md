# Radar Fábrica de Sonhos

Inteligência e captação de oportunidades culturais para a **Orquestra Jovem da Fábrica de Sonhos** (Porto Alegre/RS).

Aplicativo web privado que reúne editais, patrocinadores, projetos, contatos, prazos e uma biblioteca jurídica com busca por dispositivo. Funciona em computador, tablet e celular, e pode ser instalado como aplicativo (PWA).

**Princípio central:** nada aparece como “aberto”, “confirmado” ou “vigente” sem que uma pessoa registre a conferência na fonte oficial.

## Começar

Precisa do Node.js 22.18 ou mais novo.

```bash
npm ci
npm run build
npm run criar-admin
npm start
```

Abra <http://localhost:3000>. No primeiro início, o sistema carrega os dados iniciais (projetos, empresas, editais e normas), todos marcados como ainda não verificados.

## Documentação

| Documento | Para quem |
|---|---|
| [Manual de utilização](docs/MANUAL.md) | Equipe da orquestra |
| [Instalação](docs/INSTALACAO.md) | Quem vai publicar o sistema |
| [Atualização e cópias de segurança](docs/ATUALIZACAO.md) | Quem mantém o sistema |
| [Documentação técnica](docs/TECNICA.md) | Desenvolvimento |
| [Serviços externos e variáveis de ambiente](docs/SERVICOS-EXTERNOS.md) | Quem publica e mantém |
| [Limitações conhecidas](docs/LIMITACOES.md) | Todos |

## Comandos

| Comando | O que faz |
|---|---|
| `npm start` | Inicia o servidor (interface e API) |
| `npm run dev` e `npm run dev:web` | Desenvolvimento, em dois terminais |
| `npm run build` | Gera a interface em `dist/` |
| `npm test` e `npm run tipos` | Testes automáticos e verificação de tipos |
| `npm run criar-admin` | Cria um administrador |
| `npm run semear` | Inclui dados iniciais que ainda não existam |
| `npm run coletar-normas` | Baixa os textos das normas dos endereços oficiais |
| `npm run backup` | Faz uma cópia de segurança |
