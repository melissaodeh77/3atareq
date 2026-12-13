import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Module,
  Param,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import {
  CurrentActor,
  PageQuery,
  RequestId,
  type Actor,
} from "../../common/http.js";
import { AuditModule } from "../audit/audit.module.js";
import { Authenticated, AuthModule } from "../auth/auth.module.js";
import { CatalogModule } from "../catalog/catalog.module.js";
import { PurchaseModule } from "../purchases/purchase.module.js";
import { ConfigurationModule } from "./configuration.module.js";
import {
  EventDto,
  FeedbackDto,
  FeedbackPatch,
  PromptDto,
} from "./engagement.dto.js";
import { engagementModels } from "./engagement.models.js";
import {
  CertificateDto,
  CertificateProgressDto,
  EventResultDto,
  RecommendationDto,
  RecommendationsDto,
} from "./engagement-response.dto.js";
import { EngagementService } from "./engagement.service.js";
import { EngagementState } from "./engagement.state.js";

@ApiTags("Customer engagement")
@Authenticated("customer")
@Controller("customers/me")
class EngagementController {
  constructor(private readonly engagement: EngagementService) {}
  @Get("behavior") behavior(@CurrentActor() actor: Actor) {
    return this.engagement.readBehavior(actor);
  }
  @Get("journey") journey(
    @CurrentActor() actor: Actor,
    @RequestId() id: string,
  ) {
    return this.engagement.journey(actor, id);
  }

  @Get("recommendations")
  @ApiOkResponse({ type: RecommendationsDto })
  @ApiOperation({
    summary:
      "Read and idempotently reconcile the current server-authoritative suggestion",
  })
  recommendations(@CurrentActor() actor: Actor, @RequestId() id: string) {
    return this.engagement.recommendations(actor, id);
  }

  @Get("recommendations/:id")
  @ApiOkResponse({ type: RecommendationDto })
  recommendation(
    @CurrentActor() actor: Actor,
    @Param("id") id: string,
    @RequestId() requestId: string,
  ) {
    return this.engagement.recommendation(actor, id, requestId);
  }

  @Post("recommendations/:id/events")
  @ApiOkResponse({ type: EventResultDto })
  @HttpCode(200)
  @Throttle({ default: { limit: 55, ttl: 60000 } })
  event(
    @CurrentActor() actor: Actor,
    @Param("id") id: string,
    @RequestId() requestId: string,
    @Body() body: EventDto,
  ) {
    return this.engagement.recordedEvent(actor, id, body, requestId);
  }

  @Get("offers") offers(@CurrentActor() actor: Actor, @RequestId() id: string) {
    return this.engagement.offers(actor, id);
  }

  @Get("purchase-attributions") attributions(
    @CurrentActor() actor: Actor,
    @RequestId() id: string,
    @Query() query: PageQuery,
  ) {
    return this.engagement.purchaseAttributions(actor, id, query);
  }

  @Get("feedback") feedback(
    @CurrentActor() actor: Actor,
    @Query() query: PageQuery,
  ) {
    return this.engagement.listFeedback(actor, query);
  }

  @Get("feedback/opportunities") opportunities(
    @CurrentActor() actor: Actor,
    @Query() query: PageQuery,
  ) {
    return this.engagement
      .tasteData(actor, query)
      .then((result) => result.opportunities);
  }

  @Post("feedback/prompt")
  @HttpCode(204)
  prompt(@CurrentActor() actor: Actor, @Body() body: PromptDto) {
    return this.engagement.prompt(actor, body);
  }

  @Post("feedback") addFeedback(
    @CurrentActor() actor: Actor,
    @RequestId() id: string,
    @Body() body: FeedbackDto,
  ) {
    return this.engagement.createFeedback(actor, body, id);
  }

  @Patch("feedback/:id") editFeedback(
    @CurrentActor() actor: Actor,
    @Param("id") id: string,
    @RequestId() requestId: string,
    @Body() body: FeedbackPatch,
  ) {
    return this.engagement.editFeedback(actor, id, body, requestId);
  }

  @Delete("feedback/:id")
  @HttpCode(204)
  deleteFeedback(
    @CurrentActor() actor: Actor,
    @Param("id") id: string,
    @RequestId() requestId: string,
  ) {
    return this.engagement.deleteFeedback(actor, id, requestId);
  }

  @Get("cookie-experience") async cookieExperience(
    @CurrentActor() actor: Actor,
    @Query() query: PageQuery,
  ) {
    return this.engagement.tasteData(actor, query);
  }

  @Get("taste-profile") taste(
    @CurrentActor() actor: Actor,
    @Query() query: PageQuery,
  ) {
    return this.engagement
      .tasteData(actor, query)
      .then((result) => result.taste);
  }

  @Get("certificate-progress")
  @ApiOkResponse({ type: CertificateProgressDto })
  async progress(@CurrentActor() actor: Actor, @RequestId() id: string) {
    return this.engagement
      .certificates(actor, id)
      .then((result) => result.progress);
  }

  @Get("certificates")
  @ApiOkResponse({ type: [CertificateDto] })
  async certificates(@CurrentActor() actor: Actor, @RequestId() id: string) {
    return this.engagement
      .certificates(actor, id)
      .then((result) => result.certificates);
  }

  @Get("certificates/:id")
  @ApiOkResponse({ type: CertificateDto })
  certificate(
    @CurrentActor() actor: Actor,
    @RequestId() id: string,
    @Param("id") certificateId: string,
  ) {
    return this.engagement.certificate(actor, id, certificateId);
  }
}

@Module({
  imports: [
    AuthModule,
    AuditModule,
    CatalogModule,
    ConfigurationModule,
    PurchaseModule,
    MongooseModule.forFeature(engagementModels),
  ],
  providers: [EngagementState, EngagementService],
  exports: [EngagementState],
  controllers: [EngagementController],
})
export class EngagementModule {}
