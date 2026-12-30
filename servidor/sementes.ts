/**
 * Dados iniciais. Regra: nada aqui é apresentado como confirmado sem que a página oficial tenha sido aberta.
 * Levantamento de 30/12/2026 feito por busca na internet; os sites oficiais não estavam acessíveis no ambiente de construção.
 * Por isso a confiança é, no máximo, "fonte_secundaria" e "ultima_verificacao" fica vazia ("nunca verificado").
 */
type Item = Record<string, unknown>;
const LEVANTAMENTO = "Levantado por busca em 30/12/2026, sem abertura da página oficial. Confira na fonte antes de usar.";
const nota = (t = "") => [t, LEVANTAMENTO].filter(Boolean).join("\n\n");
const sec = { confianca: "fonte_secundaria" }, nao = { confianca: "nao_confirmado" };
const OJRS = "https://sul21.com.br/noticias/cultura/2026/12/orquestra-jovem-do-rs-realiza-concerto-gratuito-de-natal-nesta-sexta-feira-11/";
const OJRS_LISTA = "https://expansao.co/orquestra-jovem-do-rs-apresenta-concerto-no-palacio-da-justica-na-quarta-feira/";
const CASA = "https://slnegociosecia.com.br/orquestra-jovem-e-escola-casa-da-musica-apresentam-concerto-em-sao-leopoldo/";
const SHELL = "https://www.shell.com.br/sustentabilidade/sociedade/patrocinios-e-parcerias.html";

export const projetos: (Item & { despesas: Item[] })[] = [
  {
    nome: "Orquestra Jovem da Fábrica de Sonhos — Violinos", pronac: "2515700", mecanismo: "rouanet", situacao: "captacao_concluida",
    resumo: "Projeto da Orquestra Jovem da Fábrica de Sonhos aprovado na Lei Rouanet, com formação em violino. A captação foi integralmente realizada e a execução ainda não começou.",
    areas: ["musica", "formacao_musical", "orquestras", "criancas_adolescentes"], municipio: "Porto Alegre", uf: "RS", valor_captado: 40000,
    observacoes: "Dados informados pela instituição: valor captado de aproximadamente R$ 40 mil e execução até agosto de 2027. Confirmar no SALIC o valor exato, o valor aprovado e o dia final da execução (por isso o campo de data está vazio).\n\nAs despesas já financiadas deste projeto não podem ser apresentadas como necessidade de outro projeto.",
    despesas: [{ descricao: "Violinos e atividades do projeto Violinos (PRONAC 2515700)", situacao: "financiada" }],
  },
  {
    nome: "Naipe de Violoncelos", mecanismo: "rouanet", situacao: "em_captacao",
    resumo: "Projeto de formação musical para crianças e adolescentes com aulas coletivas de violoncelo e quatro apresentações. Aprovado para captação na Lei Rouanet; nenhum valor captado.",
    metodologia: "Aulas coletivas de violoncelo, com atividades culturais e formativas. O projeto prevê seis violoncelos: é a quantidade de instrumentos, e não o número de alunos.",
    publico: "Crianças e adolescentes. O número de participantes ainda precisa ser informado.",
    areas: ["musica", "musica_erudita", "formacao_musical", "orquestras", "educacao", "criancas_adolescentes", "formacao_artistica", "aquisicao_instrumentos"], municipio: "Porto Alegre", uf: "RS", valor_captado: 0,
    observacoes: "Falta informar, a partir do SALIC: PRONAC, valor aprovado, prazo de captação, período de execução, enquadramento (artigo 18 ou 26) e número de participantes. Enquanto o projeto não for conferido no SALIC, o sistema não registra envio de propostas.",
    despesas: [{ descricao: "Aquisição de violoncelos", quantidade: 6, situacao: "a_captar" }],
  },
];

