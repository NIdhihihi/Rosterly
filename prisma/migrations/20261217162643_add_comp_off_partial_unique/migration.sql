-- Add partial unique index for comp_off (non-cancelled only)
CREATE UNIQUE INDEX "comp_off_employeeId_date_non_cancelled_key" ON "comp_off"("employeeId", "date") WHERE "status" <> 'CANCELLED';

-- Also add index for performance on leave end date filter
CREATE INDEX "leave_employeeId_endDate_idx" ON "leave"("employeeId", "endDate");