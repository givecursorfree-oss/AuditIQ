UPDATE `Task`
SET `status` = CASE `status`
  WHEN 'Open' THEN 'not_started'
  WHEN 'In Progress' THEN 'in_progress'
  WHEN 'Done' THEN 'completed'
  WHEN 'Cancelled' THEN 'completed'
  ELSE `status`
END
WHERE `status` IN ('Open', 'In Progress', 'Done', 'Cancelled');
