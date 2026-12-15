ALTER TABLE "tasting" DROP COLUMN "blind_tasting";--> statement-breakpoint
ALTER TABLE "wine" DROP COLUMN "winery";--> statement-breakpoint
ALTER TABLE "wine" DROP COLUMN "vintage";--> statement-breakpoint
ALTER TABLE "wine" DROP COLUMN "grape_variety";--> statement-breakpoint
ALTER TABLE "wine" DROP COLUMN "sweetness";--> statement-breakpoint
ALTER TABLE "wine" DROP COLUMN "wine_type";--> statement-breakpoint
ALTER TABLE "wine" DROP COLUMN "alcohol";--> statement-breakpoint
DROP TYPE "public"."wine_sweetness";--> statement-breakpoint
DROP TYPE "public"."wine_type";