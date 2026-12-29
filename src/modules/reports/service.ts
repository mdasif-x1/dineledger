import { formatCsvRow } from "@/lib/csv";
import {
  addDaysToBusinessDate,
  getBusinessDate,
  getIstHour,
  getMomComparisonRanges,
} from "@/lib/time";
import {
  aggregatePaidBillsTotal,
  listAllPaidBillsForCustomer,
  listPaidBillsByBusinessDateRange,
} from "@/modules/billing";
import {
  countCustomersStats,
  findCustomerById,
  listCustomersPaginated,
} from "@/modules/customers";
import {
  aggregateRewardStats,
  getCustomerLoyaltySnapshot,
  listActiveEnrollmentsByCustomerIds,
} from "@/modules/loyalty";
import { listActiveItemsWithCreatedAt } from "@/modules/menu";
import { writeAuditLog } from "@/platform/audit";
import { getAuthStateByUserId } from "@/platform/authState";
import { AppError } from "@/platform/errors";

// Strictly read-only analytics module (TRD §3): writes ONLY audit entries for CSV exports.

function istDateToStartUtc(businessDate: string): Date {
  return new Date(`${businessDate}T00:00:00+05:30`);
}

function istDateToEndUtc(businessDate: string): Date {
  return new Date(`${businessDate}T23:59:59.999+05:30`);
}

function safePct(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Math.round((part / whole) * 1000) / 10; // 1 decimal place
}

export async function getTodayReport(restaurantId: string, now: Date = new Date()) {
  const today = getBusinessDate(now);
  const agg = await aggregatePaidBillsTotal(restaurantId, today, today);
  return {
    businessDate: today,
    billsCount: agg.billsCount,
    totalPaise: agg.totalPaise,
    discountPaise: agg.discountPaise,
    salesNotProfitNote: true,
  };
}

export async function getOwnerSummaryReport(
  restaurantId: string,
  range: { from: string; to: string },
  now: Date = new Date(),
) {
  const today = getBusinessDate(now);
  const weekFrom = addDaysToBusinessDate(today, -6);
  const mom = getMomComparisonRanges(now);
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 86_400_000);

  const [todayAgg, weekAgg, rangeAgg, mtdAgg, prevMtdAgg, custStats, rewardStats] =
    await Promise.all([
      aggregatePaidBillsTotal(restaurantId, today, today),
      aggregatePaidBillsTotal(restaurantId, weekFrom, today),
      aggregatePaidBillsTotal(restaurantId, range.from, range.to),
      aggregatePaidBillsTotal(restaurantId, mom.current.from, mom.current.to),
      aggregatePaidBillsTotal(restaurantId, mom.previous.from, mom.previous.to),
      countCustomersStats(restaurantId, thirtyDaysAgo),
      aggregateRewardStats(
        restaurantId,
        istDateToStartUtc(range.from),
        istDateToEndUtc(range.to),
        now,
      ),
    ]);

  const momDeltaPct =
    prevMtdAgg.totalPaise > 0
      ? Math.round(((mtdAgg.totalPaise - prevMtdAgg.totalPaise) / prevMtdAgg.totalPaise) * 1000) / 10
      : null;

  return {
    range,
    today: { billsCount: todayAgg.billsCount, totalPaise: todayAgg.totalPaise },
    week: { billsCount: weekAgg.billsCount, totalPaise: weekAgg.totalPaise },
    month: {
      currentRange: mom.current,
      previousRange: mom.previous,
      billsCount: mtdAgg.billsCount,
      totalPaise: mtdAgg.totalPaise,
      prevTotalPaise: prevMtdAgg.totalPaise,
      momDeltaPct,
    },
    selectedRange: {
      billsCount: rangeAgg.billsCount,
      subtotalPaise: rangeAgg.subtotalPaise,
      discountPaise: rangeAgg.discountPaise,
      totalPaise: rangeAgg.totalPaise,
      avgBillPaise:
        rangeAgg.billsCount > 0 ? Math.round(rangeAgg.totalPaise / rangeAgg.billsCount) : 0,
    },
    // Pilot KPIs (PRD §7)
    pilotKpis: {
      phoneCapturePct: safePct(rangeAgg.withPhoneCount, rangeAgg.billsCount),
      billsWithPhone: rangeAgg.withPhoneCount,
      totalCustomers: custStats.total,
      returning30dCount: custStats.returning30d,
      returning30dPct: safePct(custStats.returning30d, custStats.total),
      rewardsRedeemed: rewardStats.redeemed,
      totalDiscountPaise: rangeAgg.discountPaise,
    },
    salesNotProfitNote: true,
  };
}

