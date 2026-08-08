import { index, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const routeApprovals = pgTable(
  "route_approvals",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    userEmail: text("user_email").notNull(),
    planId: text("plan_id").notNull(),
    scenario: text("scenario").notNull(),
    status: text("status").notNull().default("approved"),
    engine: text("engine").notNull(),
    metricsJson: text("metrics_json").notNull(),
    routesJson: text("routes_json").notNull(),
    notificationStatus: text("notification_status").notNull().default("queued"),
    approvedAt: timestamp("approved_at", { withTimezone: true, mode: "date" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull(),
  },
  (table) => [
    index("idx_route_approvals_user_created").on(table.userId, table.createdAt),
    index("idx_route_approvals_plan").on(table.planId),
  ],
);
