import { NotFoundException } from "@nestjs/common";
import { databaseError, db } from "./database";

type Table = "clients" | "masters" | "services" | "appointments";

export abstract class PostgresService<T extends { id: number }> {
  constructor(private readonly table: Table, private readonly fields: readonly string[], private readonly projection = "*") {}

  async findAll(): Promise<T[]> {
    return (await db.query<T>(`SELECT ${this.projection} FROM ${this.table} ORDER BY id`)).rows;
  }

  async findOne(id: number): Promise<T> {
    const result = await db.query<T>(`SELECT ${this.projection} FROM ${this.table} WHERE id = $1`, [id]);
    return this.requireRow(result.rows[0]);
  }

  // Имена колонок берём из списка сервиса, значения передаём параметрами SQL.
  private entries(data: Partial<Omit<T, "id">>) {
    return Object.entries(data).filter(([key, value]) => this.fields.includes(key) && value !== undefined);
  }

  async create(data: Omit<T, "id">): Promise<T> {
    const entries = this.entries(data);
    const columns = entries.map(([key]) => `"${key}"`).join(", ");
    const params = entries.map((_, i) => `$${i + 1}`).join(", ");
    try {
      const result = await db.query<T>(`INSERT INTO ${this.table} (${columns}) VALUES (${params}) RETURNING ${this.projection}`, entries.map(([, value]) => value));
      return this.requireRow(result.rows[0]);
    } catch (error) { databaseError(error); }
  }

  async update(id: number, data: Partial<Omit<T, "id">>): Promise<T> {
    const entries = this.entries(data);
    if (!entries.length) return this.findOne(id);
    const changes = entries.map(([key], i) => `"${key}" = $${i + 2}`).join(", ");
    try {
      const result = await db.query<T>(`UPDATE ${this.table} SET ${changes} WHERE id = $1 RETURNING ${this.projection}`, [id, ...entries.map(([, value]) => value)]);
      return this.requireRow(result.rows[0]);
    } catch (error) { databaseError(error); }
  }

  async remove(id: number): Promise<void> {
    try {
      const result = await db.query(`DELETE FROM ${this.table} WHERE id = $1 RETURNING id`, [id]);
      this.requireRow(result.rows[0]);
    } catch (error) { databaseError(error); }
  }

  private requireRow<R>(row: R | undefined): R {
    if (!row) throw new NotFoundException("Запись не найдена.");
    return row;
  }
}
