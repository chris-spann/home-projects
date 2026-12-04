CREATE TABLE "chat_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"issue_id" uuid NOT NULL,
	"role" text NOT NULL,
	"author_id" uuid,
	"body" text NOT NULL,
	"sources" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "chat_messages_issue_idx" ON "chat_messages" USING btree ("issue_id","created_at");