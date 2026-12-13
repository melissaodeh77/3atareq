import { Injectable } from "@nestjs/common";
import { InjectConnection, InjectModel } from "@nestjs/mongoose";
import {
  Types,
  type ClientSession,
  type Connection,
  type Model,
} from "mongoose";
import {
  reconcileCertificate,
  type Certificate,
} from "@atareeq/shared-domain/certificates/rules";
import {
  cookieExperiences,
  type CookieId,
  type CustomerProfile,
  type DrinkId,
} from "@atareeq/shared-domain/customer/customer";
import {
  selectPrompt,
  type CookieFeedback,
  type FeedbackHistory,
} from "@atareeq/shared-domain/feedback/domain";
import { analyzeTaste } from "@atareeq/shared-domain/feedback/taste";
import { analyzePurchases } from "@atareeq/shared-domain/purchases/behavior";
import type { Purchase } from "@atareeq/shared-domain/purchases/purchase";
import {
  reconcileRecommendations,
  type History,
  type Recommendation,
  type RecEvent,
} from "@atareeq/shared-domain/recommendations/engine";
import { attributePurchases } from "@atareeq/shared-domain/recommendations/tracking";
import { fail, type Actor } from "../../common/http.js";
import { transaction } from "../../database/transaction.js";
import { AuditService } from "../audit/audit.module.js";
import type { Profile } from "../auth/auth.models.js";
import { CatalogService } from "../catalog/catalog.module.js";
import { eligibleFilter, type Receipt } from "../purchases/purchase.models.js";
import { ConfigurationService } from "./configuration.module.js";
import type {
  Attribution,
  StoredCertificate,
  StoredEvent,
  StoredFeedback,
  StoredOffer,
  StoredPrompt,
  StoredRecommendation,
} from "./engagement.models.js";

const limits = {
  purchases: 5000,
  recommendations: 1400,
  events: 7500,
  feedback: 7500,
} as const;
const iso = (value: Date | null | undefined) => value?.toISOString() ?? null;

export function calculationProfile(row: Profile): CustomerProfile {
  const experience =
    cookieExperiences.find((value) => value === row.cookieExperience) ?? null;
  return {
    kind: "profile",
    schemaVersion: 1,
    id: "demo-" + row._id,
    nickname: row.nickname,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    completedAt: (row.completedAt ?? row.createdAt).toISOString(),
    preferencesUpdatedAt: row.preferencesUpdatedAt.toISOString(),
    entrySource: row.entrySource,
    declared: {
      favoriteDrink: row.favoriteDrink as DrinkId | null,
      favoriteCookie: row.favoriteCookie as CookieId | null,
      cookieExperience: experience,
      ...(row.favoriteCookie && row.favoriteSource
        ? {
            favoriteCookieSelection: {
              at: row.preferencesUpdatedAt.toISOString(),
              source:
                row.favoriteSource === "explicit"
                  ? ("cookie-experience-selection" as const)
                  : ("profile-selection" as const),
            },
          }
        : {}),
    },
    settings: {
      language: row.language,
      recommendations: row.recommendations,
      promotions: row.promotions,
      locationReminders: row.locationReminders,
    },
  };
}

export function calculationPurchase(
  row: Receipt,
  customerId: string,
): Purchase {
  return {
    purchaseId: String(row._id),
    customerId,
    branchId: row.branchId,
    purchasedAt: row.purchasedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    currency: row.currency,
    branchNameSnapshot: { ar: row.branchNameAr, en: row.branchNameEn },
    items: row.items.map((item, index) => ({
      itemId: String(row._id) + "-" + index,
      productId: item.productId,
      productNameSnapshot: { ar: item.nameAr, en: item.nameEn },
      category: item.category,
      quantity: item.quantity,
      unitPriceMinorUnits: item.unitPriceMinorUnits,
      lineTotalMinorUnits: item.lineTotalMinorUnits,
    })),
    subtotalMinorUnits: row.subtotalMinorUnits,
    discountMinorUnits: row.discountMinorUnits,
    totalMinorUnits: row.totalMinorUnits,
    status: row.status,
    verificationStatus: row.verificationStatus,
    source: "demo-staff",
    staffId: String(row.staffId ?? "synthetic-source"),
    externalReference: "receipt-" + row._id,
  };
}