export const empresas: (Item & { apoios?: Item[] })[] = [
  {
    nome: "Instituto Cultural Vale", setor: "Mineração (instituto empresarial)", abrangencia: "nacional", site: "https://institutoculturalvale.org", ...sec,
    mecanismos: ["rouanet"], areas: ["musica", "formacao_artistica", "patrimonio", "cultura_geral"], canal: "selecao_periodica", periodo_propostas: "Em 2026: 16 de abril a 15 de maio. Edição de 2027 não anunciada.",
    historico: "Mantém chamada anual para projetos via Lei Rouanet (R$ 30 milhões em 2026).", regulamento: "https://institutoculturalvale.org/wp-content/uploads/2026/04/Regulamento-Chamada-Instituto-Cultural-Vale-2026-16-Abr-2026-14h50.pdf",
    fonte_url: "https://institutoculturalvale.org/wp-content/uploads/2026/04/Regulamento-Chamada-Instituto-Cultural-Vale-2026-16-Abr-2026-14h50.pdf",
    observacoes: nota("Chamada já encerrada. Acompanhar o site a partir de março de 2027."),
  },
  {
    nome: "Shell Brasil", setor: "Petróleo e energia", abrangencia: "nacional", site: "https://www.shell.com.br", ...sec,
    mecanismos: ["rouanet"], areas: ["musica", "orquestras", "formacao_artistica", "cultura_geral"], canal: "selecao_periodica", periodo_propostas: "Próximo período informado: 1º de março a 31 de outubro de 2027.",
    canal_inscricao: SHELL, fonte_url: SHELL, historico: "Informa patrocinar projetos pela Lei Rouanet e pela Lei de Incentivo ao Esporte; 79 iniciativas socioculturais em 2026.",
    perfil_projetos: "Manutenção de equipamentos culturais, festivais e ações formativas. Já patrocinou orquestra jovem e concerto com jovens músicos em Porto Alegre.",
    observacoes: nota("Prioridade para 2027: o período de envio ainda vai abrir e há apoio documentado a orquestras jovens, inclusive em Porto Alegre."),
    apoios: [
      { projeto_apoiado: "Orquestra Sinfônica Brasileira Jovem (OSB Jovem)", ano: 2025, mecanismo: "rouanet", descricao: "Edital da OSB Jovem apresenta a Shell como patrocinadora, com o Ministério da Cultura.", fonte_url: "https://www.osb.com.br/wp-content/uploads/2025/09/TIMBRADO-EDITAL-JOVEM-.docx-1.pdf" },
      { projeto_apoiado: "Concerto de Loma Solaris com a Orquestra Jovem do RS (temporada do Multipalco Eva Sopher)", ano: 2026, descricao: "Patrocínio máster da temporada do Multipalco, em Porto Alegre. O apoio é à temporada, não à orquestra.", fonte_url: "https://rdopiniao.com.br/2026/06/15/loma-solaris-e-orquestra-jovem-do-rio-grande-do-sul-reunem-obras-do-cancioneiro-gaucho-da-mpb-e-do-universo-pop-em-concerto-gratuito/" },
    ],
  },
  {
    nome: "Petrobras", setor: "Petróleo e energia", abrangencia: "nacional", site: "https://petrobras.com.br", ...sec, mecanismos: ["rouanet"], areas: ["musica", "orquestras", "cultura_geral"],
    canal: "selecao_periodica", periodo_propostas: "Em 2026: 1º a 31 de julho. Próxima edição não anunciada.", canal_inscricao: "https://petrobras.com.br/cultural/selecoes-publicas-culturais",
    regulamento: "https://petrobras.com.br/documents/2677942/44704038/26.07.03.REGULAMENTO+2026.pdf/e72bc86a-5a34-ebb4-249a-bedc0b041093", fonte_url: "https://petrobras.com.br/documents/2677942/44704038/26.07.03.REGULAMENTO+2026.pdf/e72bc86a-5a34-ebb4-249a-bedc0b041093",
    historico: "Seleção Petrobras Cultural 2026, com R$ 270 milhões via Lei Rouanet.", observacoes: nota("Seleção de grande porte e muito concorrida; projetos para execução a partir de maio de 2027."),
  },
  {
    nome: "Transpetro", setor: "Transporte de petróleo e gás", abrangencia: "nacional", site: "https://transpetro.com.br", ...sec, mecanismos: ["rouanet"], areas: ["musica", "formacao_musical", "criancas_adolescentes", "inclusao_social"],
    canal: "selecao_periodica", periodo_propostas: "Ciclo II: 11 a 25 de novembro de 2026. Encerrado.", regulamento: "https://transpetro.com.br/data/files/D8/64/43/9C/EA3C1A104ACC22E9D8098204/RegulamentoTranspetroEmMovimento_Ciclo2.pdf",
    fonte_url: "https://transpetro.com.br/data/files/D8/64/43/9C/EA3C1A104ACC22E9D8098204/RegulamentoTranspetroEmMovimento_Ciclo2.pdf", perfil_projetos: "A primeira edição mencionava escolas de música para crianças em vulnerabilidade.",
    observacoes: nota("Boa aderência ao perfil da Fábrica de Sonhos. Janela de inscrição curta (duas semanas): preparar a documentação antes de um novo ciclo."),
  },
  {
    nome: "Grupo Equatorial (CEEE Equatorial)", setor: "Energia elétrica", localizacao: "Concessão no RS e em outros seis estados", uf: "RS, AL, AP, GO, MA, PA, PI", abrangencia: "regional", site: "https://ceee.equatorialenergia.com.br", ...sec,
    mecanismos: ["rouanet"], areas: ["musica", "orquestras", "formacao_musical", "criancas_adolescentes", "cultura_geral"], canal: "selecao_periodica", periodo_propostas: "Em 2025: inscrições até 25 de julho, na plataforma Prosas. Edições posteriores não localizadas.",
    canal_inscricao: "https://grupoequatorial.prosas.com.br", fonte_url: "https://ceee.equatorialenergia.com.br/ceee/noticias_/grupo-equatorial-lanca-edital-e-investira-ate-r-17-milhoes-em-projetos-culturais-e-esportivos-em-sete-estados",
    historico: "Edital de 2025 com até R$ 17 milhões para projetos aprovados em leis federais, incluindo o Rio Grande do Sul.",
    perfil_projetos: "Patrocinou projeto de formação orquestral para crianças e adolescentes em Porto Alegre.",
    observacoes: nota("Alta prioridade: apoiou em Porto Alegre um projeto muito parecido com o da Fábrica de Sonhos. O edital de 2025 exigia PRONAC publicado e aceitava no máximo dois projetos por proponente. Segundo o levantamento, em projetos Rouanet só foram aceitos os de dedução integral (100%): conferir o enquadramento do projeto Violoncelos."),
    apoios: [{ projeto_apoiado: "Orquestra Jovem do Rio Grande do Sul", ano: 2026, mecanismo: "rouanet", descricao: "R$ 200 mil pela Lei Rouanet, por meio do edital de patrocínios de 2025.", fonte_url: OJRS }],
  },
  {
    nome: "Banrisul", setor: "Banco", localizacao: "Porto Alegre/RS", uf: "RS", abrangencia: "estadual", site: "https://www.banrisul.com.br", ...sec, mecanismos: ["recursos_proprios"], areas: ["musica", "orquestras", "cultura_geral"],
    canal: "selecao_periodica", periodo_propostas: "Programa 2027: 4 de maio a 30 de junho de 2026. Encerrado.", canal_inscricao: "https://www.banrisul.com.br/patrocinios", regulamento: "https://ww2.banrisul.com.br/bnm/data/1.%20Edital%20de%20Patroc%C3%ADnio%202027.pdf",
    fonte_url: "https://www.banrisul.com.br/bob/site/link/midias/54186_Cronograma-Edital-2027.pdf", historico: "Programa Banrisul de Patrocínios, com recursos diretos do banco. “Orquestra” aparece entre os segmentos da categoria cultural.",
    observacoes: nota("Atenção: segundo o levantamento, projetos vinculados a leis de incentivo não fazem parte do Programa de Patrocínios. O projeto Violoncelos (Rouanet) não deve ser inscrito ali sem confirmação; um projeto com recursos próprios poderia ser."),
    apoios: [{ projeto_apoiado: "Orquestra Jovem do Rio Grande do Sul", ano: 2026, descricao: "Citado entre os patrocinadores do projeto. O mecanismo não foi especificado.", fonte_url: OJRS_LISTA }],
  },
  {
    nome: "BRDE", setor: "Banco de desenvolvimento", localizacao: "RS, SC e PR", uf: "RS, SC, PR", abrangencia: "regional", site: "https://www.brde.com.br", ...sec, mecanismos: ["rouanet", "outro_incentivo"], areas: ["musica", "orquestras", "educacao", "cultura_geral"],
    canal: "selecao_periodica", periodo_propostas: "Em 2026: 16 de junho a 31 de agosto. Próxima edição não anunciada.", canal_inscricao: "https://incentivosfiscais.brde.com.br", regulamento: "https://incentivosfiscais.brde.com.br/Edital_Incentivos_Fiscais_2026.pdf",
    fonte_url: "https://brde.com.br/noticia/brde-abre-selecao-de-projetos-para-apoio-por-leis-de-incentivo-fiscal-em-2026/", historico: "Seleção anual de projetos já habilitados à captação em leis de incentivo.",
    observacoes: nota("Alta prioridade para 2027: aceita entidades do RS com projeto já aprovado para captação, que é a situação do Violoncelos."),
    apoios: [{ projeto_apoiado: "Orquestra Jovem do Rio Grande do Sul", ano: 2026, descricao: "Citado entre os patrocinadores do projeto. O mecanismo não foi especificado.", fonte_url: OJRS_LISTA }],
  },
  {
    nome: "Instituto Unimed/RS", setor: "Saúde (cooperativa)", localizacao: "Rio Grande do Sul", uf: "RS", abrangencia: "estadual", site: "https://institutounimedrs.org.br", ...sec, mecanismos: [], areas: ["cultura_geral", "inclusao_social"],
    canal: "cadastro_continuo", canal_inscricao: "https://institutounimedrs.org.br/solicitacao-de-patrocinio-a-projetos/", fonte_url: "https://institutounimedrs.org.br/solicitacao-de-patrocinio-a-projetos/",
    historico: "Mantém canal próprio para propostas aprovadas em leis de incentivo e em período de captação.",
    observacoes: nota("Boa oportunidade fora de edital: o canal é voltado a projetos já em captação. Confirmar se há período de envio, critérios e se aceita a Lei Rouanet."),
  },
  {
    nome: "Unimed Porto Alegre", setor: "Saúde (cooperativa)", localizacao: "Porto Alegre/RS", uf: "RS", abrangencia: "regional", ...sec, mecanismos: [], areas: ["musica", "orquestras"], canal: "programa_sem_chamada", fonte_url: OJRS_LISTA,
    observacoes: nota("Patrocina projeto semelhante em Porto Alegre, mas não foi localizada página própria para envio de projetos."),
    apoios: [{ projeto_apoiado: "Orquestra Jovem do Rio Grande do Sul", ano: 2026, descricao: "Citada entre os patrocinadores do projeto. O mecanismo não foi especificado.", fonte_url: OJRS_LISTA }],
  },
  {
    nome: "Santander Brasil", setor: "Banco", abrangencia: "nacional", site: "https://www.santander.com.br", ...sec, mecanismos: ["rouanet"], areas: ["educacao", "artes_visuais", "cultura_geral"], canal: "sob_consulta", periodo_propostas: "Sem período fixo; retorno informado em até 30 dias.",
    contato_institucional: "patrocinios@santander.com.br", canal_inscricao: "https://www.santander.com.br/patrocinios", fonte_url: "https://www.santander.com.br/patrocinios", historico: "Informa usar a Lei Rouanet, a Lei de Incentivo ao Esporte e leis municipais e estaduais de outros estados. Mantém o Farol Santander em Porto Alegre.",
    observacoes: nota("Um guia de terceiros menciona antecedência mínima de 90 dias; confirmar com o banco."),
  },
  {
    nome: "Bradesco", setor: "Banco", abrangencia: "nacional", site: "https://banco.bradesco", ...sec, mecanismos: ["rouanet"], areas: ["cultura_geral"], canal: "sob_consulta", contato_institucional: "patrocinios@bradesco.com.br",
    canal_inscricao: "https://banco.bradesco/html/classic/sobre/sustentabilidade/internas/conexao-com-a-comunidade.shtm", regulamento: "https://banco.bradesco/integridade/assets/pdf/Politica_de_Patrocinios.pdf",
    fonte_url: "https://banco.bradesco/html/classic/sobre/sustentabilidade/internas/conexao-com-a-comunidade.shtm", observacoes: nota("Ler a Norma de Gestão de Patrocínios antes de enviar proposta. Não foi localizada chamada pública."),
  },
  {
    nome: "Itaú Unibanco / Itaú Cultural", setor: "Banco", abrangencia: "nacional", site: "https://www.itaucultural.org.br", ...sec, mecanismos: ["rouanet", "recursos_proprios"], areas: ["cultura_geral", "formacao_artistica"], canal: "programa_sem_chamada",
    fonte_url: "https://www.itaucultural.org.br/institucional/perfildoinvestimento/2020/com_lei_federal_de_incentivo_a_cultura.html", historico: "Em 2020, o banco informou patrocínio a 116 projetos pela Lei Rouanet, escolhidos por comitê interno. O Itaú Cultural usa recursos diretos do banco desde 2017.",
    observacoes: nota("Dados antigos (2020). Não foi localizado canal atual de envio. O programa Rumos teve a última edição identificada em 2023-2024."),
  },
  {
    nome: "Lojas Renner S.A.", setor: "Varejo de moda", localizacao: "Porto Alegre/RS", abrangencia: "nacional", site: "https://www.lojasrennersa.com.br", ...sec, mecanismos: ["rouanet"], areas: ["cultura_geral"], canal: "sob_consulta",
    regulamento: "https://www.lojasrennersa.com.br/wp-content/uploads/2024/03/Apresentacao_politicacultural_2024_site.pdf", fonte_url: "https://www.lojasrennersa.com.br/wp-content/uploads/2024/03/Apresentacao_politicacultural_2024_site.pdf",
    perfil_projetos: "A política cultural menciona projetos artísticos já aprovados em leis de incentivo, com publicação em diário oficial.", observacoes: nota("Sede em Porto Alegre. O documento é de 2024: confirmar se a política e o canal continuam válidos."),
  },
  {
    nome: "EDP Brasil / Instituto EDP", setor: "Energia elétrica", abrangencia: "nacional", site: "https://www.edp.com.br", ...sec, mecanismos: ["rouanet", "lei_estadual_outra"], areas: ["educacao", "cultura_geral"], canal: "cadastro_continuo",
    canal_inscricao: "https://institutoedp.prosas.com.br", fonte_url: "https://institutoedp.prosas.com.br", historico: "Mantém bancos de projetos na plataforma Prosas e chamada anual de projetos incentivados.",
    observacoes: nota("O banco de projetos menciona leis estaduais de SP, ES e GO e também a Lei Rouanet. Não foi confirmada atuação no Rio Grande do Sul: verificar antes de investir tempo."),
  },
  {
    nome: "Engie Brasil", setor: "Energia elétrica", abrangencia: "nacional", site: "https://www.engie.com.br", ...sec, mecanismos: ["rouanet"], areas: ["cultura_geral"], canal: "selecao_periodica", periodo_propostas: "Último edital identificado: 2024 (Comitê de Patrocínios), na plataforma Prosas.",
    fonte_url: "https://prosas.com.br/editais/14460-2024-edital-comite-de-patrocinios", observacoes: nota("Não foi localizada edição atual do edital. A empresa publica uma cartilha sobre a Lei Rouanet, baseada na instrução normativa anterior (23/2025)."),
  },
  {
    nome: "Sicredi", setor: "Cooperativa de crédito", abrangencia: "regional", site: "https://www.sicredi.com.br", ...sec, mecanismos: ["recursos_proprios"], areas: ["educacao", "inclusao_social", "desenvolvimento_comunitario", "cultura_geral"], canal: "selecao_periodica",
    fonte_url: "https://www.sicredi.com.br/media/coop/filer_public/2026/12/02/edital_fundo_social_2027_8a_edicao-5c93f.pdf", historico: "Fundo Social: cada cooperativa publica seu próprio edital, com recursos próprios (não é Lei Rouanet).",
    observacoes: nota("Identificar qual cooperativa Sicredi atende Porto Alegre e consultar o edital dela. Normalmente a entidade precisa ser da área de atuação da cooperativa."),
  },
  { nome: "Gerdau", setor: "Siderurgia", localizacao: "Origem no Rio Grande do Sul", abrangencia: "nacional", site: "https://www2.gerdau.com.br", ...nao, mecanismos: [], areas: [], canal: "sem_canal", observacoes: nota("Nenhum canal de recebimento nem apoio recente foi comprovado na pesquisa. Consultar no SALIC os incentivos da empresa.") },
  ...([["Stihl Brasil", "Máquinas e ferramentas (São Leopoldo/RS)"], ["Gedore Brasil", "Ferramentas (São Leopoldo/RS)"], ["Fraport Brasil", "Aeroportos (Porto Alegre e Fortaleza)"], ["TKE Elevadores", "Elevadores"], ["TDK", "Componentes eletrônicos"]] as const).map(([nome, setor]) => ({
    nome, setor, uf: "RS", abrangencia: "regional", ...sec, mecanismos: ["rouanet"], areas: ["musica", "orquestras", "formacao_musical"], canal: "programa_sem_chamada", fonte_url: CASA,
    observacoes: nota("Citada como patrocinadora de orquestra jovem pela Lei Rouanet. Não foi localizada página para envio de projetos: a abordagem é por contato institucional."),
    apoios: [{ projeto_apoiado: "Orquestra Jovem e Escola Casa da Música (Porto Alegre)", mecanismo: "rouanet", descricao: "Citada como patrocinadora no concerto em São Leopoldo. Ano a confirmar na notícia.", fonte_url: CASA }],
  })),
];

