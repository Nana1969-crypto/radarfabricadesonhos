# Limitações conhecidas

Situação em 30/12/2026.

## Dados que ainda dependem de conferência

- **Confirmado em fonte oficial em 29/12/2026:** os dois projetos (SALIC), os patrocínios marcados com fonte SALIC, e as chamadas Petrobras 2026, Vale 2026, Rouanet nas Favelas 2, Rouanet no Interior, Escolas Livres e LIC/RS 27/2026. Todas essas chamadas já encerraram.
- **Não confirmado:** Shell, Transpetro, Banrisul, BRDE, Instituto Unimed/RS, Santander, Sicredi, Gerdau, Itaú, Bradesco, Renner, EDP e Engie, entre outros. Os sites recusaram o acesso, não exibiram texto ou não foram abertos. Aparecem como “Fonte secundária” ou “Não confirmado”.
- **Projeto Violoncelos:** falta o fim do prazo de captação, que a API do SALIC não informa. Enquanto ele não for registrado, o sistema bloqueia propostas. Há ainda uma divergência: o SALIC cita “6 vagas”, e a instituição informa seis instrumentos.
- **Projeto Violinos:** o SALIC já o classifica como “em execução”; a instituição informa que a execução não começou.
- **Normas que a coleta não obteve:** Lei estadual 13.490/2010 e Decreto 57.531/2024 (o site da Assembleia não era acessível daqui), Lei Complementar 1.000/2023 de Porto Alegre (site sem resposta) e Manual do Proponente, Módulo II (página com acesso restrito). Rode a coleta no servidor ou envie os arquivos pela tela da norma.
- Portarias do MinC não estão cadastradas. A mais importante para vocês é a que autorizou a captação do projeto Violoncelos.

## Partes não testadas em uso real

- **Respostas redigidas por IA** e pesquisa na web: o código existe, mas não havia chave para testar. O modo de consulta, sem IA, foi testado com as normas reais.
- **Envio de e-mail** com um provedor real.
- **Publicação com Docker** e certificado HTTPS.
- **Rotinas automáticas por vários dias seguidos.** Foram executadas manualmente e em testes.

## Limites do funcionamento

- O monitoramento só cobre as páginas cadastradas e avisa que algo mudou; não interpreta a mudança nem altera editais sozinho.
- Na verificação real de 30/12/2026, 8 das 13 páginas monitoradas responderam. Shell, Petrobras, Banrisul, BRDE e Instituto Unimed/RS recusaram o acesso ou não exibiram texto: precisam de conferência manual periódica.
- A coleta não lê PDF digitalizado como imagem, páginas que exigem acesso ou conteúdo carregado por JavaScript.
- Vigência de norma é sempre decisão de uma pessoa. O sistema detecta mudança de texto, não revogação feita por outro ato.
- Sem IA, a consulta normativa mede palavras em comum. Em 26 perguntas de teste, recusou 9 das 10 fora do tema; a exceção foi “licença-maternidade”, que mostrou um artigo do ECA sem responder. Leia sempre o trecho.
- A pesquisa de patrocinadores no SALIC analisa os oito projetos mais recentes com o termo no nome e só mostra empresas, não pessoas físicas.
- A compatibilidade é uma triagem por critérios registrados, não uma previsão de aprovação.
- “Potencial de captação” soma o teto por projeto dos editais abertos e confirmados. Não é estimativa de receita.
- Uma única instância por banco. Atende bem a uma equipe pequena; não foi feito para muitos usuários simultâneos.
- Sem conexão, o aplicativo abre, mas não mostra dados. É proposital: evita guardar dados no aparelho e exibir prazos antigos.
- Não há recuperação de senha por e-mail nem verificação em duas etapas. Um administrador redefine senhas.
- Os alertas chegam dentro do sistema e por e-mail, sem notificação no celular.
- As respostas do sistema não substituem orientação jurídica nem consulta ao órgão responsável.
