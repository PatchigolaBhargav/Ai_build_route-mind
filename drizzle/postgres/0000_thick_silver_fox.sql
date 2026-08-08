CREATE TABLE "route_approvals" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"user_email" text NOT NULL,
	"plan_id" text NOT NULL,
	"scenario" text NOT NULL,
	"status" text DEFAULT 'approved' NOT NULL,
	"engine" text NOT NULL,
	"metrics_json" text NOT NULL,
	"routes_json" text NOT NULL,
	"notification_status" text DEFAULT 'queued' NOT NULL,
	"approved_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE INDEX "idx_route_approvals_user_created" ON "route_approvals" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_route_approvals_plan" ON "route_approvals" USING btree ("plan_id");