const GOV = "https://www.gov.br/cultura/pt-br/";
export const editais: (Item & { empresa?: string })[] = [
  {
    nome: "Projetos incentivados Shell — ciclo 2027", instituicao: "Shell Brasil", empresa: "Shell Brasil", descricao: "Período de envio de projetos culturais e esportivos aprovados em leis de incentivo.", areas: ["musica", "orquestras", "formacao_artistica", "cultura_geral"], mecanismos: ["rouanet"], abrangencia: "nacional",
    requisitos: "Critérios e documentos não confirmados; consultar o formulário quando abrir.", data_abertura: "2027-03-01", data_encerramento: "2027-10-31", link_oficial: SHELL, fonte_url: SHELL, ...sec, observacoes: nota("Principal janela futura identificada para o projeto Violoncelos."),
  },
  {
    nome: "Editais Sedac 43 e 44/2026 — Audiovisual", instituicao: "Secretaria de Estado da Cultura do RS", descricao: "Dois editais para o setor audiovisual.", areas: ["audiovisual"], mecanismos: ["fundo_publico"], abrangencia: "estadual", ufs: "RS", valor_total: 19600000, data_encerramento: "2027-01-14",
    link_oficial: "https://cultura.rs.gov.br/editais-2026-sedac", fonte_url: "https://estado.rs.gov.br/governo-do-estado-lanca-editais-para-setor-audiovisual-com-investimento-de-r-19-6-milhoes", ...sec, observacoes: nota("Inscrições até as 16h59 de 14/01/2027, segundo a notícia. Não atende projetos de formação musical; consta para acompanhamento."),
  },
  {
    nome: "Banrisul Cultural — Mobilidade e Conexões", instituicao: "Banrisul Cultural", empresa: "Banrisul", descricao: "Bolsas de R$ 2,5 mil a R$ 20 mil para residentes no RS participarem de atividades culturais.", areas: ["cultura_geral", "formacao_artistica"], mecanismos: ["recursos_proprios"], abrangencia: "estadual", ufs: "RS", valor_maximo: 20000, fluxo_continuo: true,
    link_oficial: "https://banrisulcultural.com.br/projeto/mobilidade-conexoes/", regulamento: "https://banrisulcultural.com.br/wp-content/uploads/2026/04/Edital-Banrisul-Cultural-Mobilidade-e-Conexoes.pdf", fonte_url: "https://banrisulcultural.com.br/projeto/mobilidade-conexoes/", ...sec, observacoes: nota("É bolsa de mobilidade, não patrocínio de projeto. Pode servir a professores e músicos."),
  },
  {
    nome: "Fundo Social Sicredi 2027 (Vale do Rio Pardo)", instituicao: "Sicredi Vale do Rio Pardo", empresa: "Sicredi", descricao: "Edital do fundo social da cooperativa, com recursos próprios.", areas: ["educacao", "desenvolvimento_comunitario", "cultura_geral"], mecanismos: ["recursos_proprios"], abrangencia: "regional", ufs: "RS",
    regulamento: "https://www.sicredi.com.br/media/coop/filer_public/2026/12/02/edital_fundo_social_2027_8a_edicao-5c93f.pdf", fonte_url: "https://www.sicredi.com.br/media/coop/filer_public/2026/12/02/edital_fundo_social_2027_8a_edicao-5c93f.pdf", ...nao, observacoes: nota("Datas não lidas. Atende a área da cooperativa, que provavelmente não inclui Porto Alegre."),
  },
  {
    nome: "Programa Rouanet no Interior", instituicao: "Ministério da Cultura", descricao: "Programa federal para projetos em municípios do interior.", areas: ["cultura_geral"], mecanismos: ["rouanet"], abrangencia: "nacional",
    link_oficial: GOV + "assuntos/editais/inscricoes-em-andamento/edital-programa-rouanet-no-interior/edital-programa-rouanet-no-interior", fonte_url: GOV + "assuntos/editais/inscricoes-em-andamento/edital-programa-rouanet-no-interior/edital-programa-rouanet-no-interior", ...nao, observacoes: nota("Datas e municípios contemplados não confirmados. Pelo nome, é voltado ao interior: verificar se Porto Alegre fica de fora."),
  },
  {
    nome: "Programa Rouanet nas Favelas 2", instituicao: "Ministério da Cultura, com Vale e CUFA", empresa: "Instituto Cultural Vale", areas: ["cultura_geral", "inclusao_social", "desenvolvimento_comunitario"], mecanismos: ["rouanet"], abrangencia: "regional", ufs: "PA, MG, DF, PE, RJ, MA, SP, ES",
    valor_total: 10000000, valor_maximo: 200000, requisitos: "Execução em favelas e comunidades urbanas das cidades do edital: Belém, Belo Horizonte, Distrito Federal, Recife, Rio de Janeiro, São Luís, São Paulo e Vitória.", data_abertura: "2026-08-15", data_encerramento: "2026-10-13", execucao_inicio: "2027-05-01",
    link_oficial: GOV + "assuntos/editais/inscricoes-em-andamento/programa-rouanet-nas-favelas-2", fonte_url: GOV + "assuntos/noticias/prazo-de-inscricao-no-programa-rouanet-nas-favelas-2-termina-em-13-de-outubro", ...sec, observacoes: nota("Porto Alegre não está entre as cidades desta edição."),
  },
  {
    nome: "Programa Rouanet Centro-Oeste", instituicao: "Ministério da Cultura", areas: ["cultura_geral"], mecanismos: ["rouanet"], abrangencia: "regional", ufs: "DF, GO, MT, MS", data_abertura: "2026-06-16", data_encerramento: "2026-08-13",
    link_oficial: GOV + "assuntos/editais/inscricoes-abertas/programa-rouanet-centro-oeste/programa-rouanet-centro-oeste", fonte_url: GOV + "assuntos/editais/inscricoes-abertas/programa-rouanet-centro-oeste/programa-rouanet-centro-oeste", ...sec, observacoes: nota(),
  },
  {
    nome: "Seleção Transpetro em Movimento — Ciclo II", instituicao: "Transpetro", empresa: "Transpetro", areas: ["musica", "formacao_musical", "criancas_adolescentes", "inclusao_social"], mecanismos: ["rouanet"], abrangencia: "nacional", valor_total: 15000000, data_abertura: "2026-11-11", data_encerramento: "2026-11-25", data_resultado: "2027-04-26",
    regulamento: "https://transpetro.com.br/data/files/D8/64/43/9C/EA3C1A104ACC22E9D8098204/RegulamentoTranspetroEmMovimento_Ciclo2.pdf", fonte_url: "https://transpetro.com.br/data/files/D8/64/43/9C/EA3C1A104ACC22E9D8098204/RegulamentoTranspetroEmMovimento_Ciclo2.pdf", ...sec,
    observacoes: nota("Valor total: R$ 15 milhões para cultura, de R$ 25 milhões somando esporte, segundo notícias. Projetos para 2027 a 2029."),
  },
  {
    nome: "Programa Banrisul de Patrocínios 2027", instituicao: "Banrisul", empresa: "Banrisul", areas: ["musica", "orquestras", "cultura_geral"], mecanismos: ["recursos_proprios"], abrangencia: "estadual", ufs: "RS", data_abertura: "2026-05-04", data_encerramento: "2026-06-30", execucao_inicio: "2027-01-01", execucao_fim: "2027-12-31",
    requisitos: "Segundo o levantamento, projetos vinculados a leis de incentivo não participam deste programa.", link_oficial: "https://www.banrisul.com.br/patrocinios", regulamento: "https://ww2.banrisul.com.br/bnm/data/1.%20Edital%20de%20Patroc%C3%ADnio%202027.pdf", fonte_url: "https://www.banrisul.com.br/bob/site/link/midias/54186_Cronograma-Edital-2027.pdf", ...sec, observacoes: nota(),
  },
  {
    nome: "Seleção Pública BRDE 2026 — Leis de Incentivo Fiscal", instituicao: "BRDE", empresa: "BRDE", areas: ["cultura_geral", "educacao"], mecanismos: ["rouanet", "outro_incentivo"], abrangencia: "regional", ufs: "PR, SC, RS", perfil_proponentes: "Entidades do PR, de SC e do RS com projeto já aprovado para captação.", data_abertura: "2026-06-16", data_encerramento: "2026-08-31",
    link_oficial: "https://incentivosfiscais.brde.com.br", regulamento: "https://incentivosfiscais.brde.com.br/Edital_Incentivos_Fiscais_2026.pdf", fonte_url: "https://brde.com.br/noticia/brde-abre-selecao-de-projetos-para-apoio-por-leis-de-incentivo-fiscal-em-2026/", ...sec, observacoes: nota("Perfil muito aderente. Acompanhar a edição de 2027."),
  },
  {
    nome: "Chamada Instituto Cultural Vale 2026", instituicao: "Instituto Cultural Vale", empresa: "Instituto Cultural Vale", areas: ["musica", "patrimonio", "formacao_artistica", "cultura_geral"], mecanismos: ["rouanet"], abrangencia: "nacional", valor_total: 30000000, valor_maximo: 1500000, data_abertura: "2026-04-16", data_encerramento: "2026-05-15", data_resultado: "2026-10-31", requisitos: "Até três projetos por CNPJ.",
    regulamento: "https://institutoculturalvale.org/wp-content/uploads/2026/04/Regulamento-Chamada-Instituto-Cultural-Vale-2026-16-Abr-2026-14h50.pdf", fonte_url: "https://alertaeditais.com.br/edital/chamada-instituto-cultural-vale-2026-bxryp/", ...sec, observacoes: nota("O valor máximo vem de fonte secundária."),
  },
  {
    nome: "Seleção Petrobras Cultural 2026", instituicao: "Petrobras", empresa: "Petrobras", areas: ["musica", "orquestras", "cultura_geral"], mecanismos: ["rouanet"], abrangencia: "nacional", valor_total: 270000000, data_abertura: "2026-07-01", data_encerramento: "2026-07-31", data_resultado: "2026-11-30", execucao_inicio: "2027-05-01", execucao_fim: "2028-04-30",
    link_oficial: "https://petrobras.com.br/cultural/selecoes-publicas-culturais", regulamento: "https://petrobras.com.br/documents/2677942/44704038/26.07.03.REGULAMENTO+2026.pdf/e72bc86a-5a34-ebb4-249a-bedc0b041093", fonte_url: "https://petrobras.com.br/documents/2677942/44704038/26.07.03.REGULAMENTO+2026.pdf/e72bc86a-5a34-ebb4-249a-bedc0b041093", ...sec, observacoes: nota(),
  },
  {
    nome: "Chamada EDP de Projetos Incentivados 2026", instituicao: "Instituto EDP", empresa: "EDP Brasil / Instituto EDP", areas: ["educacao", "cultura_geral"], mecanismos: ["outro_incentivo"], abrangencia: "nacional", valor_total: 12000000, data_abertura: "2026-07-15", data_encerramento: "2026-08-31",
    link_oficial: "https://prosas.com.br/editais/18315-chamada-edp-de-projetos-incentivados-sim-para-cuidar-do-futuro-2026", fonte_url: "https://prosas.com.br/editais/18315-chamada-edp-de-projetos-incentivados-sim-para-cuidar-do-futuro-2026", ...sec, observacoes: nota("Segundo o levantamento, esta chamada cobria esporte, reciclagem, fundos do idoso e da criança, PRONAS e PRONON; a Lei Rouanet não aparece na lista."),
  },
  {
    nome: "LIC/RS — Edital 27/2026 (eventos do 1º semestre de 2027)", instituicao: "Secretaria de Estado da Cultura do RS", areas: ["musica", "cultura_geral"], mecanismos: ["lic_rs"], abrangencia: "estadual", ufs: "RS", data_abertura: "2026-08-03", data_encerramento: "2026-09-30", requisitos: "Inscrição no Cadastro Estadual de Proponentes Culturais (CEPC).",
    link_oficial: "https://cultura.rs.gov.br/edital-da-lic-para-eventos-culturais-do-1-semestre-de-2027-esta-com-inscricoes-abertas", fonte_url: "https://cultura.rs.gov.br/edital-da-lic-para-eventos-culturais-do-1-semestre-de-2027-esta-com-inscricoes-abertas", ...sec, observacoes: nota("É lei estadual (Pró-Cultura RS), distinta da Lei Rouanet: exige projeto e cadastro próprios. A Sedac informou ter atingido em 2026 a meta anual da LIC."),
  },
];

