import {
  applyDecorators,
  Body,
  Controller,
  Get,
  HttpCode,
  Injectable,
  Module,
  Post,
  Req,
  Res,
  SetMetadata,
  UseGuards,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { MongooseModule } from "@nestjs/mongoose";
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import {
  IsEmail,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from "class-validator";
import type { Response } from "express";
import {
  CurrentActor,
  fail,
  type Actor,
  type ApiRequest,
  type Role,
} from "../../common/http.js";
import { authModels } from "./auth.models.js";
import { AuthService } from "./auth.service.js";

const routeRoles = Symbol("roles");

@Injectable()
class AccountGuard implements CanActivate {
  constructor(
    private readonly auth: AuthService,
    private readonly reflector: Reflector,
  ) {}
  async canActivate(ctx: ExecutionContext) {
    const request = ctx.switchToHttp().getRequest<ApiRequest>();
    const header = request.headers.authorization;
    if (!header || !/^Bearer [A-Za-z0-9_.-]{20,1600}$/.test(header))
      return fail(401, "UNAUTHENTICATED", "Valid authentication is required");
    const actor = await this.auth.authenticate(header.slice(7));
    const allowed = this.reflector.getAllAndOverride<Role[]>(routeRoles, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (allowed?.length && !allowed.includes(actor.role))
      return fail(403, "ROLE_REQUIRED", "Access denied");
    request.actor = actor;
    return true;
  }
}

export const Authenticated = (...allowed: Role[]) =>
  applyDecorators(
    SetMetadata(routeRoles, allowed),
    UseGuards(AccountGuard),
    ApiBearerAuth(),
  );

class LoginDto {
  @ApiProperty({ example: "customer@example.test" })
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ format: "password", minLength: 12, maxLength: 128 })
  @IsString()
  @Length(12, 128)
  password!: string;
}

class RegisterDto extends LoginDto {
  @ApiPropertyOptional({ maxLength: 32 })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  @Matches(/^[^\p{Cc}\u202a-\u202e\u2066-\u2069]*$/u)
  nickname?: string;
}

class PublicUser {
  @ApiProperty() id!: string;
  @ApiProperty() email!: string;
  @ApiProperty({ enum: ["customer", "staff", "admin"] }) role!: Role;
  @ApiProperty() emailVerified!: boolean;
  @ApiProperty({ enum: ["active", "disabled"] }) status!: string;
}

class AuthResult {
  @ApiProperty() accessToken!: string;
  @ApiProperty({ example: "Bearer" }) tokenType!: string;
  @ApiProperty({ type: PublicUser }) user!: PublicUser;
}

@ApiTags("Authentication")
@Controller("auth")
class AuthController {
  constructor(private readonly auth: AuthService) {}

  private cookieName() {
    return this.auth.env.cookieSecure
      ? "__Secure-atareeq_refresh"
      : "atareeq_refresh";
  }

  private readCookie(request: ApiRequest) {
    const prefix = this.cookieName() + "=";
    const matches =
      request.headers.cookie
        ?.split(";")
        .map((part) => part.trim())
        .filter((part) => part.startsWith(prefix)) ?? [];
    return matches.length === 1 ? matches[0]?.slice(prefix.length) : undefined;
  }

  private trusted(request: ApiRequest, required: boolean) {
    const origin = request.get("origin");
    if (
      (required || origin) &&
      (!origin || !this.auth.env.origins.includes(origin))
    )
      return fail(403, "ORIGIN_REQUIRED", "Trusted Origin is required");
  }

  private options() {
    return {
      path: "/api/v1/auth",
      sameSite: "strict" as const,
      httpOnly: true,
      secure: this.auth.env.cookieSecure,
    };
  }

  private cookie(
    response: Response,
    result: Awaited<ReturnType<AuthService["login"]>>,
  ) {
    response.cookie(this.cookieName(), result.token, {
      ...this.options(),
      expires: result.expiresAt,
    });
    response.setHeader("Cache-Control", "no-store");
    return result.body;
  }

  @Post("register")
  @Throttle({ default: { limit: 8, ttl: 60000 } })
  @ApiOkResponse({ type: AuthResult })
  async register(
    @Body() body: RegisterDto,
    @Req() request: ApiRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.trusted(request, false);
    return this.cookie(
      res,
      await this.auth.register(body.email, body.password, body.nickname),
    );
  }

  @Post("login")
  @HttpCode(200)
  @Throttle({ default: { limit: 12, ttl: 60000 } })
  @ApiOkResponse({ type: AuthResult })
  async login(
    @Body() body: LoginDto,
    @Req() request: ApiRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.trusted(request, false);
    return this.cookie(res, await this.auth.login(body.email, body.password));
  }

  @Post("refresh")
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOkResponse({ type: AuthResult })
  async refresh(
    @Req() request: ApiRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.trusted(request, true);
    return this.cookie(res, await this.auth.refresh(this.readCookie(request)));
  }

  @Post("logout")
  @HttpCode(204)
  async logout(
    @Req() request: ApiRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.trusted(request, true);
    await this.auth.logout(this.readCookie(request));
    res.clearCookie(this.cookieName(), this.options());
  }

  @Post("logout-all")
  @HttpCode(204)
  @Authenticated()
  async logoutAll(
    @CurrentActor() actor: Actor,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.auth.logoutAll(actor);
    res.clearCookie(this.cookieName(), this.options());
  }

  @Get("me")
  @Authenticated()
  @ApiOkResponse({ type: PublicUser })
  me(@CurrentActor() actor: Actor) {
    return this.auth.me(actor);
  }
}

@Module({
  imports: [MongooseModule.forFeature(authModels)],
  controllers: [AuthController],
  providers: [AuthService, AccountGuard],
  exports: [AuthService, AccountGuard, MongooseModule],
})
export class AuthModule {}
