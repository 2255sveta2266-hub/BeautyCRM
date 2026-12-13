import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import { BookingController, session } from "./booking.controller";

@Injectable()
export class AdminGuard implements CanActivate {
  async canActivate(context: ExecutionContext) {
    if (context.getClass() === BookingController) return true;
    const request = context.switchToHttp().getRequest<{headers: {authorization?: string}}>();
    const { clientId } = await session(request.headers.authorization);
    if (clientId !== null) throw new ForbiddenException("Доступ только для администратора.");
    return true;
  }
}
