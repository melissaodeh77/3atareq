import type { Certificate } from "../certificates/certificate";
import { certificateMetrics } from "../certificates/certificate";
import type { CustomerProfile } from "../customer/customer";
import { feedbackAnalytics } from "../feedback/analytics";
import type { FeedbackHistory } from "../feedback/domain";
import { emptyFeedback } from "../feedback/domain";
import { analyzeTaste } from "../feedback/taste";
import { analyzePurchases } from "../purchases/behavior";
import {
  businessDate,
  businessTimePeriod,
  daysBetween,
} from "../purchases/businessTime";
import {
  chronological,
  decodePurchase,
  isEligible,
  uniquePurchases,
} from "../purchases/purchase";
import type { Purchase } from "../purchases/purchase";
import { emptyHistory, segmentCustomer } from "../recommendations/engine";
import type { History } from "../recommendations/engine";
import { attributePurchases, metrics } from "../recommendations/tracking";
import { matchesDate, matchesPurchase, previousPeriod } from "./filters";
import type { ReportFilters } from "./filters";

type Attribution = ReturnType<typeof attributePurchases>[number];
export type DashboardInput = {
  profiles: readonly CustomerProfile[];
  purchases: readonly Purchase[];
  histories: Readonly<Record<string, History>>;
  feedback: Readonly<Record<string, FeedbackHistory>>;
  certificates: Readonly<Record<string, Certificate>>;
};
type LocalCohort = ReturnType<typeof customerRows>;

export function rate(numerator: number, denominator: number) {
  return denominator > 0 ? numerator / denominator : null;
}
function has(row: Purchase, category: "drink" | "cookie") {
  return row.items.some((item) => item.category === category);
}
function groupBy<T>(rows: readonly T[], key: (row: T) => string) {
  const buckets = new Map<string, T[]>();
  for (const row of rows) {
    const id = key(row);
    const group = buckets.get(id);
    if (group) group.push(row);
    else buckets.set(id, [row]);
  }
  return buckets;
}
function customerRows(
  input: DashboardInput,
  records: readonly Purchase[],
  eligible: readonly Purchase[],
  now: string,
) {
  const lifetime = groupBy(records, (row) => row.customerId);
  const scoped = groupBy(eligible, (row) => row.customerId);
  return input.profiles.map((profile) => {
    const behavior = analyzePurchases(
      lifetime.get(profile.id) ?? [],
      profile.id,
      now,
    );
    const selected = scoped.get(profile.id) ?? [];
    const history = input.histories[profile.id] ?? emptyHistory;
    return {
      profile,
      behavior,
      selected,
      history,
      certificate: input.certificates[profile.id],
      segment:
        behavior.latestPurchase &&
        daysBetween(behavior.latestPurchase.purchasedAt, now) >= 30
          ? "inactive"
          : segmentCustomer(
              {
                ...profile,
                settings: { ...profile.settings, recommendations: true },
              },
              behavior,
              now,
            ),
      attributions: attributePurchases(profile.id, behavior, history),
    };
  });
}

function recommendationRows(customers: LocalCohort, filters: ReportFilters) {
  const recommendations: History["recommendations"][number][] = [];
  const events: History["events"][number][] = [];
  const attributions: Attribution[] = [];
  for (const { history, selected, attributions: linked } of customers) {
    if ((filters.branch || filters.status) && !selected.length) continue;
    const recs = history.recommendations.filter(
      (row) =>
        matchesDate(row.generatedAt, filters) &&
        (!filters.product ||
          filters.product === row.cookie ||
          filters.product === row.drink),
    );
    const ids = new Set(recs.map((row) => row.id));
    const transactions = new Set(selected.map((row) => row.purchaseId));
    recommendations.push(...recs);
    events.push(
      ...history.events.filter(
        (row) => ids.has(row.recommendationId) && matchesDate(row.at, filters),
      ),
    );
    attributions.push(
      ...linked.filter(
        (row) =>
          ids.has(row.recommendationId) && transactions.has(row.purchaseId),
      ),
    );
  }
  const history = { recommendations, events, offer: null };
  const breakdown = (key: "type" | "segment" | "drink" | "cookie") =>
    [...groupBy(recommendations, (row) => row[key] ?? "general")].map(
      ([label, rows]) => {
        const ids = new Set(rows.map((row) => row.id));
        return {
          label,
          ...metrics(
            {
              recommendations: rows,
              events: events.filter((row) => ids.has(row.recommendationId)),
              offer: null,
            },
            attributions.filter((row) => ids.has(row.recommendationId)),
          ),
        };
      },
    );
  return {
    ...metrics(history, attributions),
    history,
    attributions,
    clickThrough: attributions.filter(({ kind }) => kind === "click-through")
      .length,
    viewThrough: attributions.filter(({ kind }) => kind === "view-through")
      .length,
    byType: breakdown("type"),
    bySegment: breakdown("segment"),
    byDrink: breakdown("drink"),
    byCookie: breakdown("cookie"),
    bySurface: [
      ...groupBy(
        events.filter(({ surface }) => surface !== "engine"),
        (row) => row.surface,
      ),
    ].map(([surface, rows]) => ({
      surface,
      impressions: rows.filter(({ type }) => type === "impression").length,
      clicks: rows.filter(({ type }) => type === "clicked").length,
    })),
  };
}