export async function getSalesBreakdownReport(
  restaurantId: string,
  range: { from: string; to: string },
) {
  const bills = await listPaidBillsByBusinessDateRange(restaurantId, range.from, range.to);
  const byDay = new Map<
    string,
    { businessDate: string; billsCount: number; subtotalPaise: number; discountPaise: number; totalPaise: number }
  >();
  const byHour = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    billsCount: 0,
    totalPaise: 0,
  }));

  for (const bill of bills) {
    const dayKey = bill.businessDate ?? getBusinessDate(bill.paidAt ?? bill.createdAt);
    const existing = byDay.get(dayKey) ?? {
      businessDate: dayKey,
      billsCount: 0,
      subtotalPaise: 0,
      discountPaise: 0,
      totalPaise: 0,
    };
    existing.billsCount += 1;
    existing.subtotalPaise += bill.subtotalPaise;
    existing.discountPaise += bill.discountPaise;
    existing.totalPaise += bill.totalPaise;
    byDay.set(dayKey, existing);

    if (bill.paidAt) {
      const hour = getIstHour(bill.paidAt);
      const bucket = byHour[hour];
      if (bucket) {
        bucket.billsCount += 1;
        bucket.totalPaise += bill.totalPaise;
      }
    }
  }

  return {
    range,
    daily: [...byDay.values()].sort((a, b) => a.businessDate.localeCompare(b.businessDate)),
    busiestHours: byHour,
  };
}

export async function getItemPerformanceReport(
  restaurantId: string,
  range: { from: string; to: string },
  now: Date = new Date(),
) {
  const [bills, activeItems] = await Promise.all([
    listPaidBillsByBusinessDateRange(restaurantId, range.from, range.to),
    listActiveItemsWithCreatedAt(restaurantId),
  ]);

  const soldMap = new Map<string, { itemId: string; name: string; qty: number; revenuePaise: number }>();
  for (const bill of bills) {
    for (const line of bill.items) {
      const cur = soldMap.get(line.itemId) ?? {
        itemId: line.itemId,
        name: line.name,
        qty: 0,
        revenuePaise: 0,
      };
      cur.qty += line.qty;
      cur.revenuePaise += line.unitPaise * line.qty;
      soldMap.set(line.itemId, cur);
    }
  }

  const bestSellers = [...soldMap.values()]
    .sort((a, b) => b.qty - a.qty || b.revenuePaise - a.revenuePaise)
    .slice(0, 15);

  const sevenDaysAgoMs = now.getTime() - 7 * 86_400_000;
  const established: Array<{ itemId: string; name: string; qty: number; revenuePaise: number }> = [];
  const newItems: Array<{ itemId: string; name: string; qty: number; revenuePaise: number }> = [];

  for (const item of activeItems) {
    const sold = soldMap.get(item.id);
    const entry = {
      itemId: item.id,
      name: item.name,
      qty: sold?.qty ?? 0,
      revenuePaise: sold?.revenuePaise ?? 0,
    };
    if (item.createdAt.getTime() > sevenDaysAgoMs) {
      newItems.push(entry);
    } else {
      established.push(entry);
    }
  }

  // Worst sellers exclude archived items and separate newly added active items (<7 days).
  const worstSellers = established
    .sort((a, b) => a.qty - b.qty || a.revenuePaise - b.revenuePaise || a.name.localeCompare(b.name))
    .slice(0, 15);

  return { range, bestSellers, worstSellers, newItemsUnder7Days: newItems };
}

