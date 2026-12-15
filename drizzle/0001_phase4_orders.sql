CREATE TYPE "public"."order_source" AS ENUM('website', 'manual');--> statement-breakpoint
CREATE TYPE "public"."order_status" AS ENUM('new', 'in_progress', 'approved', 'preparing', 'ready', 'delivered', 'canceled');--> statement-breakpoint
CREATE TYPE "public"."purchase_status" AS ENUM('to_buy', 'ordered', 'received', 'canceled');--> statement-breakpoint
CREATE TABLE "orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_number" text NOT NULL,
	"source" "order_source" NOT NULL,
	"source_request_id" uuid,
	"source_request_hash" text,
	"customer_name" text NOT NULL,
	"email" text NOT NULL,
	"phone" text NOT NULL,
	"organization" text DEFAULT '' NOT NULL,
	"address" jsonb,
	"delivery_method" jsonb NOT NULL,
	"target_date" text NOT NULL,
	"event_date" text,
	"confirmed_delivery_date" text,
	"items" jsonb NOT NULL,
	"subtotal" integer NOT NULL,
	"discount" integer DEFAULT 0 NOT NULL,
	"shipping_price" integer,
	"extra_charges" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"total" integer NOT NULL,
	"customer_notes" text,
	"admin_notes" text,
	"attachments" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" "order_status" DEFAULT 'new' NOT NULL,
	"status_history" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "purchase_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"component_id" uuid,
	"size_id" text,
	"name" text NOT NULL,
	"attributes" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"image" jsonb,
	"source_order_id" uuid,
	"source_item_id" text,
	"source_component_id" text,
	"required_quantity" integer,
	"quantity" integer NOT NULL,
	"required_date" text NOT NULL,
	"purchase_url" text,
	"status" "purchase_status" DEFAULT 'to_buy' NOT NULL,
	"notes" text,
	"needs_review" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "purchase_qty_pos" CHECK ("purchase_items"."quantity" > 0)
);
--> statement-breakpoint
ALTER TABLE "purchase_items" ADD CONSTRAINT "purchase_items_source_order_id_orders_id_fk" FOREIGN KEY ("source_order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "orders_number_uq" ON "orders" USING btree ("order_number");--> statement-breakpoint
CREATE UNIQUE INDEX "orders_source_request_uq" ON "orders" USING btree ("source_request_id");--> statement-breakpoint
CREATE INDEX "orders_status_idx" ON "orders" USING btree ("status","target_date");--> statement-breakpoint
CREATE INDEX "orders_email_idx" ON "orders" USING btree (lower("email"));--> statement-breakpoint
CREATE UNIQUE INDEX "purchase_source_uq" ON "purchase_items" USING btree ("source_order_id","source_item_id","source_component_id") WHERE "purchase_items"."source_order_id" is not null;--> statement-breakpoint
CREATE INDEX "purchase_status_idx" ON "purchase_items" USING btree ("status","required_date");