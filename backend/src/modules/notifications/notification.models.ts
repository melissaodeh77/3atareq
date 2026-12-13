import { Schema, type Types } from "mongoose";

export type NotificationEventType =
  "generated" | "presented" | "opened" | "cta";

export type Notice = {
  _id: Types.ObjectId;
  customerId: Types.ObjectId;
  branchId: string;
  recommendationId?: string;
  template: "nearby-branch" | "nearby-first-cookie" | "nearby-repeat-cookie";
  channel: "in-app";
  createdAt: Date;
  expiresAt: Date;
  readAt?: Date;
};

export type Delivery = {
  customerId: Types.ObjectId;
  lastAt: Date;
};

export type NotificationEvent = {
  customerId: Types.ObjectId;
  notificationId: Types.ObjectId;
  branchId: string;
  template: Notice["template"];
  type: NotificationEventType;
  createdAt: Date;
  expiresAt: Date;
};

const notice = new Schema<Notice>(
  {
    customerId: { type: Schema.Types.ObjectId, required: true },
    branchId: { type: String, required: true },
    recommendationId: String,
    template: { type: String, required: true },
    channel: { type: String, required: true },
    createdAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
    readAt: Date,
  },
  { collection: "notifications" },
);
notice.index({ customerId: 1, createdAt: -1, _id: -1 });
notice.index({ customerId: 1, readAt: 1, expiresAt: 1 });
notice.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const delivery = new Schema<Delivery>(
  {
    customerId: { type: Schema.Types.ObjectId, required: true, unique: true },
    lastAt: { type: Date, required: true },
  },
  { collection: "reminder_delivery_state" },
);
delivery.index({ lastAt: 1 }, { expireAfterSeconds: 30 * 86400 });

const event = new Schema<NotificationEvent>(
  {
    customerId: { type: Schema.Types.ObjectId, required: true },
    notificationId: { type: Schema.Types.ObjectId, required: true },
    branchId: { type: String, required: true },
    template: { type: String, required: true },
    type: { type: String, required: true },
    createdAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
  },
  { collection: "notification_events" },
);
event.index({ notificationId: 1, type: 1 }, { unique: true });
event.index({ createdAt: 1, branchId: 1, type: 1 });
event.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const notificationModels = [
  { name: "Notification", schema: notice },
  { name: "ReminderDelivery", schema: delivery },
  { name: "NotificationEvent", schema: event },
];

export function noticeResponse(row: Notice) {
  return {
    id: String(row._id),
    branchId: row.branchId,
    recommendationId: row.recommendationId ?? null,
    template: row.template,
    channel: row.channel,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    readAt: row.readAt?.toISOString() ?? null,
  };
}
