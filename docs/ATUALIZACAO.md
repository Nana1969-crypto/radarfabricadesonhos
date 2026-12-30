# Atualização e cópias de segurança

## Atualizar o sistema

1. Faça uma cópia de segurança em **Monitoramento → Cópia de segurança → Executar agora**.
2. Baixe a versão nova:

   ```bash
   git pull
   ```

3. Recrie o contêiner:

   ```bash
   docker compose up -d --build
   ```

Sem Docker, rode `npm ci`, `npm run build` e reinicie o processo. A estrutura do banco é atualizada sozinha na inicialização.

Para incluir dados iniciais de uma versão nova sem tocar nos existentes, use `npm run semear` (no Docker, `docker compose exec radar node servidor/cli/semear.ts`). Registros iniciais que você excluiu voltam a ser criados.

## Cópias de segurança

A rotina diária guarda o banco e os documentos em `backups/`, dentro da pasta de dados, e mantém as 14 mais recentes (`BACKUPS_MANTIDOS`).

**Essas cópias ficam no mesmo disco do sistema.** Copie-as regularmente para outro lugar. Com Docker:

```bash
docker compose cp radar:/dados/backups ./copias-do-radar
```

As cópias contêm dados pessoais de contatos. Guarde-as em local com acesso restrito.

## Restaurar

1. Pare o sistema:

   ```bash
   docker compose stop radar
   ```

2. Na pasta de dados, substitua `radar.db` e `documentos/` pelos da cópia escolhida e apague `radar.db-wal` e `radar.db-shm`, se existirem.
3. Inicie de novo:

   ```bash
   docker compose start radar
   ```

## Trocar chaves

Altere a variável no `.env` e recrie o contêiner. Para bloquear o acesso de alguém, desative o usuário em **Administração**: as sessões dele terminam na hora.
