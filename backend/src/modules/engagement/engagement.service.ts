import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { ClientSession, Model, Types } from "mongoose";
import {
  parseInput,
  type FeedbackInput,
} from "@atareeq/shared-domain/feedback/domain";
import { avoidanceUntil } from "@atareeq/shared-domain/feedback/taste";
import { journeyMilestones } from "@atareeq/shared-domain/purchases/behavior";
import {
  activeRecommendation,
  isActionable,
  offerStatus,
  saved,
  segmentCustomer,
} from "@atareeq/shared-domain/recommendations/engine";
import { recordEvent } from "@atareeq/shared-domain/recommendations/tracking";
import {
  duplicate,
  fail,
  objectId,
  pageResult,
  pagination,
  type Actor,
  type PageQuery,
} from "../../common/http.js";
import { eligibleFilter, type Receipt } from "../purchases/purchase.models.js";
import type {
  EventDto,
  FeedbackDto,
  FeedbackPatch,
  PromptDto,
} from "./engagement.dto.js";
import type {
  StoredEvent,
  StoredFeedback,
  StoredPrompt,
} from "./engagement.models.js";
import {
  calculationFeedback,
  calculationProfile,
  EngagementState,
  eventView,
} from "./engagement.state.js";
import { ConfigurationService } from "./configuration.module.js";

const recommendationKey = /^[a-z0-9-]{1,140}$/;
type State = Awaited<ReturnType<EngagementState["reconcile"]>>;

export function recommendationResponse(state: State) {
  const { profile, history, behavior, products, config, taste, now } = state;
  if (!profile.settings.recommendations)
    return {
      active: null,
      saved: [],
      segment: "disabled",
      reason: "PERSONALIZATION_DISABLED",
    };
  const allowed = (row: State["history"]["recommendations"][number]) =>
    isActionable(history, row, behavior, now, products, taste.evidence, config);
  const active = activeRecommendation(history, now);
  return {
    active: active && allowed(active) ? active : null,
    saved: history.recommendations
      .filter((row) => saved(history, row.id) && allowed(row))
      .slice(-25),
    segment: segmentCustomer(profile, behavior, now, config),
    reason: active && allowed(active) ? null : "NO_SUITABLE_RECOMMENDATION",
  };
}
function feedbackResponse(row: StoredFeedback, eligible: boolean) {
  const {
    customerId: _owner,
    schemaVersion: _version,
    ...review
  } = calculationFeedback(row, String(row.customerId));
  return { ...review, eligible };
}

@Injectable()
export class EngagementService {
  constructor(
    private readonly state: EngagementState,
    private readonly configuration: ConfigurationService,
    @InjectModel("RecommendationEvent")
    private readonly events: Model<StoredEvent>,
    @InjectModel("Purchase") private readonly purchases: Model<Receipt>,
    @InjectModel("Feedback") private readonly feedback: Model<StoredFeedback>,
    @InjectModel("Prompt") private readonly prompts: Model<StoredPrompt>,
  ) {}

  async readBehavior(actor: Actor) {
    return this.state.scoped(actor, false, async (row, session) => {
      const {
        eligible: _eligible,
        firstPurchase,
        latestPurchase,
        firstCookiePurchase,
        ...summary
      } = await this.state.behavior(row, session, new Date().toISOString());
      return {
        ...summary,
        firstPurchaseId: firstPurchase?.purchaseId ?? null,
        latestPurchaseId: latestPurchase?.purchaseId ?? null,
        firstCookiePurchaseId: firstCookiePurchase?.purchaseId ?? null,
        firstCookiePurchaseAt: firstCookiePurchase?.purchasedAt ?? null,
      };
    });
  }

  async recommendations(actor: Actor, requestId: string) {
    return this.state.scoped(actor, true, async (row, session) =>
      recommendationResponse(
        await this.state.reconcile(row, session, requestId),
      ),
    );
  }

