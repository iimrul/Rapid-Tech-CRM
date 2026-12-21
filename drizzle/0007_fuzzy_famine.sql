CREATE TYPE "public"."repeat_unit" AS ENUM('day', 'week', 'month');--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "repeat_every" smallint;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "repeat_unit" "repeat_unit";--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "repeat_anchor" date;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "previous_id" uuid;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_previous_id_tasks_id_fk" FOREIGN KEY ("previous_id") REFERENCES "public"."tasks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_previousId_unique" UNIQUE("previous_id");--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_repeat_pair" CHECK (("tasks"."repeat_every" is null) = ("tasks"."repeat_unit" is null));--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_repeat_every" CHECK ("tasks"."repeat_every" between 1 and 99);--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_repeat_dates" CHECK ("tasks"."repeat_unit" is null or ("tasks"."due_date" is not null and "tasks"."repeat_anchor" is not null));