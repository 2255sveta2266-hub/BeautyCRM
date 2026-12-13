import { Injectable } from "@nestjs/common";
import { PostgresService } from "../common/postgres.service";
import { Service } from "./entities/service.entity";

@Injectable()
export class ServicesService extends PostgresService<Service> {
  constructor() {
    super("services", ["name", "price", "duration"], "id, name, price::float8 AS price, duration");
  }

}