  async recommendation(actor: Actor, id: string, requestId: string) {
    if (!recommendationKey.test(id))
      return fail(
        400,
        "INVALID_IDENTIFIER",
        "Invalid recommendation identifier",
      );
    const result = await this.recommendations(actor, requestId);
    const matches =
      result.active?.id === id
        ? result.active
        : result.saved.find((row) => row.id === id);
    return (
      matches ??
      fail(404, "RECOMMENDATION_NOT_FOUND", "Recommendation not found")
    );
  }

  async recordedEvent(
    actor: Actor,
    id: string,
    body: EventDto,
    requestId: string,
  ) {
    if (!recommendationKey.test(id))
      return fail(
        400,
        "INVALID_IDENTIFIER",
        "Invalid recommendation identifier",
      );
    return this.state.scoped(actor, true, async (row, session) => {
      if (!row.recommendations)
        return fail(
          403,
          "PERSONALIZATION_DISABLED",
          "Personalization is disabled",
        );
      const key = "client-" + body.key;
      const earlier = await this.events
        .findOne({ customerId: row._id, key })
        .session(session)
        .lean();
      if (earlier) {
        if (
          earlier.recommendationId !== id ||
          earlier.type !== body.type ||
          earlier.surface !== body.surface
        )
          return fail(
            409,
            "EVENT_KEY_CONFLICT",
            "The request key belongs to a different interaction",
          );
        return { accepted: true, replayed: true, event: eventView(earlier) };
      }
      const state = await this.state.reconcile(row, session, requestId);
      const existing = state.history.recommendations.find(
        (rec) => rec.id === id,
      );
      if (!existing)
        return fail(
          404,
          "RECOMMENDATION_NOT_FOUND",
          "Recommendation not found",
        );
      if (
        body.type === "impression" &&
        ((body.visibleMs ?? 0) < state.config.impressionMs ||
          (body.visibleRatio ?? 0) < state.config.impressionRatio)
      )
        return fail(
          400,
          "IMPRESSION_UNQUALIFIED",
          "An impression requires the configured visibility threshold",
        );
      if (state.history.events.length >= 7500)
        return fail(
          503,
          "HISTORY_CAPACITY",
          "This account needs a history projection",
        );
      const next = recordEvent(
        state.profile,
        state.behavior,
        state.history,
        id,
        body.type,
        body.surface,
        state.now,
        state.taste.evidence,
        state.products,
        state.config,
      );
      const event =
        next.events.length > state.history.events.length
          ? next.events.at(-1)
          : null;
      if (!event) return { accepted: false, replayed: false, event: null };
      await this.events.create(
        [{ ...event, key, customerId: row._id, at: new Date(event.at) }],
        { session },
      );
      if (event.type === "dismissed")
        await this.state.reconcile(row, session, requestId);
      return { accepted: true, replayed: false, event };
    });
  }

  async offers(actor: Actor, requestId: string) {
    return this.state.scoped(actor, true, async (row, session) => {
      const { profile, history, behavior, now, products } =
        await this.state.reconcile(row, session, requestId);
      const status = offerStatus(history, profile, behavior, now, products);
      return {
        status: profile.settings.recommendations ? status : "ineligible",
        offer:
          status === "eligible"
            ? {
                ...history.offer,
                campaign: "first-cookie-demo",
                demonstration: true,
              }
            : null,
      };
    });
  }

  async purchaseAttributions(
    actor: Actor,
    requestId: string,
    query: PageQuery,
  ) {
    return this.state.scoped(actor, true, async (row, session) => {
      const { links } = await this.state.reconcile(row, session, requestId);
      const { skip, limit } = pagination(query);
      const selected = query.order === "asc" ? links : [...links].reverse();
      return pageResult(
        selected
          .slice(skip, skip + limit + 1)
          .map(({ customerId: _customer, ...link }) => ({
            ...link,
            purchaseId: String(link.purchaseId),
          })),
        query,
      );
    });
  }

