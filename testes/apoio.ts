import fs from "node:fs";
import os from "node:os";
import path from "node:path";
process.env.PASTA_DADOS = fs.mkdtempSync(path.join(os.tmpdir(), "radar-"));
delete process.env.ANTHROPIC_API_KEY;
const { abrirBanco } = await import("../servidor/banco.ts");
export const novoBanco = () => abrirBanco(":memory:");

/** Texto FICTÍCIO, só para testes. Não reproduz nenhuma norma real. */
export const leiFicticia = `LEI FICTÍCIA DE TESTE
CAPÍTULO I
DISPOSIÇÕES GERAIS
Art. 1º Esta norma fictícia institui o programa de fomento a bandas de coreto.
Parágrafo único. O programa será coordenado pelo órgão de teste.
Art. 2º São objetivos do programa:
I - ampliar o acesso à música nas praças;
II - formar novos instrumentistas; e
III - preservar os coretos históricos.
CAPÍTULO II
DA CAPTAÇÃO E DOS PRAZOS
Art. 3º O prazo de captação de recursos será de doze meses, contados da publicação da autorização.
§ 1º O prazo poderá ser prorrogado uma única vez, por até seis meses.
§ 2º O pedido de prorrogação será apresentado com antecedência mínima de trinta dias:
I - pelo proponente; ou
II - por seu representante, observado que:
a) haja procuração; e
b) o mandato esteja vigente.
Art. 4º A remuneração do captador ficará limitada a sete por cento do valor captado.
Art. 5º A prestação de contas será entregue em sessenta dias após o fim da execução.
Art. 6º Os ingressos serão gratuitos para estudantes da rede pública.
Art. 7º Esta norma entra em vigor na data de sua publicação.`;
export const buf = (s: string) => ({ corpo: Buffer.from(s), mime: "text/plain", nome: "teste.txt", origem: "teste" });
export const norma = (extra = {}) => ({ nome: "Lei Fictícia nº 9.999", tipo: "lei", numero: "9.999", mecanismo: "rouanet", link_oficial: "https://exemplo.gov.br/lei", vigencia: "nao_verificada", ...extra });
