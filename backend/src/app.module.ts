import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { EnvironmentModule } from "./config/environment.js";
import { DatabaseModule } from "./database/database.module.js";
import { AuthModule } from "./modules/auth/auth.module.js";
import { AuditModule } from "./modules/audit/audit.module.js";
import { CatalogModule } from "./modules/catalog/catalog.module.js";
import { PeopleModule } from "./modules/people/people.module.js";
import { PurchaseModule } from "./modules/purchases/purchase.module.js";
import { EngagementModule } from "./modules/engagement/engagement.module.js";
import { NotificationModule } from "./modules/notifications/notification.module.js";
import { AnalyticsModule } from "./modules/analytics/analytics.module.js";

@Module({
  imports: [
    EnvironmentModule,
    DatabaseModule,
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 180 }]),
    AuthModule,
    AuditModule,
    CatalogModule,
    PeopleModule,
    PurchaseModule,
    EngagementModule,
    NotificationModule,
    AnalyticsModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
