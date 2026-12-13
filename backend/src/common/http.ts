import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  createParamDecorator,
  type ExecutionContext,
} from "@nestjs/common";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsIn, IsInt, IsOptional, Max, Min } from "class-validator";
import { isValidObjectId, Types } from "mongoose";
import type { Request, Response } from "express";

export const roles = ["customer", "staff", "admin"] as const;
export type Role = (typeof roles)[number];
export type Actor = {
  id: Types.ObjectId;
  role: Role;
  family: string;
  branches: string[];
};
export type ApiRequest = Request & { requestId: string; actor?: Actor };
export const CurrentActor = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) =>
    ctx.switchToHttp().getRequest<ApiRequest>().actor,
);
export const RequestId = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) =>
    ctx.switchToHttp().getRequest<ApiRequest>().requestId,
);

export class ApiError extends HttpException {
  constructor(
    status: number,
    readonly code: string,
    message: string,
    readonly details?: string[],
  ) {
    super(message, status);
  }
}

export function fail(status: number, code: string, message: string): never {
  throw new ApiError(status, code, message);
}

export function objectId(value: string) {
  if (!/^[0-9a-f]{24}$/i.test(value) || !isValidObjectId(value))
    return fail(400, "INVALID_IDENTIFIER", "Invalid identifier");
  return new Types.ObjectId(value);
}

export function duplicate(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}

export class ApiErrorDto {
  @ApiProperty() statusCode!: number;
  @ApiProperty() code!: string;
  @ApiProperty() message!: string;
  @ApiProperty() requestId!: string;
  @ApiPropertyOptional({ type: [String] }) details?: string[];
}

const errors: Record<number, [string, string]> = {
  400: ["VALIDATION_ERROR", "The request contains invalid values"],
  401: ["UNAUTHENTICATED", "Valid authentication is required"],
  403: ["FORBIDDEN", "Access denied"],
  404: ["NOT_FOUND", "Resource not found"],
  409: ["CONFLICT", "The request conflicts with existing data"],
  413: ["PAYLOAD_TOO_LARGE", "Request body is too large"],
  415: ["UNSUPPORTED_MEDIA_TYPE", "Use a JSON request body"],
  429: ["RATE_LIMITED", "Too many requests"],
  503: ["UNAVAILABLE", "A required dependency is unavailable"],
};

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const { getRequest, getResponse } = host.switchToHttp();
    const response = getResponse<Response>();
    if (response.headersSent) return;
    const request = getRequest<ApiRequest>();
    const status =
      error instanceof HttpException
        ? error.getStatus()
        : duplicate(error)
          ? 409
          : error instanceof Error &&
              ["ValidationError", "CastError"].includes(error.name)
            ? 400
            : HttpStatus.INTERNAL_SERVER_ERROR;
    const [code, message] = errors[status] ?? [
      "INTERNAL_ERROR",
      "The request could not be completed",
    ];
    const expected = error instanceof ApiError;
    response.status(status).json({
      statusCode: status,
      code: expected ? error.code : code,
      message: expected ? error.message : message,
      requestId: request.requestId,
      ...(expected && error.details ? { details: error.details } : {}),
    });
  }
}

export class PageQuery {
  @ApiPropertyOptional({ minimum: 1, maximum: 200, default: 1 })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value,
  )
  @IsInt()
  @Min(1)
  @Max(200)
  page = 1;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 25 })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value,
  )
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 25;

  @ApiPropertyOptional({ enum: ["asc", "desc"], default: "desc" })
  @IsOptional()
  @IsIn(["asc", "desc"])
  order: "asc" | "desc" = "desc";
}

export function pagination(query: PageQuery) {
  return { skip: (query.page - 1) * query.limit, limit: query.limit };
}

export function pageResult<T>(rows: T[], query: PageQuery) {
  return {
    items: rows.slice(0, query.limit),
    page: query.page,
    limit: query.limit,
    hasMore: rows.length > query.limit,
  };
}