export async function getRewardsReport(
  restaurantId: string,
  range: { from: string; to: string },
  now: Date = new Date(),
) {
  const stats = await aggregateRewardStats(
    restaurantId,
    istDateToStartUtc(range.from),
    istDateToEndUtc(range.to),
    now,
  );
  return {
    range,
    ...stats,
    redemptionRatePct: safePct(stats.redeemed, stats.unlocked),
  };
}

export async function getOwnerCustomersList(
  restaurantId: string,
  options: {
    search?: string;
    inactiveDays?: number;
    cursor?: string;
    limit?: number;
  },
  now: Date = new Date(),
) {
  const inactiveBefore = options.inactiveDays
    ? new Date(now.getTime() - options.inactiveDays * 86_400_000)
    : undefined;

  const page = await listCustomersPaginated(restaurantId, {
    search: options.search,
    inactiveBefore,
    cursor: options.cursor,
    limit: options.limit,
  });

  const enrollments = await listActiveEnrollmentsByCustomerIds(
    restaurantId,
    page.items.map((c) => c.id),
  );

  return {
    items: page.items.map((c) => {
      const enr = enrollments.get(c.id);
      const validEnr = enr && enr.expiresAt.getTime() > now.getTime() ? enr : null;
      return {
        id: c.id,
        name: c.name,
        phone: c.phone,
        hasLogin: Boolean(c.authUserId),
        paidCount: c.paidCount,
        spendPaise: c.spendPaise,
        lastPaidAt: c.lastPaidAt ? c.lastPaidAt.toISOString() : null,
        progress: validEnr
          ? {
              visitsCompleted: validEnr.visits.length,
              visitsRequired: validEnr.rules.visitsRequired,
              expiresAt: validEnr.expiresAt.toISOString(),
            }
          : null,
      };
    }),
    nextCursor: page.nextCursor,
  };
}

export async function getOwnerCustomerProfile(restaurantId: string, customerId: string) {
  const customer = await findCustomerById(restaurantId, customerId);
  if (!customer) throw new AppError("NOT_FOUND", "Customer not found.");

  const [loyalty, bills, authState] = await Promise.all([
    getCustomerLoyaltySnapshot(restaurantId, customer.id),
    listAllPaidBillsForCustomer(restaurantId, customer.id),
    customer.authUserId ? getAuthStateByUserId(customer.authUserId) : Promise.resolve(null),
  ]);

  // PRD §4.6: top 3 items by quantity; ties go to the most recent paidAt!
  const itemStats = new Map<
    string,
    { itemId: string; name: string; qty: number; lastPaidMs: number }
  >();
  for (const bill of bills) {
    const billMs = (bill.paidAt ?? bill.createdAt).getTime();
    for (const line of bill.items) {
      const existing = itemStats.get(line.itemId) ?? {
        itemId: line.itemId,
        name: line.name,
        qty: 0,
        lastPaidMs: 0,
      };
      existing.qty += line.qty;
      if (billMs > existing.lastPaidMs) existing.lastPaidMs = billMs;
      itemStats.set(line.itemId, existing);
    }
  }

  const topItems = [...itemStats.values()]
    .sort((a, b) => b.qty - a.qty || b.lastPaidMs - a.lastPaidMs)
    .slice(0, 3)
    .map(({ itemId, name, qty, lastPaidMs }) => ({
      itemId,
      name,
      qty,
      lastOrderedAt: new Date(lastPaidMs).toISOString(),
    }));

  const locked = Boolean(
    authState?.lockedUntil && new Date(authState.lockedUntil).getTime() > Date.now(),
  );

  return {
    customer: {
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      hasLogin: Boolean(customer.authUserId),
      locked,
      paidCount: customer.paidCount,
      spendPaise: customer.spendPaise,
      lastPaidAt: customer.lastPaidAt ? customer.lastPaidAt.toISOString() : null,
      lastStampedAt: customer.lastStampedAt ? customer.lastStampedAt.toISOString() : null,
    },
    loyalty,
    topItems,
    recentBills: bills.slice(0, 20).map((b) => ({
      id: b.id,
      number: b.number,
      businessDate: b.businessDate,
      paidAt: b.paidAt ? b.paidAt.toISOString() : null,
      subtotalPaise: b.subtotalPaise,
      discountPaise: b.discountPaise,
      totalPaise: b.totalPaise,
      itemCount: b.items.reduce((s, i) => s + i.qty, 0),
    })),
  };
}

