import { abrirBanco, type Linha } from "../banco.ts";
import { verificarNorma } from "../norma/biblioteca.ts";

const db = abrirBanco();
let falhas = 0;
for (const n of db.prepare("SELECT id, nome, link_oficial FROM normas ORDER BY id").all() as Linha[]) {
  try { const r = await verificarNorma(db, n.id); console.log(`ok     ${n.nome}: ${r.situacao}`); }
  catch (e: any) { falhas++; console.log(`FALHA  ${n.nome}: ${e.message}\n       ${n.link_oficial}`); }
}
console.log(falhas ? `${falhas} norma(s) não coletadas. Envie o arquivo pela tela da norma na Biblioteca Jurídica.` : "Todas as normas foram coletadas.");
