-- Rows written so far took low attendance from the cancellation notice; it is the 👍 against the players needed
UPDATE "TrainingAttendance" SET "outcome" = CASE WHEN "thumbsUp" < "needed" THEN 'lowAttendance' ELSE 'held' END WHERE "outcome" <> 'cancelled';
