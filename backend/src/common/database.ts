import { BadRequestException, ConflictException } from "@nestjs/common";
import { Pool, type PoolClient } from "pg";

export const db = new Pool({ connectionString: process.env.DATABASE_URL });

export function databaseError(error: unknown): never {
  const code = (error as { code?: string })?.code;
  if (code === "P0002" && error instanceof Error) throw new ConflictException(error.message);
  if (code === "23505") throw new ConflictException("Такая запись уже существует или время мастера занято.");
  if (code === "23503") throw new ConflictException("Проверь связанные данные. Объект отсутствует или используется в записи.");
  if (["22007", "22008", "23502", "23514", "22003"].includes(code ?? "")) {
    throw new BadRequestException("Проверь поля формы, дату и время работы салона.");
  }
  throw error;
}

export async function inTransaction<T>(work: (connection: PoolClient) => Promise<T>): Promise<T> {
  const connection = await db.connect();
  try {
    await connection.query("BEGIN");
    const result = await work(connection);
    await connection.query("COMMIT");
    return result;
  } catch (error) {
    await connection.query("ROLLBACK");
    databaseError(error);
  } finally {
    connection.release();
  }
}
