import { Injectable, Module } from "@nestjs/common";
import { InjectModel, MongooseModule } from "@nestjs/mongoose";
import { Schema, type Model, type Types, type ClientSession } from "mongoose";
import type { Actor, Role } from "../../common/http.js";

export type Operation =
  | "staff.created"
  | "staff.updated"
  | "customer.disabled"
  | "product.created"
  | "product.updated"
  | "branch.created"
  | "branch.updated"
  | "purchase.recorded"
  | "purchase.refunded"
  | "purchase.cancelled"
  | "configuration.updated"
  | "certificate.issued"
  | "certificate.revoked"
  | "certificate.restored";

export type Audit = {
  actorId: Types.ObjectId;
  actorRole: Role | "system";
  operation: Operation;
  entityType: string;
  entityId: string;
  requestId: string;
  summary?: string;
  occurredAt: Date;
};

const auditSchema = new Schema<Audit>(
  {
    actorId: { type: Schema.Types.ObjectId, required: true, immutable: true },
    actorRole: {
      type: String,
      enum: ["customer", "staff", "admin", "system"],
      required: true,
      immutable: true,
    },
    operation: { type: String, required: true, maxlength: 40, immutable: true },
    entityType: {
      type: String,
      required: true,
      maxlength: 32,
      immutable: true,
    },
    entityId: { type: String, required: true, maxlength: 100, immutable: true },
    requestId: { type: String, required: true, maxlength: 80, immutable: true },
    summary: { type: String, maxlength: 180, immutable: true },
    occurredAt: {
      type: Date,
      required: true,
      default: Date.now,
      immutable: true,
    },
  },
  { collection: "audit_logs", strict: "throw" },
);
auditSchema.index({ actorId: 1, occurredAt: -1 }, { name: "audit_actor_time" });
auditSchema.index(
  { entityType: 1, entityId: 1, occurredAt: -1 },
  { name: "audit_entity_time" },
);
auditSchema.index(
  { operation: 1, occurredAt: -1 },
  { name: "audit_operation_time" },
);
export const auditModels = [{ name: "Audit", schema: auditSchema }];

@Injectable()
export class AuditService {
  constructor(@InjectModel("Audit") private readonly audits: Model<Audit>) {}
  async record(
    actor: Pick<Actor, "id"> & { role: Role | "system" },
    requestId: string,
    operation: Operation,
    entityType: string,
    entityId: string,
    session: ClientSession,
    summary?: string,
  ) {
    await this.audits.create(
      [
        {
          actorId: actor.id,
          actorRole: actor.role,
          operation,
          entityType,
          entityId,
          requestId,
          summary,
        },
      ],
      { session },
    );
  }
}

@Module({
  imports: [MongooseModule.forFeature(auditModels)],
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}
