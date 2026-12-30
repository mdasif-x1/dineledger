// Declarative route registry (TRD §4): every /api/v1 route handler must be
// registered here along with its access model and isolation/role test file.

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
export type AppRole = "customer" | "staff" | "owner" | "platform_admin";
export type RouteAccess = "public" | "tenant" | "platform";

export interface RouteRegistryEntry {
  method: HttpMethod;
  /** Route path relative to /api/v1, e.g. "/menu" or "/bills/[id]/pay". */
  path: string;
  access: RouteAccess;
  roles: readonly AppRole[];
  isolationTestFile: string;
}

export const ROUTE_REGISTRY: RouteRegistryEntry[] = [
  // T3: Auth, customer login/PIN, and staff management
  { method: "POST", path: "/auth/customer/login", access: "public", roles: [], isolationTestFile: "tests/integration/auth-security.test.ts" },
  { method: "POST", path: "/auth/customer/change-pin", access: "tenant", roles: ["customer"], isolationTestFile: "tests/integration/auth-security.test.ts" },
  { method: "POST", path: "/auth/staff/login", access: "public", roles: [], isolationTestFile: "tests/integration/auth-security.test.ts" },
  { method: "POST", path: "/auth/staff/change-password", access: "tenant", roles: ["staff", "owner"], isolationTestFile: "tests/integration/auth-security.test.ts" },
  { method: "POST", path: "/auth/logout", access: "tenant", roles: ["customer", "staff", "owner"], isolationTestFile: "tests/integration/auth-security.test.ts" },
  { method: "POST", path: "/customers/lookup", access: "tenant", roles: ["staff", "owner"], isolationTestFile: "tests/integration/auth-security.test.ts" },
  { method: "POST", path: "/customers/[id]/create-login", access: "tenant", roles: ["staff", "owner"], isolationTestFile: "tests/integration/auth-security.test.ts" },
  { method: "POST", path: "/customers/[id]/reset-pin", access: "tenant", roles: ["owner"], isolationTestFile: "tests/integration/auth-security.test.ts" },
  { method: "POST", path: "/customers/[id]/unlock", access: "tenant", roles: ["staff", "owner"], isolationTestFile: "tests/integration/auth-security.test.ts" },
  { method: "GET", path: "/staff", access: "tenant", roles: ["owner"], isolationTestFile: "tests/integration/auth-security.test.ts" },
  { method: "POST", path: "/staff", access: "tenant", roles: ["owner"], isolationTestFile: "tests/integration/auth-security.test.ts" },
  { method: "PATCH", path: "/staff/[id]", access: "tenant", roles: ["owner"], isolationTestFile: "tests/integration/auth-security.test.ts" },
  { method: "POST", path: "/staff/[id]/reset-password", access: "tenant", roles: ["owner"], isolationTestFile: "tests/integration/auth-security.test.ts" },
  // T3.5: Platform admin (PLATFORM_DOMAIN only)
  { method: "POST", path: "/admin/auth/login", access: "platform", roles: [], isolationTestFile: "tests/integration/platform-admin.test.ts" },
  { method: "GET", path: "/admin/restaurants", access: "platform", roles: ["platform_admin"], isolationTestFile: "tests/integration/platform-admin.test.ts" },
  { method: "POST", path: "/admin/restaurants", access: "platform", roles: ["platform_admin"], isolationTestFile: "tests/integration/platform-admin.test.ts" },
  { method: "PATCH", path: "/admin/restaurants/[id]", access: "platform", roles: ["platform_admin"], isolationTestFile: "tests/integration/platform-admin.test.ts" },
  { method: "POST", path: "/admin/restaurants/[id]/payments", access: "platform", roles: ["platform_admin"], isolationTestFile: "tests/integration/platform-admin.test.ts" },
  // T4: Menu, bulk entry, signed uploads, and site settings
  { method: "GET", path: "/menu", access: "public", roles: [], isolationTestFile: "tests/integration/menu-uploads.test.ts" },
  { method: "GET", path: "/menu/categories", access: "tenant", roles: ["owner"], isolationTestFile: "tests/integration/menu-uploads.test.ts" },
  { method: "POST", path: "/menu/categories", access: "tenant", roles: ["owner"], isolationTestFile: "tests/integration/menu-uploads.test.ts" },
  { method: "PATCH", path: "/menu/categories/[id]", access: "tenant", roles: ["owner"], isolationTestFile: "tests/integration/menu-uploads.test.ts" },
  { method: "GET", path: "/menu/items", access: "tenant", roles: ["staff", "owner"], isolationTestFile: "tests/integration/menu-uploads.test.ts" },
  { method: "POST", path: "/menu/items", access: "tenant", roles: ["owner"], isolationTestFile: "tests/integration/menu-uploads.test.ts" },
  { method: "PATCH", path: "/menu/items/[id]", access: "tenant", roles: ["owner"], isolationTestFile: "tests/integration/menu-uploads.test.ts" },
  { method: "POST", path: "/menu/items/bulk", access: "tenant", roles: ["owner"], isolationTestFile: "tests/integration/menu-uploads.test.ts" },
  { method: "POST", path: "/uploads/sign", access: "tenant", roles: ["owner"], isolationTestFile: "tests/integration/menu-uploads.test.ts" },
  { method: "POST", path: "/uploads/complete", access: "tenant", roles: ["owner"], isolationTestFile: "tests/integration/menu-uploads.test.ts" },
  { method: "PUT", path: "/settings/site", access: "tenant", roles: ["owner"], isolationTestFile: "tests/integration/menu-uploads.test.ts" },
  // T6: Billing
  { method: "GET", path: "/bills", access: "tenant", roles: ["staff", "owner"], isolationTestFile: "tests/integration/billing-loyalty.test.ts" },
  { method: "POST", path: "/bills", access: "tenant", roles: ["staff", "owner"], isolationTestFile: "tests/integration/billing-loyalty.test.ts" },
  { method: "PATCH", path: "/bills/[id]", access: "tenant", roles: ["staff", "owner"], isolationTestFile: "tests/integration/billing-loyalty.test.ts" },
  { method: "POST", path: "/bills/[id]/pay", access: "tenant", roles: ["staff", "owner"], isolationTestFile: "tests/integration/billing-loyalty.test.ts" },
  { method: "POST", path: "/bills/[id]/customer", access: "tenant", roles: ["staff", "owner"], isolationTestFile: "tests/integration/billing-loyalty.test.ts" },
  { method: "POST", path: "/bills/[id]/void", access: "tenant", roles: ["owner"], isolationTestFile: "tests/integration/billing-loyalty.test.ts" },
  // T7: Loyalty
  { method: "GET", path: "/settings/campaign", access: "tenant", roles: ["owner"], isolationTestFile: "tests/integration/billing-loyalty.test.ts" },
  { method: "PUT", path: "/settings/campaign", access: "tenant", roles: ["owner"], isolationTestFile: "tests/integration/billing-loyalty.test.ts" },
  { method: "GET", path: "/me/rewards", access: "tenant", roles: ["customer"], isolationTestFile: "tests/integration/billing-loyalty.test.ts" },
  { method: "GET", path: "/me/history", access: "tenant", roles: ["customer"], isolationTestFile: "tests/integration/billing-loyalty.test.ts" },
  // T8: Reports, customer profiles, audit, CSV exports
  { method: "GET", path: "/reports/today", access: "tenant", roles: ["staff", "owner"], isolationTestFile: "tests/integration/reports-exports.test.ts" },
  { method: "GET", path: "/reports/summary", access: "tenant", roles: ["owner"], isolationTestFile: "tests/integration/reports-exports.test.ts" },
  { method: "GET", path: "/reports/sales", access: "tenant", roles: ["owner"], isolationTestFile: "tests/integration/reports-exports.test.ts" },
  { method: "GET", path: "/reports/items", access: "tenant", roles: ["owner"], isolationTestFile: "tests/integration/reports-exports.test.ts" },
  { method: "GET", path: "/reports/rewards", access: "tenant", roles: ["owner"], isolationTestFile: "tests/integration/reports-exports.test.ts" },
  { method: "GET", path: "/customers", access: "tenant", roles: ["owner"], isolationTestFile: "tests/integration/reports-exports.test.ts" },
  { method: "GET", path: "/customers/[id]", access: "tenant", roles: ["owner"], isolationTestFile: "tests/integration/reports-exports.test.ts" },
  { method: "GET", path: "/audit", access: "tenant", roles: ["owner"], isolationTestFile: "tests/integration/reports-exports.test.ts" },
  { method: "GET", path: "/exports/bills.csv", access: "tenant", roles: ["owner"], isolationTestFile: "tests/integration/reports-exports.test.ts" },
  { method: "GET", path: "/exports/daily.csv", access: "tenant", roles: ["owner"], isolationTestFile: "tests/integration/reports-exports.test.ts" },
  { method: "GET", path: "/exports/customers.csv", access: "tenant", roles: ["owner"], isolationTestFile: "tests/integration/reports-exports.test.ts" },
  // T10 (Stage 2): QR Table Ordering
  { method: "GET", path: "/tables", access: "tenant", roles: ["staff", "owner"], isolationTestFile: "tests/integration/ordering.test.ts" },
  { method: "POST", path: "/tables", access: "tenant", roles: ["owner"], isolationTestFile: "tests/integration/ordering.test.ts" },
  { method: "PATCH", path: "/tables/[id]", access: "tenant", roles: ["owner"], isolationTestFile: "tests/integration/ordering.test.ts" },
  { method: "GET", path: "/orders/session", access: "public", roles: [], isolationTestFile: "tests/integration/ordering.test.ts" },
  { method: "GET", path: "/orders", access: "tenant", roles: ["staff", "owner"], isolationTestFile: "tests/integration/ordering.test.ts" },
  { method: "POST", path: "/orders", access: "public", roles: [], isolationTestFile: "tests/integration/ordering.test.ts" },
  { method: "GET", path: "/orders/mine", access: "public", roles: [], isolationTestFile: "tests/integration/ordering.test.ts" },
  { method: "POST", path: "/orders/[id]/cancel", access: "public", roles: [], isolationTestFile: "tests/integration/ordering.test.ts" },
  { method: "PATCH", path: "/orders/[id]", access: "tenant", roles: ["staff", "owner"], isolationTestFile: "tests/integration/ordering.test.ts" },
];

export function registerRoute(entry: RouteRegistryEntry): void {
  const exists = ROUTE_REGISTRY.some(
    (r) => r.method === entry.method && r.path === entry.path,
  );
  if (!exists) {
    ROUTE_REGISTRY.push(entry);
  }
}
