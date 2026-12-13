import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Module,
  Param,
  Post,
  Query,
  Res,
} from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import {
  ApiCreatedResponse,
  ApiOkResponse,
  ApiHeader,
  ApiOperation,
  ApiTags,
} from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Response } from "express";
import { CurrentActor, RequestId, type Actor } from "../../common/http.js";
import { AuditModule } from "../audit/audit.module.js";
import { Authenticated, AuthModule } from "../auth/auth.module.js";
import { CatalogModule } from "../catalog/catalog.module.js";
import {
  ConfirmDto,
  PurchaseQuery,
  PurchaseTokenDto,
  ResolveDto,
  TransitionDto,
} from "./purchase.dto.js";
import { purchaseModels } from "./purchase.models.js";
import {
  ReceiptDto,
  ReceiptPageDto,
  TokenResolvedDto,
} from "./purchase-response.dto.js";
import { PurchaseService } from "./purchase.service.js";

@ApiTags("Customer purchases")
@Authenticated("customer")
@Controller("customers/me")
class CustomerPurchasesController {
  constructor(private readonly purchases: PurchaseService) {}
  @Get("purchases")
  @ApiOkResponse({ type: ReceiptPageDto })
  list(@CurrentActor() actor: Actor, @Query() query: PurchaseQuery) {
    return this.purchases.list(actor, query);
  }

  @Get("purchases/:id")
  @ApiOkResponse({ type: ReceiptDto })
  detail(@CurrentActor() actor: Actor, @Param("id") id: string) {
    return this.purchases.detail(actor, id);
  }

  @Post("purchase-tokens")
  @Throttle({ default: { limit: 40, ttl: 60000 } })
  @ApiCreatedResponse({ type: PurchaseTokenDto })
  issue(
    @CurrentActor() actor: Actor,
    @Res({ passthrough: true }) response: Response,
  ) {
    response.setHeader("Cache-Control", "no-store");
    return this.purchases.issue(actor);
  }

  @Delete("purchase-tokens/:id")
  @HttpCode(204)
  revoke(@CurrentActor() actor: Actor, @Param("id") id: string) {
    return this.purchases.revoke(actor, id);
  }

  @Get("purchase-tokens/:id")
  tokenStatus(@CurrentActor() actor: Actor, @Param("id") id: string) {
    return this.purchases.tokenStatus(actor, id);
  }
}

@ApiTags("Staff purchases")
@Authenticated("staff")
@Controller("staff")
class StaffPurchasesController {
  constructor(private readonly purchases: PurchaseService) {}

  @Post("purchase-tokens/resolve")
  @ApiOkResponse({ type: TokenResolvedDto })
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  resolve(
    @CurrentActor() actor: Actor,
    @Body() body: ResolveDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    response.setHeader("Cache-Control", "no-store");
    return this.purchases.resolve(actor, body.branchId, body.code);
  }

  @Post("purchases")
  @ApiCreatedResponse({ type: ReceiptDto })
  @ApiOkResponse({ type: ReceiptDto, description: "Idempotent replay" })
  @ApiHeader({
    name: "Idempotency-Key",
    required: true,
    description:
      "16–100 URL-safe characters. Reuse for the same purchase request.",
  })
  @ApiOperation({
    summary: "Record a purchase and consume its verification token atomically",
  })
  async confirm(
    @CurrentActor() actor: Actor,
    @RequestId() id: string,
    @Body() body: ConfirmDto,
    @Headers("idempotency-key") key: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.purchases.confirm(actor, key, body, id);
    response.status(result.created ? 201 : 200);
    return result.receipt;
  }

  @Get("purchases")
  @ApiOkResponse({ type: ReceiptPageDto })
  list(@CurrentActor() actor: Actor, @Query() query: PurchaseQuery) {
    return this.purchases.list(actor, query);
  }
  @Get("purchases/:id")
  @ApiOkResponse({ type: ReceiptDto })
  detail(@CurrentActor() actor: Actor, @Param("id") id: string) {
    return this.purchases.detail(actor, id);
  }

  @Post("purchases/:id/cancel")
  @HttpCode(200)
  cancel(
    @CurrentActor() actor: Actor,
    @RequestId() requestId: string,
    @Param("id") id: string,
    @Body() body: TransitionDto,
  ) {
    return this.purchases.adjust(actor, id, "cancelled", body, requestId);
  }

  @Post("purchases/:id/refund")
  @HttpCode(200)
  refund(
    @CurrentActor() actor: Actor,
    @RequestId() requestId: string,
    @Param("id") id: string,
    @Body() body: TransitionDto,
  ) {
    return this.purchases.adjust(actor, id, "refunded", body, requestId);
  }
}

@ApiTags("Admin purchases")
@Authenticated("admin")
@Controller("admin/purchases")
class AdminPurchasesController {
  constructor(private readonly purchases: PurchaseService) {}
  @Get()
  @ApiOkResponse({ type: ReceiptPageDto })
  list(@CurrentActor() actor: Actor, @Query() query: PurchaseQuery) {
    return this.purchases.list(actor, query);
  }
  @Get(":id")
  @ApiOkResponse({ type: ReceiptDto })
  detail(@CurrentActor() actor: Actor, @Param("id") id: string) {
    return this.purchases.detail(actor, id);
  }
}

@Module({
  imports: [
    AuthModule,
    CatalogModule,
    AuditModule,
    MongooseModule.forFeature(purchaseModels),
  ],
  providers: [PurchaseService],
  controllers: [
    CustomerPurchasesController,
    StaffPurchasesController,
    AdminPurchasesController,
  ],
  exports: [MongooseModule],
})
export class PurchaseModule {}
