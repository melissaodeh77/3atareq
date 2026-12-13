import {
  Controller,
  Get,
  Injectable,
  Module,
  Query,
  Res,
} from "@nestjs/common";
import { InjectConnection } from "@nestjs/mongoose";
import { ApiPropertyOptional, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { IsIn, IsOptional, Matches } from "class-validator";
import type { Response } from "express";
import type { Connection } from "mongoose";
import { fail } from "../../common/http.js";
import { AuthModule, Authenticated } from "../auth/auth.module.js";
import { slugPattern } from "../catalog/catalog.models.js";
import { statuses, type PurchaseStatus } from "../purchases/purchase.models.js";

const zone = "Asia/Hebron";
const day = 86_400_000;
const dayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: zone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const timeOffset = new Intl.DateTimeFormat("en", {
  timeZone: zone,
  timeZoneName: "longOffset",
});
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
type Pipeline = Record<string, unknown>[];
type Count = { _id: string; count: number };

function businessMidnight(label: string) {
  const initial = new Date(label + "T00:00:00.000Z");
  if (
    !Number.isFinite(+initial) ||
    initial.toISOString().slice(0, 10) !== label
  )
    return fail(400, "INVALID_REPORT_DATE", "Use a valid business date");
  const signAndOffset = timeOffset
    .formatToParts(initial)
    .find(({ type }) => type === "timeZoneName")
    ?.value.match(/GMT([+-])(\d{2}):(\d{2})/);
  if (!signAndOffset) return initial;
  const [, sign, hours, minutes] = signAndOffset;
  return new Date(
    +initial -
      (sign === "+" ? 1 : -1) * (Number(hours) * 60 + Number(minutes)) * 60_000,
  );
}

class AnalyticsQuery {
  @ApiPropertyOptional({ example: "2026-12-01" })
  @IsOptional()
  @Matches(datePattern)
  from?: string;
  @ApiPropertyOptional({ example: "2026-12-12" })
  @IsOptional()
  @Matches(datePattern)
  through?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(slugPattern)
  branchId?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(slugPattern)
  productId?: string;
  @ApiPropertyOptional({ enum: statuses })
  @IsOptional()
  @IsIn(statuses)
  status?: PurchaseStatus;
}

const operational = { source: "staff-recorded", dataset: { $exists: false } };
const eligible = {
  ...operational,
  status: "completed",
  verificationStatus: "verified",
};
const order = { purchasedAt: 1, _id: 1 };
const includesCookie = { $in: ["cookie", "$items.category"] };
const includesDrink = { $in: ["drink", "$items.category"] };
const countBy = (id: string) => ({ $group: { _id: id, count: { $sum: 1 } } });
const countOf = (rows: Count[], key: string) =>
  rows.find((row) => row._id === key)?.count ?? 0;
const rate = (numerator: number, denominator: number) =>
  denominator ? numerator / denominator : null;
const forEligibleReceipt = [
  {
    $lookup: {
      from: "purchases",
      localField: "purchaseId",
      foreignField: "_id",
      as: "receipt",
    },
  },
  { $unwind: "$receipt" },
];
const lookupEligible = {
  "receipt.source": "staff-recorded",
  "receipt.dataset": { $exists: false },
  "receipt.status": "completed",
  "receipt.verificationStatus": "verified",
};

export function csvValue(value: unknown) {
  const raw = String(value ?? "");
  return (
    '"' +
    (/^\s*[=+\-@]|^[\t\r\n]/.test(raw) ? "'" + raw : raw).replaceAll(
      '"',
      '""',
    ) +
    '"'
  );
}

@Injectable()
class AnalyticsService {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  private aggregate<T extends Record<string, unknown>>(
    collection: string,
    pipeline: Pipeline,
  ) {
    const db = this.connection.db;
    if (!db) throw new Error("Database is unavailable");
    return db
      .collection(collection)
      .aggregate<T>(pipeline, { maxTimeMS: 7000, allowDiskUse: false })
      .toArray();
  }

  async overview(query: AnalyticsQuery) {
    const parts = dayFormat.formatToParts(new Date());
    const today = ["year", "month", "day"]
      .map((type) => parts.find((part) => part.type === type)?.value)
      .join("-");
    const endDay = query.through ?? today;
    const endMidnight = businessMidnight(endDay);
    const fromDay =
      query.from ??
      new Date(Date.parse(endDay) - 29 * day).toISOString().slice(0, 10);
    const span =
      Math.round((+endMidnight - +businessMidnight(fromDay)) / day) + 1;
    if (span < 1 || span > 92 || endDay > today)
      return fail(
        400,
        "INVALID_REPORT_DATE",
        "Select up to 92 business days through today",
      );
    const start = businessMidnight(fromDay);
    const end = businessMidnight(
      new Date(Date.parse(endDay) + day).toISOString().slice(0, 10),
    );
    const period = { $gte: start, $lt: end };
    const priorDay = new Date(Date.parse(fromDay) - span * day)
      .toISOString()
      .slice(0, 10);
    const priorThrough = new Date(Date.parse(fromDay) - day)
      .toISOString()
      .slice(0, 10);
    const filters = {
      ...(query.branchId ? { branchId: query.branchId } : {}),
      ...(query.productId ? { "items.productId": query.productId } : {}),
    };
    const status = query.status ?? "completed";
    const match = { ...operational, ...filters, status, purchasedAt: period };
    const receiptScope = {
      "receipt.purchasedAt": period,
      ...(query.branchId ? { "receipt.branchId": query.branchId } : {}),
      ...(query.productId
        ? { "receipt.items.productId": query.productId }
        : {}),
    };
    const profileScope = [
      {
        $lookup: {
          from: "purchases",
          localField: "_id",
          foreignField: "customerId",
          pipeline: [
            { $match: { source: "synthetic" } },
            { $limit: 1 },
            { $project: { _id: 1 } },
          ],
          as: "fixture",
        },
      },
      { $match: { "fixture.0": { $exists: false } } },
    ];
    const accountLookup = [
      {
        $lookup: {
          from: "customer_profiles",
          localField: "customerId",
          foreignField: "_id",
          pipeline: profileScope,
          as: "operationalOwner",
        },
      },
      { $match: { "operationalOwner.0": { $exists: true } } },
    ];
    const [
      purchaseRows,
      profiles,
      recommendations,
      feedbackRows,
      notification,
      certificates,
      funnel,
      history,
      baseline,
    ] = await Promise.all([
      this.aggregate<{
        totals: {
          count: number;
          value: number;
          cookies: number;
          opportunities: number;
        }[];
        customers: { active: number; trial: number; repeat: number }[];
        products: {
          _id: string;
          quantity: number;
          transactions: number;
          attached: number;
          value: number;
          category: string;
          customers: number;
          repeatCustomers: number;
        }[];
        branches: {
          _id: string;
          count: number;
          cookie: number;
          value: number;
          customers: number;
        }[];
        trend: { _id: string; count: number; value: number }[];
        hours: { _id: number; count: number }[];
        pairs: { _id: { drink: string; cookie: string }; count: number }[];
      }>("purchases", [
        { $match: match },
        {
          $facet: {
            trend: [
              {
                $group: {
                  _id: {
                    $dateToString: {
                      date: "$purchasedAt",
                      format: "%Y-%m-%d",
                      timezone: zone,
                    },
                  },
                  count: { $sum: 1 },
                  value: { $sum: "$totalMinorUnits" },
                },
              },
              { $sort: { _id: 1 } },
            ],
            hours: [
              {
                $group: {
                  _id: { $hour: { date: "$purchasedAt", timezone: zone } },
                  count: { $sum: 1 },
                },
              },
              { $sort: { _id: 1 } },
            ],
            totals: [
              {
                $match: { verificationStatus: "verified", status: "completed" },
              },
              {
                $group: {
                  _id: null,
                  count: { $sum: 1 },
                  value: { $sum: "$totalMinorUnits" },
                  cookies: { $sum: { $cond: [includesCookie, 1, 0] } },
                  opportunities: {
                    $sum: {
                      $size: {
                        $filter: {
                          input: "$items",
                          as: "item",
                          cond: { $eq: ["$$item.category", "cookie"] },
                        },
                      },
                    },
                  },
                },
              },
            ],
            customers: [
              {
                $match: { verificationStatus: "verified", status: "completed" },
              },
              {
                $group: {
                  _id: "$customerId",
                  cookies: { $sum: { $cond: [includesCookie, 1, 0] } },
                },
              },
              {
                $group: {
                  _id: null,
                  active: { $sum: 1 },
                  trial: { $sum: { $cond: [{ $gte: ["$cookies", 1] }, 1, 0] } },
                  repeat: {
                    $sum: { $cond: [{ $gte: ["$cookies", 2] }, 1, 0] },
                  },
                },
              },
            ],
            products: [
              {
                $match: { verificationStatus: "verified", status: "completed" },
              },
              { $set: { hasCookie: includesCookie } },
              { $unwind: "$items" },
              ...(query.productId
                ? [{ $match: { "items.productId": query.productId } }]
                : []),
              {
                $group: {
                  _id: { product: "$items.productId", customer: "$customerId" },
                  category: { $first: "$items.category" },
                  quantity: { $sum: "$items.quantity" },
                  transactions: { $sum: 1 },
                  value: { $sum: "$items.lineTotalMinorUnits" },
                  attached: { $sum: { $cond: ["$hasCookie", 1, 0] } },
                },
              },
              {
                $group: {
                  _id: "$_id.product",
                  category: { $first: "$category" },
                  quantity: { $sum: "$quantity" },
                  transactions: { $sum: "$transactions" },
                  value: { $sum: "$value" },
                  attached: { $sum: "$attached" },
                  customers: { $sum: 1 },
                  repeatCustomers: sumWhen({ $gte: ["$transactions", 2] }),
                },
              },
              { $sort: { transactions: -1, _id: 1 } },
              { $limit: 50 },
            ],
            branches: [
              {
                $match: { verificationStatus: "verified", status: "completed" },
              },
              {
                $group: {
                  _id: { branch: "$branchId", customer: "$customerId" },
                  count: { $sum: 1 },
                  value: { $sum: "$totalMinorUnits" },
                  cookie: { $sum: { $cond: [includesCookie, 1, 0] } },
                },
              },
              {
                $group: {
                  _id: "$_id.branch",
                  count: { $sum: "$count" },
                  value: { $sum: "$value" },
                  cookie: { $sum: "$cookie" },
                  customers: { $sum: 1 },
                },
              },
              { $sort: { count: -1, _id: 1 } },
              { $limit: 50 },
            ],
            pairs: [
              {
                $match: { verificationStatus: "verified", status: "completed" },
              },
              {
                $set: {
                  drinks: {
                    $filter: {
                      input: "$items",
                      as: "item",
                      cond: { $eq: ["$$item.category", "drink"] },
                    },
                  },
                  cookies: {
                    $filter: {
                      input: "$items",
                      as: "item",
                      cond: { $eq: ["$$item.category", "cookie"] },
                    },
                  },
                },
              },
              { $unwind: "$drinks" },
              { $unwind: "$cookies" },
              countByPair(),
              { $sort: { count: -1, "_id.drink": 1, "_id.cookie": 1 } },
              { $limit: 50 },
            ],
          },
        },
      ]),
      this.aggregate<{ count: number; reminders: number; promotion: number }>(
        "customer_profiles",
        [
          { $match: { createdAt: { $lt: end } } },
          ...profileScope,
          {
            $group: {
              _id: null,
              count: { $sum: 1 },
              reminders: { $sum: { $cond: ["$locationReminders", 1, 0] } },
              promotion: { $sum: { $cond: ["$promotions", 1, 0] } },
            },
          },
        ],
      ),
      this.aggregate<{
        generated: number;
        viewed: number;
        clicks: number;
        impressions: number;
        saved: number;
        dismissed: number;
        mature: number;
        attributed: number;
        matureAttributed: number;
        first: number;
        repeat: number;
        pair: number;
        clickThrough: number;
        viewThrough: number;
        offer: number;
      }>("recommendations", [
        {
          $match: {
            generatedAt: period,
            ...(query.productId
              ? {
                  $or: [
                    { cookie: query.productId },
                    { drink: query.productId },
                  ],
                }
              : {}),
          },
        },
        ...accountLookup,
        {
          $lookup: {
            from: "recommendation_events",
            localField: "id",
            foreignField: "recommendationId",
            pipeline: [{ $match: { at: { $lt: end } } }, countBy("$type")],
            as: "events",
          },
        },
        {
          $lookup: {
            from: "purchase_attributions",
            localField: "id",
            foreignField: "recommendationId",
            pipeline: [
              ...forEligibleReceipt,
              { $match: { ...lookupEligible, ...receiptScope } },
              {
                $project: {
                  _id: 0,
                  kind: 1,
                  fullPairing: 1,
                  firstCookie: 1,
                  repeatCookie: 1,
                  offerMatch: 1,
                },
              },
            ],
            as: "links",
          },
        },
        {
          $set: {
            mature: {
              $lte: [
                { $add: ["$generatedAt", "$attributionWindow"] },
                new Date(Math.min(+end, Date.now())),
              ],
            },
            eventTypes: "$events._id",
            impressionCount: {
              $sum: {
                $map: {
                  input: {
                    $filter: {
                      input: "$events",
                      as: "event",
                      cond: { $eq: ["$$event._id", "impression"] },
                    },
                  },
                  as: "event",
                  in: "$$event.count",
                },
              },
            },
          },
        },
        {
          $group: {
            _id: null,
            generated: { $sum: 1 },
            viewed: eventCount("impression"),
            clicks: eventCount("clicked"),
            impressions: { $sum: "$impressionCount" },
            saved: eventCount("saved"),
            dismissed: eventCount("dismissed"),
            mature: { $sum: { $cond: ["$mature", 1, 0] } },
            attributed: { $sum: { $size: "$links" } },
            matureAttributed: {
              $sum: {
                $cond: [
                  { $and: ["$mature", { $gt: [{ $size: "$links" }, 0] }] },
                  1,
                  0,
                ],
              },
            },
            first: linkCount("firstCookie", true),
            repeat: linkCount("repeatCookie", true),
            pair: linkCount("fullPairing", true),
            clickThrough: linkCount("kind", "click-through"),
            viewThrough: linkCount("kind", "view-through"),
            offer: linkCount("offerMatch", true),
          },
        },
      ]),
      this.aggregate<{
        distribution: { _id: number; count: number }[];
        total: { average: number; count: number }[];
        products: Count[];
        branches: Count[];
        improvement: Count[];
      }>("feedback", [
        ...forEligibleReceipt,
        {
          $match: {
            ...lookupEligible,
            ...receiptScope,
            ...(query.productId ? { productId: query.productId } : {}),
          },
        },
        {
          $facet: {
            total: [
              {
                $group: {
                  _id: null,
                  average: { $avg: "$rating" },
                  count: { $sum: 1 },
                },
              },
            ],
            distribution: [countBy("$rating"), { $sort: { _id: 1 } }],
            products: [ratingBy("$productId"), { $limit: 50 }],
            branches: [ratingBy("$receipt.branchId"), { $limit: 50 }],
            improvement: [
              { $unwind: "$reasons" },
              { $match: { "reasons.sentiment": "improvement" } },
              countBy("$reasons.code"),
            ],
          },
        },
      ]),
      this.aggregate<{
        counts: Count[];
        branches: Count[];
        personalized: Count[];
      }>("notification_events", [
        {
          $match: {
            createdAt: period,
            ...(query.branchId ? { branchId: query.branchId } : {}),
          },
        },
        ...accountLookup,
        {
          $facet: {
            counts: [countBy("$type")],
            branches: [
              { $match: { type: "generated" } },
              countBy("$branchId"),
              { $limit: 50 },
            ],
            personalized: [
              { $match: { type: "generated" } },
              countBy("$template"),
            ],
          },
        },
      ]),
      this.aggregate<{ counts: Count[]; trend: Count[] }>("certificates", [
        { $match: { issuedAt: { $lt: end } } },
        ...accountLookup,
        {
          $facet: {
            counts: [countBy("$status")],
            trend: [
              { $match: { issuedAt: period } },
              {
                $group: {
                  _id: {
                    $dateToString: {
                      date: "$issuedAt",
                      format: "%Y-%m-%d",
                      timezone: zone,
                    },
                  },
                  count: { $sum: 1 },
                },
              },
              { $sort: { _id: 1 } },
            ],
          },
        },
      ]),
      status === "completed"
        ? this.funnel(
            {
              ...eligible,
              ...filters,
              purchasedAt: period,
              "items.category": "drink",
            },
            end,
          )
        : [],
      this.aggregate<{
        firstByBranch: Count[];
        milestone: {
          customers: number;
          approaching: number;
          achieved: number;
        }[];
      }>("purchases", [
        { $match: { ...eligible, purchasedAt: { $lt: end } } },
        {
          $project: {
            customerId: 1,
            purchasedAt: 1,
            branchId: 1,
            "items.category": 1,
            "items.productId": 1,
          },
        },
        {
          $facet: {
            firstByBranch: [
              { $match: { "items.category": "cookie" } },
              { $sort: order },
              { $group: { _id: "$customerId", first: { $first: "$$ROOT" } } },
              {
                $match: {
                  "first.purchasedAt": period,
                  ...(query.branchId
                    ? { "first.branchId": query.branchId }
                    : {}),
                  ...(query.productId
                    ? { "first.items.productId": query.productId }
                    : {}),
                },
              },
              countBy("$first.branchId"),
              { $sort: { count: -1, _id: 1 } },
              { $limit: 50 },
            ],
            milestone: [
              countBy("$customerId"),
              {
                $group: {
                  _id: null,
                  customers: { $sum: 1 },
                  approaching: sumWhen({
                    $and: [{ $gte: ["$count", 10] }, { $lt: ["$count", 15] }],
                  }),
                  achieved: sumWhen({ $gte: ["$count", 15] }),
                },
              },
            ],
          },
        },
      ]),
      status === "completed"
        ? this.aggregate<{ count: number; value: number; cookies: number }>(
            "purchases",
            [
              {
                $match: {
                  ...eligible,
                  ...filters,
                  purchasedAt: { $gte: businessMidnight(priorDay), $lt: start },
                },
              },
              {
                $group: {
                  _id: null,
                  count: { $sum: 1 },
                  value: { $sum: "$totalMinorUnits" },
                  cookies: sumWhen(includesCookie),
                },
              },
            ],
          )
        : [],
    ]);
    const activity = purchaseRows[0];
    const total = activity?.totals[0];
    const customers = activity?.customers[0];
    const profile = profiles[0];
    const rec = recommendations[0];
    const review = status === "completed" ? feedbackRows[0] : undefined;
    const ratingCount = review?.total[0]?.count ?? 0;
    const ratingShare = (group: number[]) =>
      rate(
        (review?.distribution ?? [])
          .filter((row) => group.includes(row._id))
          .reduce((sum, row) => sum + row.count, 0),
        ratingCount,
      );
    const events = notification[0]?.counts ?? [];
    const generated = countOf(events, "generated");
    const prior = baseline[0];
    const milestone = history[0]?.milestone[0];
    const certificateCounts = certificates[0]?.counts ?? [];
    const change = (current: number, previous: number | undefined) =>
      previous ? (current - previous) / previous : null;
    const stages = funnel[0] ?? {
      coffee: 0,
      eligible: 0,
      viewed: 0,
      interacted: 0,
      converted: 0,
      repeat: 0,
      viewThrough: 0,
    };
    return {
      period: { from: fromDay, through: endDay, timezone: zone },
      filters: query,
      executive: {
        registered: profile?.count ?? 0,
        active: customers?.active ?? 0,
        eligibleTransactions: total?.count ?? 0,
        recordedValueMinor: total?.value ?? 0,
        cookieTransactions: total?.cookies ?? 0,
        cookieTrialRate: rate(customers?.trial ?? 0, customers?.active ?? 0),
        cookieRepeatRate: rate(customers?.repeat ?? 0, customers?.trial ?? 0),
        recommendationClickRate: query.branchId
          ? null
          : rate(rec?.clicks ?? 0, rec?.viewed ?? 0),
        recommendationConversionRate:
          query.branchId || status !== "completed"
            ? null
            : rate(rec?.matureAttributed ?? 0, rec?.mature ?? 0),
        averageRating: review?.total[0]?.average ?? null,
        activeCertificates: countOf(certificateCounts, "issued"),
      },
      comparison: {
        from: priorDay,
        through: priorThrough,
        eligibleTransactions: change(total?.count ?? 0, prior?.count),
        recordedValueMinor: change(total?.value ?? 0, prior?.value),
        cookieTransactions: change(total?.cookies ?? 0, prior?.cookies),
      },
      purchases: {
        trend: activity?.trend ?? [],
        hours: activity?.hours ?? [],
        products: activity?.products ?? [],
        branches: (activity?.branches ?? []).map((row) => ({
          ...row,
          firstCookies: countOf(history[0]?.firstByBranch ?? [], row._id),
        })),
        pairs: activity?.pairs ?? [],
      },
      funnel: stages,
      recommendations: rec ?? null,
      feedback: {
        ...review,
        positiveRate: ratingShare([4, 5]),
        neutralRate: ratingShare([3]),
        negativeRate: ratingShare([1, 2]),
        opportunities: total?.opportunities ?? 0,
        responseRate: rate(
          review?.total[0]?.count ?? 0,
          total?.opportunities ?? 0,
        ),
      },
      notifications: {
        generated,
        presented: countOf(events, "presented"),
        opened: countOf(events, "opened"),
        cta: countOf(events, "cta"),
        openRate: rate(countOf(events, "opened"), generated),
        ctaRate: rate(countOf(events, "cta"), generated),
        nearbyPreferenceRate: rate(
          profile?.reminders ?? 0,
          profile?.count ?? 0,
        ),
        promotionalPreferenceRate: rate(
          profile?.promotion ?? 0,
          profile?.count ?? 0,
        ),
        branches: notification[0]?.branches ?? [],
        templates: notification[0]?.personalized ?? [],
      },
      certificates: {
        counts: certificateCounts,
        trend: certificates[0]?.trend ?? [],
        historicallyIssued: certificateCounts.reduce(
          (sum, row) => sum + row.count,
          0,
        ),
        approaching: milestone?.approaching ?? 0,
        achieved: milestone?.achieved ?? 0,
        eligibleCustomers: milestone?.customers ?? 0,
        completionRate: rate(
          milestone?.achieved ?? 0,
          milestone?.customers ?? 0,
        ),
      },
      insights: (activity?.branches ?? [])
        .filter((row) => row.count >= 20 && row.cookie / row.count < 0.25)
        .map((row) => ({
          branchId: row._id,
          sample: row.count,
          attachment: row.cookie / row.count,
          period: { from: fromDay, through: endDay },
        })),
    };
  }

  private funnel(match: Record<string, unknown>, end: Date) {
    return this.aggregate<{
      coffee: number;
      eligible: number;
      viewed: number;
      interacted: number;
      converted: number;
      repeat: number;
      viewThrough: number;
    }>("purchases", [
      { $match: match },
      { $match: { $expr: includesDrink } },
      { $group: { _id: "$customerId", entry: { $min: "$purchasedAt" } } },
      {
        $lookup: {
          from: "purchases",
          localField: "_id",
          foreignField: "customerId",
          pipeline: [
            {
              $match: {
                ...eligible,
                "items.category": "cookie",
                purchasedAt: { $lt: end },
              },
            },
            { $sort: order },
            { $limit: 2 },
            { $project: { purchasedAt: 1, branchId: 1 } },
          ],
          as: "cookies",
        },
      },
      {
        $set: {
          first: { $arrayElemAt: ["$cookies", 0] },
          later: { $size: "$cookies" },
        },
      },
      { $set: { cutoff: { $ifNull: ["$first.purchasedAt", end] } } },
      {
        $lookup: {
          from: "recommendations",
          localField: "_id",
          foreignField: "customerId",
          let: { entry: "$entry", cutoff: "$cutoff", first: "$first._id" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $gte: ["$generatedAt", "$$entry"] },
                    { $lt: ["$generatedAt", "$$cutoff"] },
                  ],
                },
                segment: "coffee-only",
              },
            },
            {
              $lookup: {
                from: "recommendation_events",
                localField: "id",
                foreignField: "recommendationId",
                let: { generated: "$generatedAt" },
                pipeline: [
                  {
                    $match: {
                      type: "impression",
                      $expr: {
                        $and: [
                          { $gte: ["$at", "$$generated"] },
                          { $lt: ["$at", "$$cutoff"] },
                        ],
                      },
                    },
                  },
                  { $sort: { at: 1 } },
                  { $limit: 1 },
                ],
                as: "views",
              },
            },
            { $set: { seenAt: { $arrayElemAt: ["$views.at", 0] } } },
            {
              $lookup: {
                from: "recommendation_events",
                localField: "id",
                foreignField: "recommendationId",
                let: { impression: "$seenAt" },
                pipeline: [
                  {
                    $match: {
                      type: { $in: ["clicked", "saved", "offer-viewed"] },
                      $expr: {
                        $and: [
                          { $gte: ["$at", { $ifNull: ["$$impression", end] }] },
                          { $lt: ["$at", "$$cutoff"] },
                        ],
                      },
                    },
                  },
                  { $limit: 1 },
                ],
                as: "actions",
              },
            },
            {
              $lookup: {
                from: "purchase_attributions",
                localField: "id",
                foreignField: "recommendationId",
                pipeline: [
                  {
                    $match: {
                      firstCookie: true,
                      $expr: { $eq: ["$purchaseId", "$$first"] },
                    },
                  },
                ],
                as: "conversions",
              },
            },
            {
              $project: {
                viewed: { $gt: [{ $size: "$views" }, 0] },
                interacted: { $gt: [{ $size: "$actions" }, 0] },
                click: { $in: ["click-through", "$conversions.kind"] },
                view: { $in: ["view-through", "$conversions.kind"] },
              },
            },
          ],
          as: "trial",
        },
      },
      {
        $set: {
          eligible: { $gt: [{ $size: "$trial" }, 0] },
          viewed: { $in: [true, "$trial.viewed"] },
          interacted: { $in: [true, "$trial.interacted"] },
          converted: {
            $anyElementTrue: [
              {
                $map: {
                  input: "$trial",
                  as: "row",
                  in: { $and: ["$$row.interacted", "$$row.click"] },
                },
              },
            ],
          },
          viewThrough: { $in: [true, "$trial.view"] },
        },
      },
      {
        $group: {
          _id: null,
          coffee: { $sum: 1 },
          eligible: sumWhen("$eligible"),
          viewed: sumWhen("$viewed"),
          interacted: sumWhen("$interacted"),
          converted: sumWhen("$converted"),
          viewThrough: sumWhen("$viewThrough"),
          repeat: sumWhen({ $and: ["$converted", { $gt: ["$later", 1] }] }),
        },
      },
    ]);
  }
}

