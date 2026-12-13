import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from "@nestjs/swagger";
import { ApiProperty } from "@nestjs/swagger";
import { ArrayMaxSize, ArrayUnique, IsArray, IsInt, IsOptional, IsPositive, Matches, Max } from "class-validator";
import { MastersService } from "./masters.service";
import { Master } from "./entities/master.entity";
import { CreateMasterDto } from "./dto/create-master.dto";
import { UpdateMasterDto } from "./dto/update-master.dto";

class MasterServicesDto {
  @ApiProperty({ type: [Number] })
  @IsArray()
  @ArrayMaxSize(500)
  @ArrayUnique()
  @IsInt({ each: true })
  @IsPositive({ each: true })
  @Max(2147483647, { each: true })
  serviceIds: number[];
}

const clock = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

class MasterHoursDto {
  @ApiProperty({ nullable: true })
  @IsOptional()
  @Matches(clock)
  opens?: string | null;

  @ApiProperty({ nullable: true })
  @IsOptional()
  @Matches(clock)
  closes?: string | null;

  @ApiProperty({ nullable: true })
  @IsOptional()
  @Matches(clock)
  breakStart?: string | null;

  @ApiProperty({ nullable: true })
  @IsOptional()
  @Matches(clock)
  breakEnd?: string | null;
}

// контроллер только принимает запрос и передаёт работу сервису
@ApiBearerAuth()
@ApiTags("masters")
@Controller("masters")
export class MastersController {
  constructor(private readonly mastersService: MastersService) {}

  @Get()
  @ApiOperation({ summary: "Получить список мастеров" })
  @ApiOkResponse({ type: [Master] })
  findAll() {
    return this.mastersService.findAll();
  }

  @Get(":id/services")
  services(@Param("id", ParseIntPipe) id: number) {
    return this.mastersService.getServiceIds(id);
  }

  @Patch(":id/services")
  updateServices(@Param("id", ParseIntPipe) id: number, @Body() dto: MasterServicesDto) {
    return this.mastersService.setServiceIds(id, dto.serviceIds);
  }

  @Get(":id/hours")
  hours(@Param("id", ParseIntPipe) id: number) {
    return this.mastersService.getHours(id);
  }

  @Patch(":id/hours/:weekday")
  updateHours(@Param("id", ParseIntPipe) id: number, @Param("weekday", ParseIntPipe) weekday: number,
              @Body() dto: MasterHoursDto) {
    return this.mastersService.setHours(id, weekday, dto);
  }

  @Get(":id")
  @ApiOperation({ summary: "Получить мастера по id" })
  @ApiOkResponse({ type: Master })
  @ApiNotFoundResponse({ description: "Мастер не найден" })
  findOne(@Param("id", ParseIntPipe) id: number) {
    return this.mastersService.findOne(id);
  }

  @Post()
  @ApiOperation({ summary: "Создать мастера" })
  @ApiCreatedResponse({ type: Master })
  @ApiBadRequestResponse({ description: "Некорректные данные" })
  create(@Body() dto: CreateMasterDto) {
    return this.mastersService.create(dto);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Изменить мастера" })
  @ApiOkResponse({ type: Master })
  @ApiBadRequestResponse({ description: "Некорректные данные" })
  @ApiNotFoundResponse({ description: "Мастер не найден" })
  update(@Param("id", ParseIntPipe) id: number, @Body() dto: UpdateMasterDto) {
    return this.mastersService.update(id, dto);
  }

  @Delete(":id")
  @HttpCode(204)
  @ApiOperation({ summary: "Удалить мастера" })
  @ApiNoContentResponse({ description: "Удалено" })
  @ApiNotFoundResponse({ description: "Мастер не найден" })
  remove(@Param("id", ParseIntPipe) id: number) {
    return this.mastersService.remove(id);
  }
}
