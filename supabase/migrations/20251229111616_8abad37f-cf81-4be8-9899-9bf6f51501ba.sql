-- Insert the package purchase for the Value Pack that was paid for
INSERT INTO public.package_purchases (
  package_id,
  instructor_id,
  learner_id,
  lessons_remaining,
  total_paid,
  status
) VALUES (
  '1cfdcd8e-9a81-4063-84b5-254d709daf12',  -- Value Pack (10 lessons)
  '62fc9cc7-4a98-40b6-abc6-8aecdb64651b',  -- instructor_id from your current page
  '04aac54b-566b-4f02-9a92-760256dba900',  -- your learner_id from logs
  10,
  315,
  'active'
);