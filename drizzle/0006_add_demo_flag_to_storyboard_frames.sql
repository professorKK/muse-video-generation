ALTER TABLE storyboard_frames ADD COLUMN is_demo integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
UPDATE storyboard_frames SET is_demo = 1 WHERE prompt LIKE '%火车窗外%';
