CREATE TABLE "daily_visitor" (
	"day" date PRIMARY KEY NOT NULL,
	"count" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "daily_visitor_count_check" CHECK ("daily_visitor"."count" >= 0)
);
--> statement-breakpoint
ALTER TABLE "daily_visitor" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "survey" (
	"chain_id" integer NOT NULL,
	"factory_address" text NOT NULL,
	"address" text NOT NULL,
	"transaction_hash" text NOT NULL,
	"creator" text NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"target_number" text NOT NULL,
	"reward_amount" text NOT NULL,
	"questions" jsonb NOT NULL,
	"cover_path" text,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "survey_chain_id_factory_address_address_pk" PRIMARY KEY("chain_id","factory_address","address")
);
--> statement-breakpoint
ALTER TABLE "survey" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "Read daily visitor totals" ON "daily_visitor" AS PERMISSIVE FOR SELECT TO "anon", "authenticated" USING (true);--> statement-breakpoint
CREATE POLICY "Read published surveys" ON "survey" AS PERMISSIVE FOR SELECT TO "anon", "authenticated" USING (true);
--> statement-breakpoint
REVOKE ALL ON public.survey FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
GRANT SELECT ON public.survey TO anon, authenticated;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON public.survey TO service_role;
--> statement-breakpoint
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('survey-covers', 'survey-covers', true, 2097152,
        ARRAY['image/jpeg', 'image/png', 'image/webp']);
--> statement-breakpoint
CREATE POLICY "Protect survey cover uploads" ON storage.objects AS RESTRICTIVE
  FOR INSERT TO anon, authenticated WITH CHECK (bucket_id <> 'survey-covers');
--> statement-breakpoint
CREATE POLICY "Protect survey cover updates" ON storage.objects AS RESTRICTIVE
  FOR UPDATE TO anon, authenticated USING (bucket_id <> 'survey-covers') WITH CHECK (bucket_id <> 'survey-covers');
--> statement-breakpoint
CREATE POLICY "Protect survey cover deletes" ON storage.objects AS RESTRICTIVE
  FOR DELETE TO anon, authenticated USING (bucket_id <> 'survey-covers');
--> statement-breakpoint
REVOKE ALL ON public.daily_visitor FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
GRANT SELECT ON public.daily_visitor TO anon, authenticated;
--> statement-breakpoint
CREATE FUNCTION public.increment_daily_visitor() RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  INSERT INTO public.daily_visitor AS v (day, count)
  VALUES ((now() AT TIME ZONE 'UTC')::date, 1)
  ON CONFLICT (day) DO UPDATE SET count = v.count + 1;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.increment_daily_visitor() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.increment_daily_visitor() TO anon, authenticated;
