import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { BookingController } from "./booking/booking.controller";
import { AdminGuard } from "./booking/admin.guard";
import { ClientsModule } from "./clients/clients.module";
import { MastersModule } from "./masters/masters.module";
import { ServicesModule } from "./services/services.module";
import { AppointmentsModule } from "./appointments/appointments.module";

// корневой модуль только подключает модули сущностей
@Module({
  controllers: [BookingController],
  providers: [{ provide: APP_GUARD, useClass: AdminGuard }],
  imports: [ClientsModule, MastersModule, ServicesModule, AppointmentsModule],
})
export class AppModule {}
