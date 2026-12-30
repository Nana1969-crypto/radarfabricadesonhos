# Serviços externos e variáveis de ambiente

| Serviço | Para quê | Obrigatório | Custo | Dados enviados |
|---|---|---|---|---|
| Hospedagem com disco persistente e domínio | Manter o sistema no ar | Sim | Varia | Todos (ficam no seu servidor) |
| Claude API (Anthropic) | Redação dos assistentes e pesquisa de oportunidades na web | Não | Por uso | A pergunta, trechos de normas e dados de editais, empresas e projetos. **Dados pessoais de contatos não são enviados.** |
| Servidor de e-mail (SMTP) | Resumo diário de alertas novos | Não | Depende do provedor | Título e texto dos alertas |
| Sites oficiais (Planalto, MinC, Sedac/RS, empresas) | Textos das normas e mudanças em páginas | Só para o monitoramento | Gratuito | Nenhum: apenas leitura de páginas públicas |

Não há serviço de análise, publicidade ou rastreamento. As fontes tipográficas são servidas pelo próprio sistema.

O SALIC é consultado pela API pública `https://api.salic.cultura.gov.br/api/v1`, sem chave nem senha. O sistema só lê: não envia nada ao SALIC. Ele compara os dados, avisa sobre mudanças e espera uma pessoa decidir se atualiza o cadastro. O prazo final de captação não vem na API e precisa ser conferido na portaria.

## Variáveis

O modelo está em [`.env.example`](../.env.example). O arquivo `.env` nunca deve ser enviado ao repositório (já está no `.gitignore`).

| Variável | Uso |
|---|---|
| `NODE_ENV` | `production` ativa o cookie seguro (HTTPS obrigatório) |
| `PORT`, `HOST` | Porta e endereço de escuta |
| `DOMINIO` | Endereço público, usado pelo `docker-compose.yml` |
| `PASTA_DADOS` | Banco, documentos e backups. Precisa ser persistente |
| `ATRAS_DE_PROXY` | `true` quando houver proxy HTTPS na frente. Com acesso direto, use `false` |
| `ADMIN_NOME`, `ADMIN_EMAIL`, `ADMIN_SENHA` 🔒 | Primeiro administrador. Apagar a senha depois |
| `ANTHROPIC_API_KEY` 🔒 | Ativa a IA |
| `MODELO_IA` | Modelo usado pelos assistentes |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USUARIO`, `SMTP_SENHA` 🔒 | Servidor de e-mail |
| `EMAIL_REMETENTE`, `EMAIL_ALERTAS` | Remetente e destinatários dos alertas |
| `URL_PUBLICA` | Endereço do sistema, para os links dos e-mails. O docker-compose preenche a partir de `DOMINIO` |
| `PESQUISA_IA` | `false` impede a pesquisa na web com IA dentro da atualização de editais. Sem `ANTHROPIC_API_KEY` ela não ocorre |
| `AGENDADOR` | `false` desliga as rotinas automáticas |
| `BACKUPS_MANTIDOS` | Quantidade de cópias guardadas |

🔒 = segredo.

## Sobre a Claude API

A chave é criada em <https://platform.claude.com>. Se o modelo principal recusar uma pergunta, o sistema pede à própria API que outro modelo responda (`fallbacks`). O modelo padrão exige retenção de dados por 30 dias pela Anthropic; se a instituição precisar de retenção zero, troque `MODELO_IA`.