  async certificates(actor: Actor, requestId: string) {
    return this.state.scoped(actor, true, async (row, session) => {
      const now = new Date().toISOString();
      const behavior = await this.state.behavior(row, session, now);
      const certificate = await this.state.certificate(
        row,
        behavior,
        session,
        now,
        requestId,
      );
      return {
        progress: behavior.certificate,
        certificates: certificate ? [certificate] : [],
      };
    });
  }

  async certificate(actor: Actor, requestId: string, id: string) {
    const result = await this.certificates(actor, requestId);
    return (
      result.certificates.find((row) => row.certificateId === id) ??
      fail(404, "CERTIFICATE_NOT_FOUND", "Certificate not found")
    );
  }

  async journey(actor: Actor, requestId: string) {
    return this.state.scoped(actor, true, async (row, session) => {
      const now = new Date().toISOString();
      const behavior = await this.state.behavior(row, session, now);
      const taste = await this.state.taste(row, session, now, behavior);
      const cert = await this.state.certificate(
        row,
        behavior,
        session,
        now,
        requestId,
      );
      const milestones: { key: string; date: string | null }[] =
        journeyMilestones(behavior, calculationProfile(row).completedAt);
      if (!row.completedAt) {
        const start = milestones.find(({ key }) => key === "started");
        if (start) start.date = null;
      }
      const earliestFeedback =
        taste.valid.map(({ review }) => review.createdAt).sort()[0] ?? null;
      milestones.push(
        { key: "firstFeedback", date: earliestFeedback },
        {
          key: "certificateIssued",
          date: cert?.status === "issued" ? cert.issuedAt : null,
        },
      );
      milestones.sort((a, b) =>
        (a.date ?? "9999").localeCompare(b.date ?? "9999"),
      );
      return { milestones, certificateProgress: behavior.certificate };
    });
  }

  private async experience(
    customerId: Types.ObjectId,
    purchaseId: Types.ObjectId,
    productId: string,
    session: ClientSession,
  ) {
    const row = await this.purchases
      .findOne({
        _id: purchaseId,
        customerId,
        ...eligibleFilter,
        purchasedAt: { $lte: new Date() },
        items: { $elemMatch: { productId, category: "cookie" } },
      })
      .select("_id")
      .session(session)
      .lean();
    if (!row)
      return fail(
        404,
        "FEEDBACK_EXPERIENCE_NOT_FOUND",
        "Eligible cookie experience not found",
      );
  }

  private input(raw: FeedbackInput) {
    const parsed = parseInput(raw);
    if (!parsed)
      return fail(
        400,
        "FEEDBACK_INVALID",
        "Use a valid rating, unique reasons and a plain-text comment",
      );
    return parsed;
  }

  async createFeedback(actor: Actor, body: FeedbackDto, requestId: string) {
    const values = this.input({
      rating: body.rating,
      reasons: body.reasons ?? [],
      comment: body.comment ?? "",
    });
    const purchaseId = objectId(body.purchaseId);
    try {
      return await this.state.scoped(actor, true, async (row, session) => {
        await this.experience(row._id, purchaseId, body.productId, session);
        const record = new this.feedback({
          ...values,
          customerId: row._id,
          purchaseId,
          productId: body.productId,
        });
        await record.save({ session });
        await this.prompts.deleteOne(
          { customerId: row._id, purchaseId, productId: body.productId },
          { session },
        );
        await this.state.reconcile(row, session, requestId);
        return feedbackResponse(record, true);
      });
    } catch (error) {
      if (duplicate(error))
        return fail(
          409,
          "FEEDBACK_EXISTS",
          "This cookie experience already has a rating",
        );
      throw error;
    }
  }

  async editFeedback(
    actor: Actor,
    id: string,
    body: FeedbackPatch,
    requestId: string,
  ) {
    return this.state.scoped(actor, true, async (row, session) => {
      const review = await this.feedback
        .findOne({ customerId: row._id, _id: objectId(id) })
        .session(session);
      if (!review) return fail(404, "FEEDBACK_NOT_FOUND", "Feedback not found");
      await this.experience(
        row._id,
        review.purchaseId,
        review.productId,
        session,
      );
      const previous = calculationFeedback(review, String(row._id));
      const values = this.input({
        rating: body.rating ?? previous.rating,
        reasons: body.reasons ?? previous.reasons,
        comment: body.comment ?? previous.comment,
      });
      review.set(values);
      await review.save({ session });
      await this.state.reconcile(row, session, requestId);
      return feedbackResponse(review, true);
    });
  }