function funnelRows(
  customers: LocalCohort,
  recommendations: ReturnType<typeof recommendationRows>,
) {
  const counts: [number, number, number, number, number, number] = [
    0, 0, 0, 0, 0, 0,
  ];
  const trialRecs = new Set(
    recommendations.history.recommendations
      .filter((row) => row.type === "first-recorded-cookie-trial")
      .map((row) => row.id),
  );
  const byRecommendation = groupBy(
    recommendations.history.events,
    (event) => event.recommendationId,
  );
  const associated = groupBy(
    recommendations.attributions,
    (row) => row.customerId,
  );
  for (const row of customers) {
    if (!row.selected.some((purchase) => has(purchase, "drink"))) continue;
    counts[0]++;
    const ideas = row.history.recommendations.filter((rec) =>
      trialRecs.has(rec.id),
    );
    if (!ideas.length) continue;
    counts[1]++;
    const viewed = ideas.filter((rec) =>
      byRecommendation
        .get(rec.id)
        ?.some((event) => event.type === "impression"),
    );
    if (!viewed.length) continue;
    counts[2]++;
    const orderedClicks = new Set<string>();
    for (const rec of viewed) {
      const events = byRecommendation.get(rec.id) ?? [];
      const impressions = events.filter((event) => event.type === "impression");
      for (const click of events.filter((event) => event.type === "clicked")) {
        if (impressions.some((event) => event.at <= click.at))
          orderedClicks.add(click.id);
      }
    }
    if (!orderedClicks.size) continue;
    counts[3]++;
    const conversion = associated
      .get(row.profile.id)
      ?.find(
        (attr) =>
          attr.firstCookie &&
          orderedClicks.has(attr.eventId) &&
          trialRecs.has(attr.recommendationId),
      );
    if (!conversion) continue;
    counts[4]++;
    const first = row.behavior.firstCookiePurchase;
    if (
      first &&
      row.selected.some(
        (purchase) =>
          purchase.purchaseId !== first.purchaseId &&
          purchase.purchasedAt > first.purchasedAt &&
          has(purchase, "cookie"),
      )
    )
      counts[5]++;
  }
  return counts.map((value, i) => ({
    count: value,
    rate: i ? rate(value, counts[i - 1] ?? 0) : null,
    drop: i ? (counts[i - 1] ?? value) - value : 0,
  }));
}

function productRows(
  purchases: readonly Purchase[],
  feedback: ReturnType<typeof feedbackAnalytics>,
  attributions: readonly Attribution[],
) {
  const items = purchases.flatMap((purchase) =>
    purchase.items.map((item) => ({ item, purchase })),
  );
  return [...groupBy(items, (row) => row.item.productId)]
    .map(([id, entries]) => {
      const first = entries[0]!;
      const buying = groupBy(entries, (row) => row.purchase.customerId);
      const repeats = [...buying.values()].filter(
        (rows) =>
          new Set(rows.map(({ purchase }) => purchase.purchaseId)).size >= 2,
      );
      const sales = new Set(entries.map(({ purchase }) => purchase.purchaseId));
      const reviews = feedback.products.find((row) => row.productId === id);
      return {
        id,
        name: first.item.productNameSnapshot,
        category: first.item.category,
        quantity: entries.reduce((sum, { item }) => sum + item.quantity, 0),
        recordedValue: entries.reduce(
          (sum, { item }) => sum + item.lineTotalMinorUnits,
          0,
        ),
        customers: buying.size,
        transactions: sales.size,
        repeatCustomers: repeats.length,
        repeatRate: rate(repeats.length, buying.size),
        rating: reviews?.average ?? null,
        ratings: reviews?.count ?? 0,
        associated: attributions.filter((row) => sales.has(row.purchaseId))
          .length,
      };
    })
    .sort((a, b) => b.quantity - a.quantity || a.id.localeCompare(b.id, "en"));
}

