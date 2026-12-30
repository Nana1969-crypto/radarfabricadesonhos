# Limitações conhecidas

Situação em 30/12/2026.

## Dados que ainda dependem de conferência

- **Nenhum edital ou empresa está confirmado em fonte oficial.** O levantamento foi feito por busca na internet, sem abrir as páginas, porque o ambiente de construção não tinha acesso aos sites. Tudo aparece como “Fonte secundária” ou “Não confirmado” e “Nunca verificado”.
- **A biblioteca começa sem os textos das normas.** Há cadastro e endereço de 14 documentos. Os textos entram pela rotina de coleta ou pelo envio do arquivo. Sem eles, o assistente normativo responde que não há fundamento suficiente.
- Três cadastros apontam para índice ou notícia, e não para o ato: IN MinC 34/2026, IN MinC 23/2025 e IN Sedac 01/2026. O endereço da Lei estadual 13.490/2010 não foi testado.
- **Projeto Violoncelos:** faltam PRONAC, valor aprovado, prazos, enquadramento e número de participantes. **Projeto Violinos:** o valor de R$ 40 mil é aproximado, e o dia final da execução não foi informado.
- Portarias do MinC, decreto estadual do Pró-Cultura e regulamento municipal de Porto Alegre não foram localizados e não estão cadastrados.

## Partes não testadas em uso real

- **Respostas redigidas por IA** e pesquisa na web: o código existe, mas não havia chave para testar. O modo de consulta, sem IA, foi testado.
- **Envio de e-mail** com um provedor real.
- **Coleta dos sites oficiais.** Foi testada com páginas simuladas. Sites que bloqueiam acesso automático ou montam o conteúdo no navegador podem falhar.
- **Publicação com Docker** e certificado HTTPS.

## Limites do funcionamento

- O monitoramento só cobre as páginas cadastradas e avisa que algo mudou; não interpreta a mudança nem altera editais sozinho.
- A coleta não lê PDF digitalizado como imagem, páginas que exigem acesso ou conteúdo carregado por JavaScript.
- Vigência de norma é sempre decisão de uma pessoa. O sistema detecta mudança de texto, não revogação feita por outro ato.
- A compatibilidade é uma triagem por critérios registrados, não uma previsão de aprovação.
- “Potencial de captação” soma o teto por projeto dos editais abertos e confirmados. Não é estimativa de receita.
- Uma única instância por banco. Atende bem a uma equipe pequena; não foi feito para muitos usuários simultâneos.
- Sem conexão, o aplicativo abre, mas não mostra dados. É proposital: evita guardar dados no aparelho e exibir prazos antigos.
- Não há recuperação de senha por e-mail nem verificação em duas etapas. Um administrador redefine senhas.
- Os alertas chegam dentro do sistema e por e-mail, sem notificação no celular.
- As respostas do sistema não substituem orientação jurídica nem consulta ao órgão responsável.
