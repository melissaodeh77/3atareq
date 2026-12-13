import { Inject, Injectable } from "@nestjs/common";
import { InjectConnection, InjectModel } from "@nestjs/mongoose";
import { createHash, createHmac, randomBytes } from "node:crypto";
import {
  Types,
  type ClientSession,
  type Connection,
  type Model,
  type QueryFilter,
} from "mongoose";
import {
  fail,
  duplicate,
  objectId,
  pagination,
  pageResult,
  type Actor,
} from "../../common/http.js";
import { ENVIRONMENT, type Environment } from "../../config/environment.js";
import { transaction } from "../../database/transaction.js";
import { AuditService } from "../audit/audit.module.js";
import type { Profile, User } from "../auth/auth.models.js";
import { CatalogService } from "../catalog/catalog.module.js";
import {
  eligibleFilter,
  maxMoney,
  receiptResponse,
  type PurchaseToken,
  type Receipt,
  type ReceiptItem,
} from "./purchase.models.js";
import type {
  ConfirmDto,
  PurchaseQuery,
  TransitionDto,
} from "./purchase.dto.js";

const codePattern = /^(?:atq-purchase:v1:[A-Za-z0-9_-]{32}|[0-9a-fA-F]{10})$/;
const fiveMinutes = 300000;
const tokenRetention = 30 * 86400000;

@Injectable()
export class PurchaseService {
  constructor(
    @Inject(ENVIRONMENT) private readonly env: Environment,
    @InjectConnection() private readonly connection: Connection,
    @InjectModel("Purchase") private readonly purchases: Model<Receipt>,
    @InjectModel("PurchaseToken") private readonly tokens: Model<PurchaseToken>,
    @InjectModel("Profile") private readonly profiles: Model<Profile>,
    @InjectModel("User") private readonly users: Model<User>,
    private readonly catalog: CatalogService,
    private readonly audit: AuditService,
  ) {}

  private digest(code: string, fallback: boolean) {
    return createHmac("sha256", this.env.qrPepper)
      .update(fallback ? "fallback:" : "token:")
      .update(code)
      .digest("hex");
  }

  private codeFilter(code: string) {
    if (!codePattern.test(code))
      return fail(400, "TOKEN_FORMAT_INVALID", "Invalid purchase code format");
    const fallback = code.length === 10;
    return fallback
      ? { fallbackDigest: this.digest(code.toUpperCase(), true) }
      : { digest: this.digest(code, false) };
  }

  private requireToken(token: PurchaseToken | null, now: Date) {
    if (!token) return fail(404, "TOKEN_NOT_FOUND", "Purchase token not found");
    if (token.status === "consumed")
      return fail(
        409,
        "TOKEN_CONSUMED",
        "Purchase token has already been used",
      );
    if (token.status === "revoked")
      return fail(409, "TOKEN_REVOKED", "Purchase token was revoked");
    if (token.expiresAt <= now)
      return fail(410, "TOKEN_EXPIRED", "Purchase token expired");
    return token;
  }

  private async activeCustomer(id: Types.ObjectId, session?: ClientSession) {
    const profile = await this.profiles
      .findById(id)
      .session(session ?? null)
      .lean();
    if (
      !profile ||
      !(await this.users
        .exists({ _id: profile.userId, role: "customer", status: "active" })
        .session(session ?? null))
    )
      return fail(
        409,
        "CUSTOMER_UNAVAILABLE",
        "Customer profile is unavailable",
      );
    return profile;
  }

  private async staff(
    actor: Actor,
    branch: string,
    session?: ClientSession,
    adjust = false,
  ) {
    const operator = await this.users
      .findOne({
        _id: actor.id,
        role: "staff",
        status: "active",
        "staff.branches": branch,
      })
      .session(session ?? null)
      .lean();
    if (!operator || (adjust && !operator.staff?.canAdjust))
      return fail(
        403,
        "BRANCH_SCOPE",
        "The staff session is not authorized for this operation",
      );
    return operator;
  }

