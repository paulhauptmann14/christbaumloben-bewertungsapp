-- The old wine data has no counterpart in rounds/trees: start empty so the NOT NULL columns below can be added
TRUNCATE TABLE "tasting", "wine", "participant", "rating_criteria", "rating", "rating_value", "session" CASCADE;--> statement-breakpoint
CREATE TYPE "public"."round_status" AS ENUM('setup', 'active', 'finished');--> statement-breakpoint
CREATE TYPE "public"."tree_species" AS ENUM('nordmann', 'fichte', 'blaufichte', 'nobilis', 'kiefer', 'douglasie', 'kuenstlich', 'andere');--> statement-breakpoint
CREATE TABLE "round" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"status" "round_status" DEFAULT 'setup' NOT NULL,
	"scale" "rating_scale" DEFAULT 'five' NOT NULL,
	"admin_pin_hash" text NOT NULL,
	"pin_failed_attempts" integer DEFAULT 0 NOT NULL,
	"pin_locked_until" timestamp with time zone,
	"pin_lock_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "round_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "round" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "tree" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"round_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"name" text NOT NULL,
	"species" "tree_species",
	"height_cm" smallint,
	"description" text,
	"photo_path" text,
	CONSTRAINT "tree_round_position_uq" UNIQUE("round_id","position")
);
--> statement-breakpoint
ALTER TABLE "tree" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
-- CASCADE also drops the foreign keys that pointed at the old tables
DROP TABLE "tasting" CASCADE;--> statement-breakpoint
DROP TABLE "wine" CASCADE;--> statement-breakpoint
ALTER TABLE "rating" DROP CONSTRAINT "rating_participant_wine_uq";--> statement-breakpoint
ALTER TABLE "round" ALTER COLUMN "scale" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "round" ALTER COLUMN "scale" SET DEFAULT 'five'::text;--> statement-breakpoint
DROP TYPE "public"."rating_scale";--> statement-breakpoint
CREATE TYPE "public"."rating_scale" AS ENUM('five');--> statement-breakpoint
ALTER TABLE "round" ALTER COLUMN "scale" SET DEFAULT 'five'::"public"."rating_scale";--> statement-breakpoint
ALTER TABLE "round" ALTER COLUMN "scale" SET DATA TYPE "public"."rating_scale" USING "scale"::"public"."rating_scale";--> statement-breakpoint
DROP INDEX "participant_tasting_id_idx";--> statement-breakpoint
DROP INDEX "rating_criteria_tasting_id_idx";--> statement-breakpoint
DROP INDEX "rating_wine_id_idx";--> statement-breakpoint
ALTER TABLE "participant" ADD COLUMN "round_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "rating_criteria" ADD COLUMN "round_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "rating" ADD COLUMN "tree_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "rating" ADD COLUMN "praise" text;--> statement-breakpoint
ALTER TABLE "tree" ADD CONSTRAINT "tree_round_id_round_id_fk" FOREIGN KEY ("round_id") REFERENCES "public"."round"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "round_created_at_idx" ON "round" USING btree ("created_at");--> statement-breakpoint
ALTER TABLE "participant" ADD CONSTRAINT "participant_round_id_round_id_fk" FOREIGN KEY ("round_id") REFERENCES "public"."round"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rating_criteria" ADD CONSTRAINT "rating_criteria_round_id_round_id_fk" FOREIGN KEY ("round_id") REFERENCES "public"."round"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rating" ADD CONSTRAINT "rating_tree_id_tree_id_fk" FOREIGN KEY ("tree_id") REFERENCES "public"."tree"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "participant_round_id_idx" ON "participant" USING btree ("round_id","created_at");--> statement-breakpoint
CREATE INDEX "rating_criteria_round_id_idx" ON "rating_criteria" USING btree ("round_id","position");--> statement-breakpoint
CREATE INDEX "rating_tree_id_idx" ON "rating" USING btree ("tree_id");--> statement-breakpoint
ALTER TABLE "participant" DROP COLUMN "tasting_id";--> statement-breakpoint
ALTER TABLE "rating_criteria" DROP COLUMN "tasting_id";--> statement-breakpoint
ALTER TABLE "rating" DROP COLUMN "wine_id";--> statement-breakpoint
ALTER TABLE "rating" DROP COLUMN "notes";--> statement-breakpoint
ALTER TABLE "rating" ADD CONSTRAINT "rating_participant_tree_uq" UNIQUE("participant_id","tree_id");--> statement-breakpoint
DROP TYPE "public"."tasting_status";