  async deleteFeedback(actor: Actor, id: string, requestId: string) {
    return this.state.scoped(actor, true, async (row, session) => {
      const review = await this.feedback
        .findOneAndDelete({ customerId: row._id, _id: objectId(id) })
        .session(session)
        .lean();
      if (!review) return fail(404, "FEEDBACK_NOT_FOUND", "Feedback not found");
      await this.prompts.updateOne(
        {
          customerId: row._id,
          purchaseId: review.purchaseId,
          productId: review.productId,
        },
        { $set: { action: "removed", at: new Date() } },
        { session, upsert: true, runValidators: true },
      );
      await this.state.reconcile(row, session, requestId);
    });
  }

  async prompt(actor: Actor, body: PromptDto) {
    return this.state.scoped(actor, true, async (row, session) => {
      const purchaseId = objectId(body.purchaseId);
      await this.experience(row._id, purchaseId, body.productId, session);
      await this.prompts.updateOne(
        { customerId: row._id, purchaseId, productId: body.productId },
        { $set: { action: body.action, at: new Date() } },
        { session, upsert: true, runValidators: true },
      );
    });
  }

  async listFeedback(actor: Actor, query: PageQuery) {
    return this.state.scoped(actor, false, async (row, session) => {
      const { skip, limit } = pagination(query);
      const records = await this.feedback
        .find({ customerId: row._id })
        .sort({ _id: query.order === "asc" ? 1 : -1 })
        .skip(skip)
        .limit(limit + 1)
        .session(session)
        .lean();
      const purchases = await this.purchases
        .find({
          customerId: row._id,
          ...eligibleFilter,
          _id: { $in: records.map((review) => review.purchaseId) },
        })
        .select("_id")
        .session(session)
        .lean();
      const valid = new Set(purchases.map(({ _id }) => String(_id)));
      return pageResult(
        records.map((review) =>
          feedbackResponse(review, valid.has(String(review.purchaseId))),
        ),
        query,
      );
    });
  }

  async tasteData(actor: Actor, query: PageQuery) {
    return this.state.scoped(actor, false, async (row, session) => {
      const now = new Date().toISOString();
      const behavior = await this.state.behavior(row, session, now);
      const taste = await this.state.taste(row, session, now, behavior);
      const { skip, limit } = pagination(query);
      const config = await this.configuration.policy(session);
      const ordered =
        query.order === "asc" ? taste.pending : [...taste.pending].reverse();
      const experience = ({
        purchase,
        item,
        first,
      }: (typeof taste.pending)[number]) => ({
        purchaseId: purchase.purchaseId,
        productId: item.productId,
        productName: item.productNameSnapshot,
        first,
        purchasedAt: purchase.purchasedAt,
      });
      const opportunities = pageResult(
        ordered.slice(skip, skip + limit + 1).map(experience),
        query,
      );
      const summary = {
        ratings: taste.ratingSummary,
        mostPurchasedCookie: taste.mostPurchased?.productId ?? null,
        highestRatedCookie: taste.highest?.id ?? null,
        explicitFavorite: taste.explicitFavorite,
        productRatings: taste.products.map((product) => ({
          productId: product.id,
          ratings: product.ratings,
          evidence: product.evidence,
          purchases: product.purchases,
          latestRating: product.latest?.rating ?? null,
          latestRatingAt: product.latest?.updatedAt ?? null,
          avoidedUntil: avoidanceUntil(
            product.latest ?? undefined,
            now,
            config.feedback.avoidance,
          ),
        })),
      };
      return {
        taste: summary,
        opportunities,
        prompt: taste.prompt ? experience(taste.prompt) : null,
      };
    });
  }
}