export async function createCsvExportStream(params: {
  kind: "bills" | "daily" | "customers";
  restaurantId: string;
  range: { from: string; to: string };
  actorId: string;
  requestId: string;
}): Promise<{ filename: string; stream: ReadableStream<Uint8Array> }> {
  await writeAuditLog({
    restaurantId: params.restaurantId,
    actorId: params.actorId,
    role: "owner",
    action: "DATA_EXPORTED",
    after: { kind: params.kind, from: params.range.from, to: params.range.to },
    requestId: params.requestId,
  });

  const encoder = new TextEncoder();

  if (params.kind === "bills") {
    const bills = await listPaidBillsByBusinessDateRange(
      params.restaurantId,
      params.range.from,
      params.range.to,
    );
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            formatCsvRow([
              "bill_number",
              "business_date",
              "paid_at_utc",
              "table_label",
              "subtotal_inr",
              "discount_inr",
              "total_inr",
              "has_customer",
              "items_summary",
            ]),
          ),
        );
        for (const b of bills) {
          const itemsSummary = b.items.map((i) => `${i.name} x${i.qty}`).join("; ");
          controller.enqueue(
            encoder.encode(
              formatCsvRow([
                b.number,
                b.businessDate ?? "",
                b.paidAt ? b.paidAt.toISOString() : "",
                b.tableLabel ?? "",
                (b.subtotalPaise / 100).toFixed(2),
                (b.discountPaise / 100).toFixed(2),
                (b.totalPaise / 100).toFixed(2),
                b.customerId ? "yes" : "no",
                itemsSummary,
              ]),
            ),
          );
        }
        controller.close();
      },
    });
    return {
      filename: `bills-${params.range.from}-to-${params.range.to}.csv`,
      stream,
    };
  }

  if (params.kind === "daily") {
    const sales = await getSalesBreakdownReport(params.restaurantId, params.range);
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            formatCsvRow([
              "business_date",
              "bills_count",
              "subtotal_inr",
              "discount_inr",
              "total_inr",
            ]),
          ),
        );
        for (const d of sales.daily) {
          controller.enqueue(
            encoder.encode(
              formatCsvRow([
                d.businessDate,
                d.billsCount,
                (d.subtotalPaise / 100).toFixed(2),
                (d.discountPaise / 100).toFixed(2),
                (d.totalPaise / 100).toFixed(2),
              ]),
            ),
          );
        }
        controller.close();
      },
    });
    return {
      filename: `daily-sales-${params.range.from}-to-${params.range.to}.csv`,
      stream,
    };
  }

  // customers.csv — paginated streaming beyond 100 rows cleanly.
  const restaurantId = params.restaurantId;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      controller.enqueue(
        encoder.encode(
          formatCsvRow(["name", "phone", "visits", "total_spend_inr", "last_paid_utc", "has_login"]),
        ),
      );
      let cursor: string | undefined;
      while (true) {
        const page = await listCustomersPaginated(restaurantId, { cursor, limit: 100 });
        for (const c of page.items) {
          controller.enqueue(
            encoder.encode(
              formatCsvRow([
                c.name,
                c.phone,
                c.paidCount,
                (c.spendPaise / 100).toFixed(2),
                c.lastPaidAt ? c.lastPaidAt.toISOString() : "",
                c.authUserId ? "yes" : "no",
              ]),
            ),
          );
        }
        if (!page.nextCursor) break;
        cursor = page.nextCursor;
      }
      controller.close();
    },
  });
  return { filename: `customers-${getBusinessDate()}.csv`, stream };
}