export const eventos: (Item & { empresa?: string })[] = [
  { titulo: "Conferir calendário 2027 da LIC/RS", tipo: "previsao_abertura", data: "2027-01-29", estimativa: true, fonte_url: "https://cultura.rs.gov.br/sedac-lanca-novo-edital-e-anuncia-calendario-da-lic-para-2026", observacoes: "Estimativa: em 2026 o calendário saiu em 29 de janeiro." },
  { titulo: "Início do período de propostas no SALIC", tipo: "periodo_recorrente", data: "2027-02-01", estimativa: true, fonte_url: GOV + "assuntos/lei-rouanet/textos/quem-pode-participar-do-mecanismo-da-lei-rouanet", observacoes: "Fontes divergem sobre o fim do período (outubro ou novembro). Confirmar na instrução normativa em vigor; há previsão de nova norma em 2027." },
  { titulo: "Possível chamada do Instituto Cultural Vale", tipo: "previsao_abertura", data: "2027-04-16", empresa: "Instituto Cultural Vale", estimativa: true, observacoes: "Estimativa com base na edição de 2026 (16 de abril). Nada foi anunciado." },
  { titulo: "Possível Programa Banrisul de Patrocínios", tipo: "previsao_abertura", data: "2027-05-04", empresa: "Banrisul", estimativa: true, observacoes: "Estimativa com base na edição de 2026 (4 de maio). Nada foi anunciado." },
  { titulo: "Possível seleção do BRDE por leis de incentivo", tipo: "previsao_abertura", data: "2027-06-16", empresa: "BRDE", estimativa: true, observacoes: "Estimativa com base na edição de 2026 (16 de junho). Nada foi anunciado." },
  { titulo: "Possível Seleção Petrobras Cultural", tipo: "previsao_abertura", data: "2027-07-01", empresa: "Petrobras", estimativa: true, observacoes: "Estimativa com base na edição de 2026. A periodicidade anual não foi confirmada." },
  { titulo: "Possível edital de patrocínios do Grupo Equatorial", tipo: "previsao_abertura", data: "2027-07-01", empresa: "Grupo Equatorial (CEEE Equatorial)", estimativa: true, observacoes: "Estimativa com base na edição de 2025, com inscrições em julho. Verificar se houve edição em 2026." },
];

