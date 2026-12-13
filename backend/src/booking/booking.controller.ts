import { Body, ConflictException, Controller, Get, Headers, HttpCode, Post, Query, UnauthorizedException } from "@nestjs/common";
import { ApiBearerAuth, ApiProperty, ApiTags, PickType } from "@nestjs/swagger";
import { IsEmail, IsString, Matches, MaxLength, MinLength } from "class-validator";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { CreateAppointmentDto } from "../appointments/dto/create-appointment.dto";
import { AppointmentsService } from "../appointments/appointments.service";
import { db, databaseError } from "../common/database";

class LoginDto {
  @ApiProperty()
  @IsEmail()
  @MaxLength(254)
  email: string;

  @ApiProperty({ minLength: 8, writeOnly: true })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;
}

class RegisterDto extends LoginDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(50)
  @Matches(/^\S+$/, { message: "Введи имя отдельно." })
  firstName: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(49)
  @Matches(/^\S+$/, { message: "Введи фамилию отдельно." })
  lastName: string;

  @ApiProperty()
  @IsString()
  @MinLength(7)
  @MaxLength(20)
  phone: string;
}

class BookDto extends PickType(CreateAppointmentDto, ["masterId", "serviceId", "date", "time"] as const) {}

const derive = promisify(scrypt);
function hash(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export async function session(header: string | undefined) {
  const match = /^Bearer ([a-f0-9]{64})$/.exec(header ?? "");
  if (!match) throw new UnauthorizedException("Сначала войди в аккаунт.");
  const result = await db.query<{clientId: number | null}>(
    'SELECT "clientId" FROM sessions WHERE token_hash = $1 AND expires_at > now()', [hash(match[1])],
  );
  if (!result.rows[0]) throw new UnauthorizedException("Сессия истекла. Войди снова.");
  return result.rows[0];
}

async function startSession(clientId: number | null) {
  const token = randomBytes(32).toString("hex");
  await db.query("INSERT INTO sessions VALUES ($1, $2, now() + interval '8 hours')", [hash(token), clientId]);
  return { token, role: clientId === null ? "admin" : "client" };
}

@ApiTags("Запись клиента")
@Controller("booking")
export class BookingController {
  constructor(private readonly appointments: AppointmentsService) {}

  @Get("catalog")
  async catalog() {
    const [masters, services, assignments] = await Promise.all([
      db.query("SELECT id, name, specialization FROM masters ORDER BY name, id"),
      db.query("SELECT id, name, price::float8 AS price, duration FROM services ORDER BY name, id"),
      db.query('SELECT "masterId", "serviceId" FROM master_services'),
    ]);
    return { masters: masters.rows, services: services.rows, assignments: assignments.rows };
  }


  @ApiBearerAuth()
  @Get("slots")
  async slots(@Query("masterId") master: string, @Query("serviceId") service: string,
              @Query("date") date: string, @Headers("authorization") header?: string) {
    const { clientId } = await session(header);
    if (clientId === null) throw new UnauthorizedException("Войди как клиент.");
    return this.appointments.freeTimes(Number(master), Number(service), date, true);
  }

  @Post("register")
  async register(@Body() dto: RegisterDto) {
    const email = dto.email.toLowerCase();
    const salt = randomBytes(16).toString("hex");
    const result = await derive(dto.password, salt, 64) as Buffer;
    const connection = await db.connect();
    let clientId: number;
    try {
      // Профиль и аккаунт создаются вместе. При повторном email профиль не останется в базе.
      await connection.query("BEGIN");
      const profile = await connection.query<{id: number}>(
        "INSERT INTO clients (name, phone, email) VALUES ($1, $2, $3) RETURNING id",
        [dto.lastName + " " + dto.firstName, dto.phone.trim(), email],
      );
      clientId = profile.rows[0].id;
      await connection.query('INSERT INTO client_accounts ("clientId", email, password_hash) VALUES ($1,$2,$3)',
        [clientId, email, salt + ":" + result.toString("hex")]);
      await connection.query("COMMIT");
    } catch (error) {
      await connection.query("ROLLBACK");
      databaseError(error);
    } finally { connection.release(); }
    return startSession(clientId);
  }

  @Post("login")
  @HttpCode(200)
  async login(@Body() dto: LoginDto) {
    const email = dto.email.toLowerCase();
    const adminPassword = process.env.ADMIN_PASSWORD;
    if (adminPassword && email === process.env.ADMIN_EMAIL?.toLowerCase() &&
        timingSafeEqual(Buffer.from(hash(dto.password)), Buffer.from(hash(adminPassword)))) {
      return startSession(null);
    }
    const result = await db.query<{clientId: number; password_hash: string}>(
      'SELECT "clientId", password_hash FROM client_accounts WHERE email = $1', [email],
    );
    const account = result.rows[0];
    const [salt, stored] = account?.password_hash.split(":") ?? ["missing-account", "0".repeat(128)];
    const candidate = await derive(dto.password, salt, 64) as Buffer;
    if (!timingSafeEqual(candidate, Buffer.from(stored, "hex")) || !account) {
      throw new UnauthorizedException("Проверь почту и пароль.");
    }
    return startSession(account.clientId);
  }

  @ApiBearerAuth()
  @Post("logout")
  @HttpCode(204)
  async logout(@Headers("authorization") header?: string) {
    const token = /^Bearer ([a-f0-9]{64})$/.exec(header ?? "")?.[1];
    if (token) await db.query("DELETE FROM sessions WHERE token_hash = $1", [hash(token)]);
  }

  @ApiBearerAuth()
  @Get("appointments")
  async myAppointments(@Headers("authorization") header?: string) {
    const { clientId } = await session(header);
    if (clientId === null) throw new UnauthorizedException("Войди как клиент.");
    const result = await db.query(`
      SELECT a.id, to_char(a.date, 'YYYY-MM-DD') AS date, left(a.time::text, 5) AS time,
        a.status, s.name AS service, m.name AS master
      FROM appointments a
      JOIN services s ON s.id = a."serviceId"
      JOIN masters m ON m.id = a."masterId"
      WHERE a."clientId" = $1
      ORDER BY a.date DESC, a.time DESC, a.id DESC
    `, [clientId]);
    return result.rows;
  }

  @ApiBearerAuth()
  @Post("appointments")
  async book(@Body() dto: BookDto, @Headers("authorization") header?: string) {
    const { clientId } = await session(header);
    if (clientId === null) throw new UnauthorizedException("Войди как клиент.");
    // ID клиента берём из сессии, а не из полей формы.
    const times = await this.appointments.freeTimes(dto.masterId, dto.serviceId, dto.date, true);
    if (!times.includes(dto.time)) throw new ConflictException("Это время уже недоступно. Выбери другое.");
    return this.appointments.create({ ...dto, clientId });
  }
}
