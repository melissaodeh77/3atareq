import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Injectable,
  Module,
  Param,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { InjectModel, MongooseModule } from "@nestjs/mongoose";
import { ApiProperty, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { IsIn, IsString, Matches } from "class-validator";
import type { ClientSession, Model } from "mongoose";
import {
  CurrentActor,
  RequestId,
  fail,
  objectId,
  PageQuery,
  pageResult,
  pagination,
  type Actor,
} from "../../common/http.js";
import { AuthModule, Authenticated } from "../auth/auth.module.js";
import { CatalogModule, CatalogService } from "../catalog/catalog.module.js";
import { slugPattern } from "../catalog/catalog.models.js";
import { EngagementModule } from "../engagement/engagement.module.js";
import { recommendationResponse } from "../engagement/engagement.service.js";
import { EngagementState } from "../engagement/engagement.state.js";
import {
  notificationModels,
  noticeResponse,
  type Delivery,
  type Notice,
  type NotificationEvent,
  type NotificationEventType,
} from "./notification.models.js";

const dayMs = 86_400_000;
export const reminderPolicy = {
  cooldownMs: dayMs,
  retentionMs: 30 * dayMs,
  quietFrom: 22,
  quietUntil: 8,
  maxHistory: 100,
  timezone: "Asia/Hebron",
};
const clock = new Intl.DateTimeFormat("en", {
  timeZone: reminderPolicy.timezone,
  hour: "numeric",
  hourCycle: "h23",
});

export function quietHours(at: Date) {
  const hour = Number(clock.format(at));
  return hour >= reminderPolicy.quietFrom || hour < reminderPolicy.quietUntil;
}

@Injectable()
export class ReminderClock {
  now() {
    return new Date();
  }
}

class NearbyDto {
  @ApiProperty()
  @IsString()
  @Matches(slugPattern)
  branchId!: string;
}
class InteractionDto {
  @ApiProperty({ enum: ["presented", "opened", "cta"] })
  @IsIn(["presented", "opened", "cta"])
  type!: Exclude<NotificationEventType, "generated">;
}

@Injectable()
class NotificationService {
  constructor(
    private readonly state: EngagementState,
    private readonly catalog: CatalogService,
    private readonly clock: ReminderClock,
    @InjectModel("Notification") private readonly notices: Model<Notice>,
    @InjectModel("ReminderDelivery") private readonly delivery: Model<Delivery>,
    @InjectModel("NotificationEvent")
    private readonly events: Model<NotificationEvent>,
  ) {}

  async nearby(actor: Actor, branchId: string, requestId: string) {
    return this.state.scoped(actor, true, async (profile, session) => {
      const now = this.clock.now();
      if (
        !profile.locationEnabled ||
        !profile.locationReminders ||
        !profile.completedAt
      )
        return { notification: null, reason: "CONSENT_REQUIRED" };
      if (quietHours(now)) return { notification: null, reason: "QUIET_HOURS" };
      const branch = await this.catalog.activeBranch(branchId, session);
      if (
        branch?.coordinateStatus !== "verified" ||
        !branch.coordinates ||
        !branch.coordinateSource
      )
        return { notification: null, reason: "BRANCH_UNAVAILABLE" };

      const owner = { customerId: profile._id };
      const last = await this.delivery.findOne(owner).session(session).lean();
      if (
        last &&
        now.getTime() - last.lastAt.getTime() < reminderPolicy.cooldownMs
      )
        return { notification: null, reason: "COOLDOWN" };

      const engagement =
        profile.promotions && profile.recommendations
          ? await this.state.reconcile(profile, session, requestId)
          : null;
      const active = engagement && recommendationResponse(engagement).active;
      const template =
        active && engagement
          ? engagement.behavior.cookiePurchaseCount > 0
            ? "nearby-repeat-cookie"
            : "nearby-first-cookie"
          : "nearby-branch";
      const [row] = await this.notices.create(
        [
          {
            ...owner,
            branchId,
            template,
            ...(active ? { recommendationId: active.id } : {}),
            channel: "in-app",
            createdAt: now,
            expiresAt: new Date(now.getTime() + reminderPolicy.retentionMs),
          },
        ],
        { session },
      );
      if (!row)
        throw new Error("Notification creation did not return a document");
      await this.delivery.updateOne(
        owner,
        { $set: { lastAt: now } },
        { session, upsert: true },
      );
      await this.record(row, "generated", now, session);
      const overflow = await this.notices
        .find(owner)
        .sort({ createdAt: -1, _id: -1 })
        .skip(reminderPolicy.maxHistory)
        .select("_id")
        .session(session)
        .lean();
      if (overflow.length)
        await this.remove(
          owner,
          overflow.map((notice) => notice._id),
          session,
        );
      return { notification: noticeResponse(row), reason: null };
    });
  }

  list(actor: Actor, query: PageQuery) {
    return this.state.scoped(actor, false, async (profile, session) => {
      const page = pagination(query);
      const rows = await this.notices
        .find({
          customerId: profile._id,
          expiresAt: { $gt: new Date() },
        })
        .sort({ createdAt: -1, _id: -1 })
        .skip(page.skip)
        .limit(page.limit + 1)
        .session(session)
        .lean();
      return pageResult(rows.map(noticeResponse), query);
    });
  }

  unread(actor: Actor) {
    return this.state.scoped(actor, false, async (profile, session) => ({
      count: await this.notices
        .countDocuments({
          customerId: profile._id,
          readAt: null,
          expiresAt: { $gt: new Date() },
        })
        .session(session),
    }));
  }

  read(actor: Actor, id?: string) {
    return this.state.scoped(actor, true, async (profile, session) => {
      const now = new Date();
      if (id) {
        const row = await this.owned(profile._id, id, now, session);
        if (!row.readAt)
          await this.notices.updateOne(
            { _id: row._id },
            { $set: { readAt: now } },
            { session },
          );
        await this.record(row, "opened", now, session);
      } else {
        await this.notices.updateMany(
          {
            customerId: profile._id,
            readAt: null,
            expiresAt: { $gt: now },
          },
          { $set: { readAt: now } },
          { session },
        );
      }
    });
  }

  async interact(actor: Actor, id: string, type: InteractionDto["type"]) {
    await this.state.scoped(actor, true, async (profile, session) => {
      const now = new Date();
      const row = await this.owned(profile._id, id, now, session);
      await this.record(row, type, now, session);
    });
  }

  delete(actor: Actor, id?: string) {
    return this.state.scoped(actor, true, async (profile, session) => {
      const owner = { customerId: profile._id };
      if (id) {
        const row = await this.owned(profile._id, id, new Date(), session);
        await this.remove(owner, [row._id], session);
      } else {
        await this.events.deleteMany(owner, { session });
        await this.notices.deleteMany(owner, { session });
      }
    });
  }

  private async owned(
    customerId: Notice["customerId"],
    id: string,
    now: Date,
    session: ClientSession,
  ) {
    const row = await this.notices
      .findOne({
        _id: objectId(id),
        customerId,
        expiresAt: { $gt: now },
      })
      .session(session)
      .lean();
    return row ?? fail(404, "NOTIFICATION_NOT_FOUND", "Notification not found");
  }

  private async record(
    row: Notice,
    type: NotificationEventType,
    createdAt: Date,
    session: ClientSession,
  ) {
    await this.events.updateOne(
      { notificationId: row._id, type },
      {
        $setOnInsert: {
          customerId: row.customerId,
          branchId: row.branchId,
          template: row.template,
          createdAt,
          expiresAt: row.expiresAt,
        },
      },
      { session, upsert: true },
    );
  }

  private async remove(
    owner: { customerId: Notice["customerId"] },
    ids: Notice["_id"][],
    session: ClientSession,
  ) {
    await this.events.deleteMany(
      { ...owner, notificationId: { $in: ids } },
      { session },
    );
    await this.notices.deleteMany({ ...owner, _id: { $in: ids } }, { session });
  }
}

@ApiTags("Notifications")
@Authenticated("customer")
@Controller("customers/me/notifications")
class NotificationController {
  constructor(private readonly service: NotificationService) {}
  @Get() list(@CurrentActor() actor: Actor, @Query() query: PageQuery) {
    return this.service.list(actor, query);
  }
  @Get("unread") unread(@CurrentActor() actor: Actor) {
    return this.service.unread(actor);
  }
  @Post("nearby")
  @HttpCode(200)
  @Throttle({ default: { limit: 18, ttl: 60_000 } })
  nearby(
    @CurrentActor() actor: Actor,
    @Body() body: NearbyDto,
    @RequestId() requestId: string,
  ) {
    return this.service.nearby(actor, body.branchId, requestId);
  }
  @Patch("read")
  @HttpCode(204)
  readAll(@CurrentActor() actor: Actor) {
    return this.service.read(actor);
  }
  @Patch(":id/read")
  @HttpCode(204)
  read(@CurrentActor() actor: Actor, @Param("id") id: string) {
    return this.service.read(actor, id);
  }
  @Post(":id/events")
  @HttpCode(204)
  interact(
    @CurrentActor() actor: Actor,
    @Param("id") id: string,
    @Body() body: InteractionDto,
  ) {
    return this.service.interact(actor, id, body.type);
  }
  @Delete()
  @HttpCode(204)
  clear(@CurrentActor() actor: Actor) {
    return this.service.delete(actor);
  }
  @Delete(":id")
  @HttpCode(204)
  delete(@CurrentActor() actor: Actor, @Param("id") id: string) {
    return this.service.delete(actor, id);
  }
}

@Module({
  imports: [
    AuthModule,
    CatalogModule,
    EngagementModule,
    MongooseModule.forFeature(notificationModels),
  ],
  providers: [NotificationService, ReminderClock],
  controllers: [NotificationController],
})
export class NotificationModule {}
