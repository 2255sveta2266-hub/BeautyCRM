import { NestFactory } from "@nestjs/core";
import { ValidationPipe } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { db } from "./common/database";
import { AppModule } from "./app.module";

async function bootstrap() {
  if (!process.env.DATABASE_URL) throw new Error("Укажи DATABASE_URL перед запуском NestJS.");
  await db.query("SELECT 1 FROM sessions LIMIT 1");
  await db.query('SELECT "priceAtBooking", "durationAtBooking" FROM appointments LIMIT 0');
  const app = await NestFactory.create(AppModule);

  // разрешаем запросы с адреса фронтенда (vite)
  app.enableCors({ origin: ["http://localhost:5173"] });

  // проверка dto: лишние поля отбрасываем с ошибкой, при неверных данных будет 400
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );

  // swagger открывается по адресу /api/docs
  const config = new DocumentBuilder()
    .setTitle("BeautyCRM API")
    .setDescription("серверная часть crm для салона красоты: клиенты, мастера, услуги и записи")
    .setVersion("1.0")
    .addBearerAuth()
    .build();
  SwaggerModule.setup("api/docs", app, SwaggerModule.createDocument(app, config));

  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