const PL = "https://www.planalto.gov.br/ccivil_03/";
const n = (nome: string, apelido: string, tipo: string, mecanismo: string, orgao: string, link_oficial: string, extra: Item = {}): Item => ({ nome, apelido, tipo, mecanismo, orgao, link_oficial, vigencia: "nao_verificada", ...extra });
export const normas: Item[] = [
  n("Lei nº 8.313, de 23 de dezembro de 1991", "Lei Rouanet", "lei", "rouanet", "Presidência da República", PL + "leis/l8313cons.htm", { numero: "8.313", data: "1991-12-23", tema: "incentivo fiscal, Pronac, patrocínio, doação, captação", ementa: "Institui o Programa Nacional de Apoio à Cultura (Pronac)." }),
  n("Decreto nº 11.453, de 23 de março de 2023", "Decreto do fomento à cultura", "decreto", "rouanet", "Presidência da República", PL + "_ato2023-2026/2023/decreto/d11453.htm", { numero: "11.453", data: "2023-03-23", tema: "fomento cultural, prestação de contas, contrapartida, acessibilidade", ementa: "Dispõe sobre os mecanismos de fomento do sistema de financiamento à cultura." }),
  n("Instrução Normativa MinC nº 29, de 29 de janeiro de 2026", "IN 29/2026", "instrucao_normativa", "rouanet", "Ministério da Cultura", GOV + "acesso-a-informacao/legislacao-e-normativas/instrucao-normativa-minc-no-29-de-29-de-janeiro-de-2026", { numero: "29", data: "2026-01-29", tema: "captação, readequação, prestação de contas, comprovação, divulgação, limites", ementa: "Procedimentos do mecanismo Incentivo a Projetos Culturais do Pronac.", observacoes: "Levantamento de 30/12/2026 (página não aberta): substituiu a IN 23/2025 e foi alterada pela IN 34/2026. O MinC conduziu consulta para nova norma, prevista para 2027. Conferir a vigência antes de decidir." }),
  n("Instrução Normativa MinC nº 34, de 11 de agosto de 2026", "IN 34/2026", "instrucao_normativa", "rouanet", "Ministério da Cultura", GOV + "acesso-a-informacao/institucional/atos-normativos/instrucoes-normativas", { numero: "34", data: "2026-08-11", tema: "patrimônio cultural, limites de projetos", ementa: "Altera a IN 29/2026 quanto a projetos de patrimônio cultural.", observacoes: "O endereço é o índice oficial de instruções normativas; falta localizar a página própria do ato." }),
  n("Instrução Normativa MinC nº 23, de 5 de fevereiro de 2025", "IN 23/2025", "instrucao_normativa", "rouanet", "Ministério da Cultura", GOV + "acesso-a-informacao/institucional/atos-normativos/instrucoes-normativas", { numero: "23", data: "2025-02-05", tema: "norma anterior", ementa: "Norma anterior do mecanismo de incentivo a projetos culturais.", observacoes: "Segundo o levantamento, foi revogada pela IN 29/2026. Pode ainda interessar a projetos aprovados sob ela (verificar a regra de transição). O endereço é o índice oficial; falta a página própria do ato." }),
  n("Manual do Proponente — Lei Rouanet (IN 2026)", "Manual do Proponente", "manual", "rouanet", "Ministério da Cultura", GOV + "centrais-de-conteudo/marcas-e-logotipos/marcas-rouanet/ManualdoProponenteIN2026DEFINITIVO2.pdf", { tema: "SALIC, proposta, cadastro, diligência, enquadramento", ementa: "Orientações para cadastro e apresentação de propostas no SALIC." }),
  n("Manual do Proponente — Módulo II: Monitoramento e Execução (2026)", "Manual do Proponente, Módulo II", "manual", "rouanet", "Ministério da Cultura", GOV + "assuntos/acoes-programas-e-politicas/lei-rouanet-1/arquivos/manual-do-proponente-modulo-2-2026.pdf", { tema: "execução, movimentação de recursos, readequação, comprovação, SALIC", ementa: "Orientações de execução e monitoramento de projetos." }),
  n("Lei nº 13.146, de 6 de julho de 2015", "Lei Brasileira de Inclusão", "lei", "geral", "Presidência da República", PL + "_ato2015-2018/2015/lei/l13146.htm", { numero: "13.146", data: "2015-07-06", tema: "acessibilidade, acessibilidade cultural", ementa: "Institui a Lei Brasileira de Inclusão da Pessoa com Deficiência." }),
  n("Lei nº 9.610, de 19 de fevereiro de 1998", "Lei de Direitos Autorais", "lei", "geral", "Presidência da República", PL + "leis/l9610.htm", { numero: "9.610", data: "1998-02-19", tema: "direitos autorais, execução pública, obras musicais", ementa: "Altera, atualiza e consolida a legislação sobre direitos autorais." }),
  n("Lei nº 8.069, de 13 de julho de 1990", "Estatuto da Criança e do Adolescente (ECA)", "lei", "geral", "Presidência da República", PL + "leis/l8069.htm", { numero: "8.069", data: "1990-07-13", tema: "crianças e adolescentes, proteção, imagem, autorização", ementa: "Dispõe sobre o Estatuto da Criança e do Adolescente." }),
  n("Lei nº 13.709, de 14 de agosto de 2018", "LGPD", "lei", "geral", "Presidência da República", PL + "_ato2015-2018/2018/lei/l13709.htm", { numero: "13.709", data: "2018-08-14", tema: "dados pessoais, dados de crianças e adolescentes", ementa: "Lei Geral de Proteção de Dados Pessoais." }),
  n("Lei nº 13.490, de 21 de julho de 2010 (RS)", "Pró-Cultura RS / LIC", "lei", "lic_rs", "Estado do Rio Grande do Sul", "https://ww3.al.rs.gov.br/filerepository/repLegis/arquivos/LEI%2013.490.pdf", { numero: "13.490", data: "2010-07-21", tema: "LIC/RS, ICMS, fundo de apoio à cultura", ementa: "Institui o Sistema Estadual Unificado de Apoio e Fomento às Atividades Culturais – Pró-Cultura.", observacoes: "Endereço do arquivo ainda não testado. Se a coleta falhar, localize a lei no site da Assembleia Legislativa e corrija o endereço ou envie o arquivo." }),
  n("Instrução Normativa Sedac nº 01/2026 (LIC/RS)", "IN Sedac 01/2026", "instrucao_normativa", "lic_rs", "Secretaria de Estado da Cultura do RS", "https://cultura.rs.gov.br/sedac-lanca-novo-edital-e-anuncia-calendario-da-lic-para-2026", { numero: "01/2026", data_publicacao: "2026-01-29", tema: "calendário, LIC/RS", ementa: "Estabelece o calendário anual da LIC/RS para 2026.", observacoes: "O endereço é a notícia oficial sobre a norma; falta localizar o texto da instrução." }),
  n("Lei Complementar nº 1.000, de 2023 (Porto Alegre)", "LIC-POA", "lei_complementar", "municipal_poa", "Município de Porto Alegre", "https://camarapoa.rs.gov.br/draco/processos/138897/LC_1000.pdf", { numero: "1.000", tema: "IPTU, ISSQN, incentivo municipal", ementa: "Institui sistema de fomento e incentivo às atividades culturais no Município.", observacoes: "Atenção: segundo notícia da Câmara Municipal, a lei produziria efeitos de 01/01/2024 até 31/12/2026. Não foi encontrada prorrogação nem decreto regulamentador. Confirmar com a Secretaria Municipal da Cultura antes de contar com este mecanismo em 2027." }),
];
/** [norma de origem, relação, norma de destino] — vínculos do levantamento, pelo nome usual. */
export const relacoes: [string, string, string][] = [
  ["Decreto do fomento à cultura", "regulamenta", "Lei Rouanet"], ["IN 29/2026", "regulamenta", "Lei Rouanet"], ["IN 29/2026", "revoga", "IN 23/2025"], ["IN 34/2026", "altera", "IN 29/2026"],
];

