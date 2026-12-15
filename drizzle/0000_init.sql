CREATE TYPE "public"."display_type" AS ENUM('gallery', 'text', 'select', 'color_symbol');--> statement-breakpoint
CREATE TABLE "component_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"selection_label" text DEFAULT '' NOT NULL,
	"display_type" "display_type" DEFAULT 'gallery' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "components" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"type_id" uuid NOT NULL,
	"name" text,
	"description" text,
	"image" jsonb,
	"source_file" jsonb,
	"price" integer DEFAULT 0 NOT NULL,
	"cost" integer,
	"text" text,
	"tag_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"color_tag_id" uuid,
	"base_color_ids" uuid[],
	"sizes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"is_available" boolean DEFAULT true NOT NULL,
	"is_hidden" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "components_price_nonneg" CHECK ("components"."price" >= 0),
	CONSTRAINT "components_cost_nonneg" CHECK ("components"."cost" is null or "components"."cost" >= 0)
);
--> statement-breakpoint
CREATE TABLE "kit_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"image" jsonb,
	"fields" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"base_price" integer DEFAULT 0 NOT NULL,
	"min_quantity" integer DEFAULT 1 NOT NULL,
	"duration" text,
	"instructions" text,
	"video" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "kit_types_base_price_nonneg" CHECK ("kit_types"."base_price" >= 0),
	CONSTRAINT "kit_types_min_qty_pos" CHECK ("kit_types"."min_quantity" >= 1)
);
--> statement-breakpoint
CREATE TABLE "ready_kits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kit_type_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"images" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"video" text,
	"selections" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"tag_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"special_price" integer,
	"featured" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ready_kits_special_nonneg" CHECK ("ready_kits"."special_price" is null or "ready_kits"."special_price" >= 0)
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"group" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "components" ADD CONSTRAINT "components_type_id_component_types_id_fk" FOREIGN KEY ("type_id") REFERENCES "public"."component_types"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "components" ADD CONSTRAINT "components_color_tag_id_tags_id_fk" FOREIGN KEY ("color_tag_id") REFERENCES "public"."tags"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ready_kits" ADD CONSTRAINT "ready_kits_kit_type_id_kit_types_id_fk" FOREIGN KEY ("kit_type_id") REFERENCES "public"."kit_types"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "components_type_color_uq" ON "components" USING btree ("type_id","color_tag_id") WHERE "components"."color_tag_id" is not null;--> statement-breakpoint
CREATE INDEX "components_type_idx" ON "components" USING btree ("type_id","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "tags_group_name_uq" ON "tags" USING btree ("group","name");