export function calculationFeedback(
  row: StoredFeedback,
  customerId: string,
): CookieFeedback {
  return {
    schemaVersion: 1,
    feedbackId: String(row._id),
    customerId,
    purchaseId: String(row.purchaseId),
    productId: row.productId,
    rating: row.rating,
    reasons: row.reasons.map(({ code, sentiment }) => ({ code, sentiment })),
    comment: row.comment,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function recommendationView(row: StoredRecommendation): Recommendation {
  return {
    id: row.id,
    type: row.type,
    cookie: row.cookie,
    drink: row.drink,
    source: row.source,
    priority: row.priority,
    score: row.score,
    reasons: row.reasons,
    segment: row.segment,
    version: row.version,
    generatedAt: row.generatedAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    supersededAt: iso(row.supersededAt),
  };
}

export function eventView(row: StoredEvent): RecEvent {
  return {
    id: row.id,
    recommendationId: row.recommendationId,
    type: row.type,
    surface: row.surface,
    at: row.at.toISOString(),
  };
}

function certificateView(
  row: StoredCertificate,
  calculationCustomerId: string,
): Certificate {
  return {
    certificateId: row.certificateId,
    customerId: calculationCustomerId,
    certificateType: row.certificateType,
    milestoneThreshold: row.milestoneThreshold,
    eligiblePurchaseCountAtIssuance: row.eligiblePurchaseCountAtIssuance,
    milestoneReachedAt: row.milestoneReachedAt.toISOString(),
    issuedAt: row.issuedAt.toISOString(),
    customerDisplayNameSnapshot: row.customerDisplayNameSnapshot,
    certificateTemplateVersion: row.certificateTemplateVersion,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    status: row.status,
    revokedAt: iso(row.revokedAt),
    revocationReason: row.revocationReason,
    presentedAt: iso(row.presentedAt),
  };
}

@Injectable()
export class EngagementState {
  constructor(
    @InjectConnection() private readonly connection: Connection,
    @InjectModel("Profile") private readonly profiles: Model<Profile>,
    @InjectModel("Purchase") private readonly purchases: Model<Receipt>,
    @InjectModel("Recommendation")
    private readonly recommendations: Model<StoredRecommendation>,
    @InjectModel("RecommendationEvent")
    private readonly events: Model<StoredEvent>,
    @InjectModel("Offer") private readonly offers: Model<StoredOffer>,
    @InjectModel("Attribution")
    private readonly attributions: Model<Attribution>,
    @InjectModel("Feedback") private readonly feedback: Model<StoredFeedback>,
    @InjectModel("Prompt") private readonly prompts: Model<StoredPrompt>,
    @InjectModel("Certificate")
    private readonly certificates: Model<StoredCertificate>,
    private readonly catalog: CatalogService,
    private readonly configuration: ConfigurationService,
    private readonly audit: AuditService,
  ) {}

  async scoped<T>(
    actor: Actor,
    write: boolean,
    work: (row: Profile, session: ClientSession) => Promise<T>,
  ) {
    return transaction(this.connection, async (session) => {
      const filter = { userId: actor.id };
      // Use a profile write as the serialization point for purchase, consent and evidence mutations.
      const row = write
        ? await this.profiles
            .findOneAndUpdate(
              filter,
              { $inc: { revision: 1 } },
              { session, returnDocument: "after" },
            )
            .lean()
        : await this.profiles.findOne(filter).session(session).lean();
      if (!row) return fail(404, "PROFILE_NOT_FOUND", "Profile not found");
      return work(row, session);
    });
  }

  async behavior(row: Profile, session: ClientSession, now: string) {
    const profile = calculationProfile(row);
    const receipts = await this.purchases
      .find({
        customerId: row._id,
        ...eligibleFilter,
        purchasedAt: { $lte: new Date(now) },
      })
      .sort({ purchasedAt: 1, _id: 1 })
      .limit(limits.purchases + 1)
      .session(session)
      .lean();
    if (receipts.length > limits.purchases) return this.capacity();
    return analyzePurchases(
      receipts.map((receipt) => calculationPurchase(receipt, profile.id)),
      profile.id,
      now,
    );
  }

  private capacity(): never {
    return fail(
      503,
      "HISTORY_CAPACITY",
      "This account needs a history projection before it can be reconciled",
    );
  }

  async taste(
    row: Profile,
    session: ClientSession,
    now: string,
    behavior: Awaited<ReturnType<EngagementState["behavior"]>>,
  ) {
    const profile = calculationProfile(row);
    const feedback = await this.feedback
      .find({ customerId: row._id })
      .limit(limits.feedback + 1)
      .session(session)
      .lean();
    const prompts = await this.prompts
      .find({ customerId: row._id })
      .limit(limits.feedback + 1)
      .session(session)
      .lean();
    if (feedback.length > limits.feedback || prompts.length > limits.feedback)
      return this.capacity();
    const history: FeedbackHistory = {
      feedback: feedback.map((review) =>
        calculationFeedback(review, profile.id),
      ),
      prompts: prompts.map(({ purchaseId, productId, action, at }) => ({
        purchaseId: String(purchaseId),
        productId,
        action,
        at: at.toISOString(),
      })),
    };
    const taste = analyzeTaste(profile, behavior, history, now);
    return {
      ...taste,
      prompt: selectPrompt(taste.pending, history.prompts, now),
    };
  }

  async history(customerId: Types.ObjectId, session: ClientSession) {
    const recs = await this.recommendations
      .find({ customerId })
      .sort({ generatedAt: 1, _id: 1 })
      .limit(limits.recommendations + 1)
      .session(session)
      .lean();
    const events = await this.events
      .find({ customerId })
      .sort({ at: 1, _id: 1 })
      .limit(limits.events + 1)
      .session(session)
      .lean();
    if (recs.length > limits.recommendations || events.length > limits.events)
      return this.capacity();
    const offer = await this.offers
      .findOne({ customerId, campaign: "first-cookie-demo" })
      .session(session)
      .lean();
    const history: History = {
      recommendations: recs.map(recommendationView),
      events: events.map(eventView),
      offer: offer
        ? {
            id: offer.id,
            recommendationId: offer.recommendationId,
            cookie: offer.cookie,
            drink: offer.drink,
            percent: offer.percent,
            issuedAt: offer.issuedAt.toISOString(),
            expiresAt: offer.expiresAt.toISOString(),
          }
        : null,
    };
    return {
      history,
      windows: new Map(recs.map((rec) => [rec.id, rec.attributionWindow])),
    };
  }

  async certificate(
    row: Profile,
    behavior: Awaited<ReturnType<EngagementState["behavior"]>>,
    session: ClientSession,
    now: string,
    requestId: string,
  ) {
    const customerId = row._id;
    const profile = calculationProfile(row);
    const current = await this.certificates
      .findOne({
        customerId,
        certificateType: "journey",
        milestoneThreshold: 15,
      })
      .session(session)
      .lean();
    const previous = current ? certificateView(current, profile.id) : undefined;
    const next = reconcileCertificate(profile, behavior, previous, now);
    if (next && previous !== next) {
      const value = next;
      await this.certificates.updateOne(
        { customerId, certificateType: "journey", milestoneThreshold: 15 },
        {
          $set: {
            milestoneReachedAt: new Date(value.milestoneReachedAt),
            status: value.status,
            revokedAt: value.revokedAt ? new Date(value.revokedAt) : null,
            revocationReason: value.revocationReason,
          },
          $setOnInsert: {
            certificateId: value.certificateId,
            issuedAt: new Date(value.issuedAt),
            customerDisplayNameSnapshot: value.customerDisplayNameSnapshot,
            eligiblePurchaseCountAtIssuance:
              value.eligiblePurchaseCountAtIssuance,
            certificateTemplateVersion: value.certificateTemplateVersion,
            presentedAt: value.presentedAt ? new Date(value.presentedAt) : null,
          },
        },
        { session, upsert: true, runValidators: true },
      );
      const operation = !previous
        ? "certificate.issued"
        : next.status === "revoked"
          ? "certificate.revoked"
          : previous.status === "revoked"
            ? "certificate.restored"
            : null;
      if (operation)
        await this.audit.record(
          { id: row.userId, role: "system" },
          requestId,
          operation,
          "certificate",
          next.certificateId,
          session,
        );
    }
    if (!next) return null;
    return { ...next, customerId: String(customerId) };
  }

  async reconcile(
    row: Profile,
    session: ClientSession,
    requestId: string,
    now = new Date().toISOString(),
  ) {
    const profile = calculationProfile(row);
    const customerId = row._id;
    const behavior = await this.behavior(row, session, now);
    const taste = await this.taste(row, session, now, behavior);
    const { history, windows } = await this.history(customerId, session);
    const products = (
      await this.catalog.activeRecommendationProducts(session)
    ).map(({ slug, category, active }) => ({ id: slug, category, active }));
    const config = await this.configuration.policy(session);
    const next = reconcileRecommendations(
      profile,
      behavior,
      history,
      now,
      products,
      config,
      taste.evidence,
    );
    if (next !== history) {
      const changed = next.recommendations.filter(
        (rec, i) =>
          rec.supersededAt && !history.recommendations[i]?.supersededAt,
      );
      if (changed.length)
        await this.recommendations.updateMany(
          { customerId, id: { $in: changed.map(({ id }) => id) } },
          { $set: { primary: false, supersededAt: new Date(now) } },
          { session },
        );
      const created =
        next.recommendations.length > history.recommendations.length
          ? next.recommendations.at(-1)
          : undefined;
      if (created) {
        if (
          history.recommendations.length >= limits.recommendations ||
          history.events.length >= limits.events
        )
          return this.capacity();
        await this.recommendations.updateMany(
          { customerId, primary: true },
          { $set: { primary: false } },
          { session },
        );
        await this.recommendations.create(
          [
            {
              ...created,
              customerId,
              generatedAt: new Date(created.generatedAt),
              expiresAt: new Date(created.expiresAt),
              primary: true,
              attributionWindow: config.attributionWindow,
              evidence: {
                eligibleReceipts: behavior.count,
                drinkReceipts: behavior.drinkPurchaseCount,
                cookieReceipts: behavior.cookiePurchaseCount,
                validRatings: taste.ratingSummary.count,
              },
            },
          ],
          { session },
        );
        const generated = next.events.at(-1);
        if (generated)
          await this.events.create(
            [
              {
                ...generated,
                customerId,
                key: generated.id,
                at: new Date(generated.at),
              },
            ],
            { session },
          );
        windows.set(created.id, config.attributionWindow);
      }
      if (next.offer && !history.offer)
        await this.offers.create(
          [
            {
              ...next.offer,
              customerId,
              campaign: "first-cookie-demo",
              version: config.version,
              issuedAt: new Date(next.offer.issuedAt),
              expiresAt: new Date(next.offer.expiresAt),
            },
          ],
          { session },
        );
    }
    const links = attributePurchases(
      profile.id,
      behavior,
      next,
      config,
      (rec) => windows.get(rec.id) ?? config.attributionWindow,
    ).map((link) => ({
      ...link,
      purchaseId: new Types.ObjectId(link.purchaseId),
      customerId,
      repeatCookie: !link.firstCookie,
    }));
    if (links.length)
      await this.attributions.bulkWrite(
        links.map((link) => ({
          updateOne: {
            filter: { purchaseId: link.purchaseId, customerId },
            update: {
              $set: {
                recommendationId: link.recommendationId,
                eventId: link.eventId,
                kind: link.kind,
                fullPairing: link.fullPairing,
                firstCookie: link.firstCookie,
                repeatCookie: link.repeatCookie,
                offerMatch: link.offerMatch,
              },
            },
            upsert: true,
          },
        })),
        { session },
      );
    await this.attributions.deleteMany(
      {
        customerId,
        purchaseId: { $nin: links.map(({ purchaseId }) => purchaseId) },
      },
      { session },
    );
    const certificate = await this.certificate(
      row,
      behavior,
      session,
      now,
      requestId,
    );
    return {
      now,
      profile,
      history: next,
      products,
      config,
      behavior,
      taste,
      certificate,
      links,
    };
  }
}
