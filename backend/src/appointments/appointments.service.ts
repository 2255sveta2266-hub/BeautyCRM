import { BadRequestException, Injectable } from "@nestjs/common";
import { db } from "../common/database";
import { PostgresService } from "../common/postgres.service";
import { Appointment } from "./entities/appointment.entity";
import { CreateAppointmentDto } from "./dto/create-appointment.dto";

@Injectable()
export class AppointmentsService extends PostgresService<Appointment> {
  constructor() {
    super("appointments", ["clientId", "masterId", "serviceId", "date", "time", "status", "comment"], "id, \"clientId\", \"masterId\", \"serviceId\", to_char(date, 'YYYY-MM-DD') AS date, left(time::text, 5) AS time, status, comment, \"priceAtBooking\"::float8 AS \"priceAtBooking\", \"durationAtBooking\"");
  }

  create(dto: CreateAppointmentDto) {
    return super.create({ ...dto, status: dto.status ?? "pending" });
  }

  async freeTimes(masterId: number, serviceId: number, date: string, futureOnly: boolean, excludeId?: number) {
    const day = new Date(date + "T00:00:00Z");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== date) {
      throw new BadRequestException("Выбери дату в календаре.");
    }
    const ids = excludeId === undefined ? [masterId, serviceId] : [masterId, serviceId, excludeId];
    if (!ids.every(id => Number.isInteger(id) && id > 0 && id <= 2147483647)) {
      throw new BadRequestException("Проверь выбранного мастера, услугу и запись.");
    }

    const result = await db.query<{ time: string }>(`
      SELECT to_char(slot, 'HH24:MI') AS time
      FROM services chosen
      LEFT JOIN appointments old ON old.id = $5::integer AND old."serviceId" = chosen.id
      CROSS JOIN LATERAL generate_series(
        $3::date + TIME '09:00', $3::date + TIME '20:45', INTERVAL '15 minutes'
      ) slot
      WHERE chosen.id = $2
        AND EXISTS (SELECT 1 FROM master_services WHERE "masterId" = $1 AND "serviceId" = $2)
        AND (NOT $4::boolean OR slot > (now() AT TIME ZONE 'Asia/Irkutsk'))
        AND fits_master_hours($1, $3::date, slot::time, COALESCE(old."durationAtBooking", chosen.duration))
        AND appointment_interval_free($1, $3::date, slot::time, COALESCE(old."durationAtBooking", chosen.duration), $5)
      ORDER BY slot
    `, [masterId, serviceId, date, futureOnly, excludeId ?? null]);
    return result.rows.map(row => row.time);
  }

}
