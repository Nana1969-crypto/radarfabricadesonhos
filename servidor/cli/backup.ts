import { abrirBanco } from "../banco.ts";
import { fazerBackup } from "../monitoramento.ts";
console.log(await fazerBackup(abrirBanco()));
