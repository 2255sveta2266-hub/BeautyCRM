import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { PostgresService } from "../common/postgres.service";
import { db, inTransaction } from "../common/database";
import { Master } from "./entities/master.entity";

type Hours = { opens?: string | null; closes?: string | null; breakStart?: string | null; breakEnd?: string | null };
const hoursFields = `weekday, left(opens::text, 5) AS opens, left(closes::text, 5) AS closes,
  left(break_start::text, 5) AS "breakStart", left(break_end::text, 5) AS "breakEnd"`;

@Injectable()
export class MastersService extends PostgresService<Master> {
  constructor() {
    super("masters", ["name", "specialization"]);
  }

  async getServiceIds(id: number) {
    await this.findOne(id);
    const result = await db.query<{ serviceId: number }>(
      'SELECT "serviceId" FROM master_services WHERE "masterId" = $1 ORDER BY "serviceId"', [id],
    );
    return result.rows.map(row => row.serviceId);
  }

  async getHours(id: number) {
    await this.findOne(id);
    return (await db.query<Hours & { weekday: number }>(
      `SELECT ${hoursFields} FROM master_working_hours WHERE "masterId" = $1 ORDER BY weekday`, [id],
    )).rows;
  }

  setHours(id: number, weekday: number, hours: Hours) {
    if (weekday < 1 || weekday > 7) throw new BadRequestException("Выбери день недели от 1 до 7.");
    return inTransaction(async connection => {
      const master = await connection.query("SELECT id FROM masters WHERE id = $1 FOR UPDATE", [id]);
      if (!master.rows.length) throw new NotFoundException("Мастер не найден.");
      const result = await connection.query<Hours & { weekday: number }>(
        `INSERT INTO master_working_hours ("masterId", weekday, opens, closes, break_start, break_end)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT ("masterId", weekday) DO UPDATE SET opens = EXCLUDED.opens, closes = EXCLUDED.closes,
           break_start = EXCLUDED.break_start, break_end = EXCLUDED.break_end
         RETURNING ${hoursFields}`,
        [id, weekday, hours.opens ?? null, hours.closes ?? null, hours.breakStart ?? null, hours.breakEnd ?? null],
      );
      return result.rows[0];
    });
  }

  setServiceIds(id: number, serviceIds: number[]) {
    return inTransaction(async connection => {
      const master = await connection.query("SELECT id FROM masters WHERE id = $1 FOR UPDATE", [id]);
      if (!master.rows.length) throw new NotFoundException("Мастер не найден.");
      // Весь список сохраняется сразу. Если ID услуги неверный, прежние связи останутся.
      await connection.query('DELETE FROM master_services WHERE "masterId" = $1', [id]);
      await connection.query(
        'INSERT INTO master_services ("masterId", "serviceId") SELECT $1, unnest($2::integer[])',
        [id, serviceIds],
      );
      return serviceIds;
    });
  }

}