function pairingRows(purchases: readonly Purchase[]) {
  const drinks = new Map<string, { transactions: number; attached: number }>();
  const pairs = new Map<
    string,
    { drink: string; cookie: string; count: number; customers: Set<string> }
  >();
  for (const row of purchases) {
    const drinkIds = new Set(
      row.items
        .filter(({ category }) => category === "drink")
        .map(({ productId }) => productId),
    );
    const cookies = new Set(
      row.items
        .filter(({ category }) => category === "cookie")
        .map(({ productId }) => productId),
    );
    for (const drink of drinkIds) {
      const totals = drinks.get(drink) ?? { transactions: 0, attached: 0 };
      totals.transactions++;
      if (cookies.size) totals.attached++;
      drinks.set(drink, totals);
      for (const cookie of cookies) {
        const key = drink + "/" + cookie;
        const pair = pairs.get(key) ?? {
          drink,
          cookie,
          count: 0,
          customers: new Set<string>(),
        };
        pair.count++;
        pair.customers.add(row.customerId);
        pairs.set(key, pair);
      }
    }
  }
  return {
    drinks: [...drinks]
      .map(([id, counts]) => ({
        id,
        ...counts,
        rate: rate(counts.attached, counts.transactions),
      }))
      .sort((a, b) => b.transactions - a.transactions),
    combos: [...pairs.values()]
      .map((row) => ({ ...row, customers: row.customers.size }))
      .sort((a, b) => b.count - a.count),
  };
}