  async issue(actor: Actor) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const qrPayload =
        "atq-purchase:v1:" + randomBytes(24).toString("base64url");
      const fallbackCode = randomBytes(5).toString("hex").toUpperCase();
      try {
        return await transaction(this.connection, async (session) => {
          const profile = await this.profiles
            .findOneAndUpdate(
              { userId: actor.id },
              { $inc: { revision: 1 } },
              { session, returnDocument: "after" },
            )
            .lean();
          if (
            !profile ||
            !(await this.users
              .exists({ _id: actor.id, status: "active", role: "customer" })
              .session(session))
          )
            return fail(404, "PROFILE_NOT_FOUND", "Profile not found");
          const issuedAt = new Date();
          const expiresAt = new Date(issuedAt.getTime() + fiveMinutes);
          await this.tokens.updateMany(
            { customerId: profile._id, status: "issued" },
            { $set: { status: "revoked" } },
            { session },
          );
          const token = new this.tokens({
            customerId: profile._id,
            digest: this.digest(qrPayload, false),
            fallbackDigest: this.digest(fallbackCode, true),
            status: "issued",
            issuedAt,
            expiresAt,
            purgeAt: new Date(expiresAt.getTime() + tokenRetention),
          });
          await token.save({ session });
          return {
            tokenId: String(token._id),
            qrPayload,
            fallbackCode,
            expiresAt: expiresAt.toISOString(),
          };
        });
      } catch (error) {
        if (!duplicate(error)) throw error;
      }
    }
    return fail(503, "TOKEN_ISSUE_RETRY", "Please retry token issuance");
  }

  async revoke(actor: Actor, id: string) {
    const profile = await this.profiles
      .findOne({ userId: actor.id })
      .select("_id")
      .lean();
    if (!profile) return fail(404, "PROFILE_NOT_FOUND", "Profile not found");
    const token = await this.tokens.findOneAndUpdate(
      { _id: objectId(id), customerId: profile._id, status: "issued" },
      { $set: { status: "revoked" } },
    );
    if (!token)
      return fail(404, "TOKEN_NOT_FOUND", "No revocable token was found");
  }

  async tokenStatus(actor: Actor, id: string) {
    const profile = await this.profiles
      .findOne({ userId: actor.id })
      .select("_id")
      .lean();
    if (!profile) return fail(404, "PROFILE_NOT_FOUND", "Profile not found");
    const token = await this.tokens
      .findOne({
        _id: objectId(id),
        customerId: profile._id,
      })
      .select("status expiresAt purchaseId")
      .lean();
    if (!token) return fail(404, "TOKEN_NOT_FOUND", "Purchase code not found");
    return {
      status:
        token.status === "issued" && +token.expiresAt <= Date.now()
          ? "expired"
          : token.status,
      expiresAt: token.expiresAt.toISOString(),
      purchaseId: token.purchaseId ? String(token.purchaseId) : null,
    };
  }

  async resolve(actor: Actor, branchId: string, code: string) {
    await this.staff(actor, branchId);
    if (!(await this.catalog.activeBranch(branchId)))
      return fail(409, "BRANCH_INACTIVE", "Branch is not accepting purchases");
    const token = this.requireToken(
      await this.tokens.findOne(this.codeFilter(code)).lean(),
      new Date(),
    );
    const profile = await this.activeCustomer(token.customerId);
    return {
      nickname: profile.nickname,
      expiresAt: token.expiresAt.toISOString(),
    };
  }

  async confirm(
    actor: Actor,
    key: string | undefined,
    body: ConfirmDto,
    requestId: string,
  ) {
    if (!key || !/^[a-zA-Z0-9_-]{16,100}$/.test(key))
      return fail(
        400,
        "INVALID_IDEMPOTENCY_KEY",
        "Supply a valid Idempotency-Key header",
      );
    const filter = this.codeFilter(body.code);
    const ordered = [...body.items].sort((a, b) =>
      a.productId.localeCompare(b.productId, "en"),
    );
    const scope = { staffId: actor.id, idempotencyKey: key };
    const verifyRetry = (previous: Receipt, token: PurchaseToken | null) => {
      if (!token || previous.fingerprint !== fingerprint(token._id))
        return fail(
          409,
          "IDEMPOTENCY_CONFLICT",
          "The key belongs to a different purchase request",
        );
      return { created: false, receipt: receiptResponse(previous, true) };
    };
    const fingerprint = (tokenId: Types.ObjectId) =>
      createHash("sha256")
        .update(
          JSON.stringify([
            body.branchId,
            String(tokenId),
            ordered.map(
              ({ productId, quantity, expectedUnitPriceMinorUnits }) =>
                expectedUnitPriceMinorUnits === undefined
                  ? [productId, quantity]
                  : [productId, quantity, expectedUnitPriceMinorUnits],
            ),
          ]),
        )
        .digest("hex");

    try {
      return await transaction(this.connection, async (session) => {
        await this.staff(actor, body.branchId, session);
        const candidate = await this.tokens
          .findOne(filter)
          .session(session)
          .lean();
        const previous = await this.purchases
          .findOne(scope)
          .select("+fingerprint")
          .session(session)
          .lean();
        if (previous) return verifyRetry(previous, candidate);
        const branch = await this.catalog.activeBranch(body.branchId, session);
        if (!branch)
          return fail(
            409,
            "BRANCH_INACTIVE",
            "Branch is not accepting purchases",
          );
        const now = new Date();
        const token = this.requireToken(candidate, now);
        const profile = await this.activeCustomer(token.customerId, session);
        const products = new Map(
          (
            await this.catalog.purchaseProducts(
              ordered.map((row) => row.productId),
              session,
            )
          ).map((row) => [row.slug, row]),
        );
        const items: ReceiptItem[] = ordered.map(
          ({ productId, quantity, expectedUnitPriceMinorUnits }) => {
            const found = products.get(productId);
            if (!found)
              return fail(409, "PRODUCT_INACTIVE", "Product is unavailable");
            if (
              expectedUnitPriceMinorUnits !== undefined &&
              expectedUnitPriceMinorUnits !== found.priceMinorUnits
            )
              return fail(
                409,
                "PRICE_CHANGED",
                "Review the current product price before confirming",
              );
            return {
              productId,
              nameAr: found.nameAr,
              nameEn: found.nameEn,
              category: found.category,
              quantity,
              unitPriceMinorUnits: found.priceMinorUnits,
              lineTotalMinorUnits: quantity * found.priceMinorUnits,
            };
          },
        );
        const subtotal = items.reduce(
          (sum, row) => sum + row.lineTotalMinorUnits,
          0,
        );
        if (
          !Number.isSafeInteger(subtotal) ||
          subtotal < 1 ||
          subtotal > maxMoney
        )
          return fail(
            400,
            "INVALID_TOTAL",
            "Purchase total is outside the allowed range",
          );
        const id = new Types.ObjectId();
        const used = await this.tokens.updateOne(
          { _id: token._id, status: "issued", expiresAt: { $gt: new Date() } },
          { $set: { status: "consumed", purchaseId: id, consumedAt: now } },
          { session },
        );
        if (used.modifiedCount !== 1)
          return fail(
            409,
            "TOKEN_UNAVAILABLE",
            "Purchase token is no longer usable",
          );
        const row = new this.purchases({
          _id: id,
          reference: "AT-" + id.toHexString().toUpperCase(),
          customerId: profile._id,
          branchId: branch.slug,
          branchNameAr: branch.nameAr,
          branchNameEn: branch.nameEn,
          ...scope,
          tokenId: token._id,
          fingerprint: fingerprint(token._id),
          items,
          subtotalMinorUnits: subtotal,
          discountMinorUnits: 0,
          totalMinorUnits: subtotal,
          status: "completed",
          verificationStatus: "verified",
          source: "staff-recorded",
          purchasedAt: now,
        });
        await row.save({ session });
        await this.profiles.updateOne(
          { _id: profile._id },
          { $inc: { revision: 1 } },
          { session },
        );
        await this.audit.record(
          actor,
          requestId,
          "purchase.recorded",
          "purchase",
          String(id),
          session,
        );
        return { created: true, receipt: receiptResponse(row, true) };
      });
    } catch (error) {
      if (duplicate(error)) {
        await this.staff(actor, body.branchId);
        const previous = await this.purchases
          .findOne(scope)
          .select("+fingerprint")
          .lean();
        if (previous)
          return verifyRetry(
            previous,
            await this.tokens.findOne(filter).lean(),
          );
        return fail(
          409,
          "TOKEN_CONSUMED",
          "Purchase token has already been used",
        );
      }
      throw error;
    }
  }

  private async scope(
    actor: Actor,
    branchId?: string,
  ): Promise<QueryFilter<Receipt>> {
    if (actor.role === "customer") {
      const row = await this.profiles
        .findOne({ userId: actor.id })
        .select("_id")
        .lean();
      if (!row) return fail(404, "PROFILE_NOT_FOUND", "Profile not found");
      return { customerId: row._id, ...(branchId ? { branchId } : {}) };
    }
    if (actor.role === "admin") return branchId ? { branchId } : {};
    if (branchId && !actor.branches.includes(branchId))
      return fail(
        403,
        "BRANCH_SCOPE",
        "Branch is outside the staff assignment",
      );
    return { branchId: branchId ?? { $in: actor.branches } };
  }

  async list(actor: Actor, query: PurchaseQuery) {
    const filter = await this.scope(actor, query.branchId);
    if (query.productId) filter["items.productId"] = query.productId;
    if (query.status) filter.status = query.status;
    if (query.from || query.through) {
      if (
        query.from &&
        query.through &&
        Date.parse(query.from) > Date.parse(query.through)
      )
        return fail(400, "INVALID_DATE_FILTER", "Date range is reversed");
      filter.purchasedAt = {
        ...(query.from ? { $gte: new Date(query.from) } : {}),
        ...(query.through ? { $lte: new Date(query.through) } : {}),
      };
    }
    const { skip, limit } = pagination(query);
    const direction = query.order === "asc" ? 1 : -1;
    const rows = await this.purchases
      .find(filter)
      .sort({ purchasedAt: direction, _id: direction })
      .skip(skip)
      .limit(limit + 1)
      .lean();
    return pageResult(
      rows.map((row) => receiptResponse(row, actor.role !== "customer")),
      query,
    );
  }

  async detail(actor: Actor, id: string) {
    const row = await this.purchases
      .findOne({ ...(await this.scope(actor)), _id: objectId(id) })
      .lean();
    if (!row) return fail(404, "PURCHASE_NOT_FOUND", "Purchase not found");
    return receiptResponse(row, actor.role !== "customer");
  }

  async adjust(
    actor: Actor,
    id: string,
    to: "refunded" | "cancelled",
    body: TransitionDto,
    requestId: string,
  ) {
    return transaction(this.connection, async (session) => {
      const row = await this.purchases
        .findOne({
          _id: objectId(id),
          ...(actor.role === "staff"
            ? { branchId: { $in: actor.branches } }
            : {}),
        })
        .session(session);
      if (!row) return fail(404, "PURCHASE_NOT_FOUND", "Purchase not found");
      if (actor.role === "staff")
        await this.staff(actor, row.branchId, session, true);
      if (row.status !== "completed" || row.verificationStatus !== "verified")
        return fail(
          409,
          "INVALID_TRANSITION",
          "Only completed verified purchases can be adjusted",
        );
      row.transition = {
        from: "completed",
        to,
        reason: body.reason,
        note: body.note?.trim() || undefined,
        actorId: actor.id,
        requestId,
        at: new Date(),
      };
      row.status = to;
      await row.save({ session });
      await this.profiles.updateOne(
        { _id: row.customerId },
        { $inc: { revision: 1 } },
        { session },
      );
      await this.audit.record(
        actor,
        requestId,
        to === "refunded" ? "purchase.refunded" : "purchase.cancelled",
        "purchase",
        id,
        session,
        body.reason,
      );
      return receiptResponse(row, true);
    });
  }

  async eligibleCount(customerId: Types.ObjectId, session: ClientSession) {
    return this.purchases
      .countDocuments({ customerId, ...eligibleFilter })
      .session(session);
  }
}