function countByPair() {
  return {
    $group: {
      _id: { drink: "$drinks.productId", cookie: "$cookies.productId" },
      count: { $sum: 1 },
    },
  };
}
function sumWhen(test: unknown) {
  return { $sum: { $cond: [test, 1, 0] } };
}
function eventCount(type: string) {
  return sumWhen({ $in: [type, "$eventTypes"] });
}
function linkCount(field: string, value: string | boolean) {
  return {
    $sum: {
      $size: {
        $filter: {
          input: "$links",
          as: "link",
          cond: { $eq: [`$$link.${field}`, value] },
        },
      },
    },
  };
}
function ratingBy(field: string) {
  return {
    $group: { _id: field, average: { $avg: "$rating" }, count: { $sum: 1 } },
  };
}

@ApiTags("Administrative analytics")
@Authenticated("admin")
@Throttle({ default: { ttl: 60_000, limit: 24 } })
@Controller("admin/analytics")
class AnalyticsController {
  constructor(private readonly service: AnalyticsService) {}
  @Get() overview(@Query() query: AnalyticsQuery) {
    return this.service.overview(query);
  }
  @Get("report")
  async report(@Query() query: AnalyticsQuery, @Res() res: Response) {
    const result = await this.service.overview(query);
    const rows: unknown[][] = [
      [
        "period_from",
        "period_through",
        "section",
        "dimension",
        "metric",
        "value",
      ],
    ];
    for (const [key, value] of Object.entries(result.filters)) {
      if (typeof value === "string")
        rows.push([
          result.period.from,
          result.period.through,
          "filter",
          "",
          key,
          value,
        ]);
    }
    const append = (section: string, dimension: string, values: object) => {
      for (const [metric, value] of Object.entries(values)) {
        if (metric !== "_id" && (typeof value === "number" || value === null))
          rows.push([
            result.period.from,
            result.period.through,
            section,
            dimension,
            metric,
            value,
          ]);
      }
    };
    append("executive", "", result.executive);
    append("funnel", "", result.funnel);
    append(
      "comparison",
      result.comparison.from + " to " + result.comparison.through,
      result.comparison,
    );
    append("recommendations", "", result.recommendations ?? {});
    append("feedback", "", result.feedback);
    if (result.feedback.total?.[0])
      append("feedback", "", result.feedback.total[0]);
    append("notifications", "", result.notifications);
    append("certificates", "", result.certificates);
    for (const [section, records] of Object.entries({
      purchase_trend: result.purchases.trend,
      purchase_hours: result.purchases.hours,
      products: result.purchases.products,
      branches: result.purchases.branches,
      feedback_distribution: result.feedback.distribution ?? [],
      feedback_products: result.feedback.products ?? [],
      feedback_branches: result.feedback.branches ?? [],
      feedback_improvements: result.feedback.improvement ?? [],
      notification_branches: result.notifications.branches,
      notification_templates: result.notifications.templates,
      certificate_status: result.certificates.counts,
      certificate_trend: result.certificates.trend,
    })) {
      for (const record of records) {
        const { _id, ...metrics } = record;
        append(section, String(_id), metrics);
      }
    }
    for (const pairing of result.purchases.pairs)
      append("pairings", pairing._id.drink + " + " + pairing._id.cookie, {
        count: pairing.count,
      });
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="atareeq-analytics.csv"',
    );
    res
      .type("text/csv")
      .send(rows.map((row) => row.map(csvValue).join(",")).join("\r\n"));
  }
}

@Module({
  imports: [AuthModule],
  providers: [AnalyticsService],
  controllers: [AnalyticsController],
})
export class AnalyticsModule {}