export const fontes: (Item & { empresa?: string; edital?: string })[] = [
  { nome: "MinC — Editais com inscrições abertas", url: GOV + "assuntos/editais/inscricoes-abertas", tipo: "portal" },
  { nome: "MinC — Instruções normativas", url: GOV + "acesso-a-informacao/institucional/atos-normativos/instrucoes-normativas", tipo: "portal", palavras_chave: "instrução normativa, instrucao-normativa" },
  { nome: "Sedac/RS — Editais 2026", url: "https://cultura.rs.gov.br/editais-2026-sedac", tipo: "portal" },
  { nome: "Prefeitura de Porto Alegre — Editais da cultura", url: "https://prefeitura.poa.br/smc/editais", tipo: "portal" },
  { nome: "Shell — Projetos incentivados", url: SHELL, tipo: "pagina", empresa: "Shell Brasil", edital: "Projetos incentivados Shell — ciclo 2027" },
  { nome: "Petrobras — Seleções públicas culturais", url: "https://petrobras.com.br/cultural/selecoes-publicas-culturais", tipo: "portal", empresa: "Petrobras" },
  { nome: "Transpetro — Página inicial", url: "https://transpetro.com.br", tipo: "portal", empresa: "Transpetro", palavras_chave: "patrocínio, transpetro em movimento" },
  { nome: "Banrisul — Patrocínios", url: "https://www.banrisul.com.br/patrocinios", tipo: "pagina", empresa: "Banrisul" },
  { nome: "BRDE — Incentivos fiscais", url: "https://incentivosfiscais.brde.com.br", tipo: "pagina", empresa: "BRDE" },
  { nome: "Grupo Equatorial — Prosas", url: "https://grupoequatorial.prosas.com.br", tipo: "portal", empresa: "Grupo Equatorial (CEEE Equatorial)" },
  { nome: "Instituto Unimed/RS — Solicitação de patrocínio", url: "https://institutounimedrs.org.br/solicitacao-de-patrocinio-a-projetos/", tipo: "pagina", empresa: "Instituto Unimed/RS" },
  { nome: "Instituto Cultural Vale", url: "https://institutoculturalvale.org", tipo: "portal", empresa: "Instituto Cultural Vale" },
].map((f) => ({ ...f, ativa: true }));