export function selectDashboard(
  input: DashboardInput,
  filters: ReportFilters,
  now: string,
) {
  const owners = new Set(input.profiles.map(({ id }) => id));
  const records = uniquePurchases(
    input.purchases.flatMap((purchase) => {
      const row = decodePurchase(purchase, now);
      return row && owners.has(row.customerId) ? [row] : [];
    }),
  );
  const filtered = records.filter((row) => matchesPurchase(row, filters));
  const eligible = filtered.filter(isEligible);
  const customers = customerRows(input, records, eligible, now);
  const eligibleCoffee = eligible.filter((row) => has(row, "drink"));
  const cookiePurchases = eligible.filter((row) => has(row, "cookie"));
  const firstCookies = new Set(
    customers.flatMap(({ behavior }) =>
      behavior.firstCookiePurchase
        ? [behavior.firstCookiePurchase.purchaseId]
        : [],
    ),
  );
  const coffeeCustomers = new Set(
    eligibleCoffee.map(({ customerId }) => customerId),
  );
  const cookieCustomers = groupBy(
    cookiePurchases,
    ({ customerId }) => customerId,
  );
  const adoptedCoffee = [...coffeeCustomers].filter((id) =>
    cookieCustomers.has(id),
  );
  const repeat = [...cookieCustomers.values()].filter(
    (rows) => rows.length >= 2,
  );
  const repeatDays = repeat.flatMap((rows) => {
    const [first, second] = [...rows].sort(chronological);
    return first && second
      ? [
          (Date.parse(second.purchasedAt) - Date.parse(first.purchasedAt)) /
            86_400_000,
        ]
      : [];
  });
  const recommendation = recommendationRows(customers, filters);
  const feedback = feedbackAnalytics(
    records,
    input.feedback,
    now,
    undefined,
    (purchase) => matchesPurchase(purchase, filters),
  );
  const certs = Object.values(input.certificates).filter(({ customerId }) =>
    owners.has(customerId),
  );
  const certificates = {
    ...certificateMetrics(certs),
    records: certs,
    approaching: customers.filter(
      ({ behavior }) => behavior.count >= 12 && behavior.count < 15,
    ).length,
    waiting: customers.filter(
      ({ behavior, certificate }) =>
        behavior.certificate.achieved && certificate?.status !== "issued",
    ).length,
    milestones: [5, 10, 15].map((count) => ({
      count,
      customers: customers.filter(({ behavior }) => behavior.count >= count)
        .length,
    })),
    trend: [
      ...groupBy(
        certs.filter(({ issuedAt }) => matchesDate(issuedAt, filters)),
        ({ issuedAt }) => businessDate(issuedAt),
      ),
    ]
      .map(([day, rows]) => ({ day, count: rows.length }))
      .sort((a, b) => a.day.localeCompare(b.day)),
  };
  const branches = [...groupBy(eligible, (row) => row.branchId)].map(
    ([id, rows]) => {
      const drinks = rows.filter((row) => has(row, "drink"));
      const cookies = rows.filter((row) => has(row, "cookie"));
      const satisfaction = feedback.branches.find((row) => row.branchId === id);
      const repeated = [
        ...groupBy(cookies, (row) => row.customerId).values(),
      ].filter((list) => list.length >= 2).length;
      return {
        id,
        count: rows.length,
        recordedValue: rows.reduce((sum, row) => sum + row.totalMinorUnits, 0),
        customers: new Set(rows.map(({ customerId }) => customerId)).size,
        drinks: drinks.length,
        cookies: cookies.length,
        attachment: rate(
          drinks.filter((row) => has(row, "cookie")).length,
          drinks.length,
        ),
        first: cookies.filter(({ purchaseId }) => firstCookies.has(purchaseId))
          .length,
        repeated,
        cookieProducts: productRows(cookies, feedback, []).filter(
          ({ category }) => category === "cookie",
        ),
        rating: satisfaction?.average ?? null,
        ratings: satisfaction?.count ?? 0,
      };
    },
  );
  const previous = previousPeriod(filters);
  const comparison = previous
    ? records.filter((row) => isEligible(row) && matchesPurchase(row, previous))
    : [];
  const active = customers.filter(({ selected }) => selected.length > 0);
  const pairing = pairingRows(eligible);
  return {
    filters,
    customers,
    filtered,
    eligible,
    recommendation,
    feedback,
    certificates,
    branches,
    pairing,
    funnel: funnelRows(customers, recommendation),
    registered: customers.length,
    active: active.length,
    value: eligible.reduce((sum, row) => sum + row.totalMinorUnits, 0),
    coffee: eligibleCoffee.length,
    cookies: cookiePurchases.length,
    firstCookies: cookiePurchases.filter(({ purchaseId }) =>
      firstCookies.has(purchaseId),
    ).length,
    trialRate: rate(adoptedCoffee.length, coffeeCustomers.size),
    repeatRate: rate(repeat.length, cookieCustomers.size),
    averageDaysToRepeat: rate(
      repeatDays.reduce((total, value) => total + value, 0),
      repeatDays.length,
    ),
    repeatCookieCustomers: repeat.length,
    repeatCustomerRate: rate(
      active.filter(({ selected }) => selected.length >= 2).length,
      active.length,
    ),
    optIn: rate(
      customers.filter(({ profile }) => profile.settings.recommendations)
        .length,
      customers.length,
    ),
    locationPreference: rate(
      customers.filter(({ profile }) => profile.settings.locationReminders)
        .length,
      customers.length,
    ),
    promotionPreference: rate(
      customers.filter(({ profile }) => profile.settings.promotions).length,
      customers.length,
    ),
    products: productRows(eligible, feedback, recommendation.attributions),
    timeline: [
      ...groupBy(eligible, ({ purchasedAt }) => businessDate(purchasedAt)),
    ]
      .map(([day, rows]) => ({
        day,
        total: rows.length,
        cookies: rows.filter((row) => has(row, "cookie")).length,
      }))
      .sort((a, b) => a.day.localeCompare(b.day)),
    times: [
      ...groupBy(eligible, ({ purchasedAt }) =>
        businessTimePeriod(purchasedAt),
      ),
    ].map(([key, rows]) => ({ key, count: rows.length })),
    segments: [...groupBy(customers, (row) => row.segment)].map(
      ([key, rows]) => ({ key, count: rows.length }),
    ),
    comparison: comparison.length
      ? {
          count: comparison.length,
          value: comparison.reduce((sum, row) => sum + row.totalMinorUnits, 0),
        }
      : null,
  };
}
export type Dashboard = ReturnType<typeof selectDashboard>;

export function customerTaste(
  row: Dashboard["customers"][number],
  feedback: FeedbackHistory | undefined,
  now: string,
) {
  return analyzeTaste(
    row.profile,
    row.behavior,
    feedback ?? emptyFeedback,
    now,
  );
}
