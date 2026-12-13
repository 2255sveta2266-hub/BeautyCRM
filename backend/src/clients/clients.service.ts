import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { PostgresService } from "../common/postgres.service";
import { CreateClientDto } from "./dto/create-client.dto";
import { db, inTransaction } from "../common/database";
import { Client } from "./entities/client.entity";

@Injectable()
export class ClientsService extends PostgresService<Client> {
  constructor() {
    super("clients", ["name", "phone", "email", "isVip"]);
  }


  create(dto: CreateClientDto) {
    return super.create({ ...dto, isVip: dto.isVip ?? false });
  }

  async mergeCandidates(id: number) {
    const result = await db.query<{ id: number }>(`
      SELECT duplicate.id
      FROM client_accounts account
      JOIN clients target ON target.id = account."clientId"
      JOIN clients duplicate ON lower(trim(duplicate.email)) = lower(account.email)
      LEFT JOIN client_accounts own ON own."clientId" = duplicate.id
      WHERE target.id = $1 AND lower(trim(target.email)) = lower(account.email)
        AND duplicate.id <> target.id AND own.id IS NULL
      ORDER BY duplicate.id
    `, [id]);
    return result.rows.map(row => row.id);
  }

  mergeProfile(id: number, duplicateId: number) {
    return inTransaction(async connection => {
      const profiles = await connection.query<Client>(
        "SELECT * FROM clients WHERE id = ANY($1::integer[]) ORDER BY id FOR UPDATE", [[id, duplicateId]],
      );
      const target = profiles.rows.find(row => row.id === id);
      const duplicate = profiles.rows.find(row => row.id === duplicateId);
      if (!target || !duplicate) throw new NotFoundException("Карточка клиента не найдена.");

      const accounts = await connection.query<{ clientId: number; email: string }>(
        'SELECT "clientId", email FROM client_accounts WHERE "clientId" = ANY($1::integer[]) FOR UPDATE',
        [[id, duplicateId]],
      );
      const account = accounts.rows[0];
      if (id === duplicateId || accounts.rows.length !== 1 || account?.clientId !== id ||
          !duplicate.email || duplicate.email.trim().toLowerCase() !== account.email.toLowerCase() ||
          target.email?.trim().toLowerCase() !== account.email.toLowerCase()) {
        throw new ConflictException("Можно объединить только карточку с аккаунтом и карточку без аккаунта с той же почтой.");
      }

      // Оставляем аккаунт и его ID. Старые визиты появятся в кабинете клиента.
      await connection.query('UPDATE appointments SET "clientId" = $1 WHERE "clientId" = $2', [id, duplicateId]);
      if (duplicate.isVip) await connection.query('UPDATE clients SET "isVip" = true WHERE id = $1', [id]);
      await connection.query("DELETE FROM clients WHERE id = $1", [duplicateId]);
    });
  }
}
