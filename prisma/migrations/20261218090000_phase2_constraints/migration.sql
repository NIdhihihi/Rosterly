-- Phase 2 gap fix: primary keys, foreign keys, CHECK constraints and indexes from ARCHITECTURE.md section 4.

-- Primary keys missing from the init migration.
ALTER TABLE "pod" ADD CONSTRAINT "pod_pkey" PRIMARY KEY ("id");
ALTER TABLE "employee" ADD CONSTRAINT "employee_pkey" PRIMARY KEY ("id");
ALTER TABLE "process_type" ADD CONSTRAINT "process_type_pkey" PRIMARY KEY ("id");
ALTER TABLE "brand" ADD CONSTRAINT "brand_pkey" PRIMARY KEY ("id");
ALTER TABLE "calendar_profile" ADD CONSTRAINT "calendar_profile_pkey" PRIMARY KEY ("id");
ALTER TABLE "calendar_profile_day" ADD COLUMN "id" TEXT;
UPDATE "calendar_profile_day" SET "id" = gen_random_uuid() WHERE "id" IS NULL;
ALTER TABLE "calendar_profile_day" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "calendar_profile_day" ADD CONSTRAINT "calendar_profile_day_pkey" PRIMARY KEY ("id");
ALTER TABLE "process" ADD CONSTRAINT "process_pkey" PRIMARY KEY ("id");
ALTER TABLE "assignment" ADD CONSTRAINT "assignment_pkey" PRIMARY KEY ("id");
ALTER TABLE "holiday" ADD CONSTRAINT "holiday_pkey" PRIMARY KEY ("date");
ALTER TABLE "unavailability" ADD CONSTRAINT "unavailability_pkey" PRIMARY KEY ("id");
ALTER TABLE "roster" ADD CONSTRAINT "roster_pkey" PRIMARY KEY ("id");
ALTER TABLE "roster_entry" ADD CONSTRAINT "roster_entry_pkey" PRIMARY KEY ("id");
ALTER TABLE "cover_assignment" ADD CONSTRAINT "cover_assignment_pkey" PRIMARY KEY ("id");

-- Foreign keys (ON DELETE RESTRICT unless stated)
ALTER TABLE "pod" ADD CONSTRAINT "pod_lead_employee_id_fkey" FOREIGN KEY ("lead_employee_id") REFERENCES "employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "employee" ADD CONSTRAINT "employee_pod_id_fkey" FOREIGN KEY ("pod_id") REFERENCES "pod"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "calendar_profile_day" ADD CONSTRAINT "calendar_profile_day_profile_fkey" FOREIGN KEY ("calendarProfile") REFERENCES "calendar_profile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "process" ADD CONSTRAINT "process_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "brand"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "process" ADD CONSTRAINT "process_processTypeId_fkey" FOREIGN KEY ("processTypeId") REFERENCES "process_type"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "process" ADD CONSTRAINT "process_calendarProfileId_fkey" FOREIGN KEY ("calendarProfileId") REFERENCES "calendar_profile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "requirement_override" ADD CONSTRAINT "requirement_override_processId_fkey" FOREIGN KEY ("processId") REFERENCES "process"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "assignment" ADD CONSTRAINT "assignment_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "assignment" ADD CONSTRAINT "assignment_processId_fkey" FOREIGN KEY ("processId") REFERENCES "process"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "leave" ADD CONSTRAINT "leave_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "comp_off" ADD CONSTRAINT "comp_off_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "unavailability" ADD CONSTRAINT "unavailability_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "roster_entry" ADD CONSTRAINT "roster_entry_rosterId_fkey" FOREIGN KEY ("rosterId") REFERENCES "roster"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "roster_entry" ADD CONSTRAINT "roster_entry_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cover_assignment" ADD CONSTRAINT "cover_assignment_rosterId_fkey" FOREIGN KEY ("rosterId") REFERENCES "roster"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cover_assignment" ADD CONSTRAINT "cover_assignment_processId_fkey" FOREIGN KEY ("processId") REFERENCES "process"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cover_assignment" ADD CONSTRAINT "cover_assignment_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "audit_entry" ADD CONSTRAINT "audit_entry_rosterId_fkey" FOREIGN KEY ("rosterId") REFERENCES "roster"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CHECK constraints
ALTER TABLE "employee" ADD CONSTRAINT "employee_policy_check" CHECK ("weeklyOffPolicy" IN ('FIXED_DAYS', 'FLEXIBLE'));
ALTER TABLE "employee" ADD CONSTRAINT "employee_quota_check" CHECK ("weeklyOffsPerWeek" IS NULL OR ("weeklyOffsPerWeek" BETWEEN 0 AND 7));
ALTER TABLE "calendar_profile" ADD CONSTRAINT "calendar_profile_behaviour_check" CHECK ("holidayBehaviour" IN ('OPERATES', 'CLOSED'));
ALTER TABLE "calendar_profile_day" ADD CONSTRAINT "calendar_profile_day_weekday_check" CHECK ("weekday" BETWEEN 1 AND 7);
ALTER TABLE "process" ADD CONSTRAINT "process_min_staff_check" CHECK ("minStaffDefault" >= 0);
ALTER TABLE "process" ADD CONSTRAINT "process_shift_check" CHECK (
  ("shiftStart" IS NULL AND "shiftEnd" IS NULL)
  OR ("shiftStart" IS NOT NULL AND "shiftEnd" IS NOT NULL AND "shiftEnd" > "shiftStart")
);
ALTER TABLE "requirement_override" ADD CONSTRAINT "requirement_override_scope_check" CHECK (
  ("scope" = 'DATE' AND "date" IS NOT NULL AND "weekday" IS NULL)
  OR ("scope" = 'WEEKDAY' AND "weekday" IS NOT NULL AND "date" IS NULL)
);
ALTER TABLE "requirement_override" ADD CONSTRAINT "requirement_override_weekday_check" CHECK ("weekday" IS NULL OR ("weekday" BETWEEN 1 AND 7));
ALTER TABLE "requirement_override" ADD CONSTRAINT "requirement_override_value_check" CHECK ("operates" IS NOT NULL OR "minStaff" IS NOT NULL);
ALTER TABLE "requirement_override" ADD CONSTRAINT "requirement_override_min_staff_check" CHECK ("minStaff" IS NULL OR "minStaff" >= 0);
ALTER TABLE "assignment" ADD CONSTRAINT "assignment_allocation_check" CHECK ("allocationPercent" BETWEEN 1 AND 100);
ALTER TABLE "holiday" ADD CONSTRAINT "holiday_date_format_check" CHECK ("date" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$');
ALTER TABLE "leave" ADD CONSTRAINT "leave_status_check" CHECK ("status" IN ('REQUESTED', 'APPROVED', 'REJECTED', 'CANCELLED'));
ALTER TABLE "leave" ADD CONSTRAINT "leave_dates_check" CHECK ("endDate" >= "startDate");
ALTER TABLE "comp_off" ADD CONSTRAINT "comp_off_status_check" CHECK ("status" IN ('REQUESTED', 'APPROVED', 'REJECTED', 'CANCELLED'));
ALTER TABLE "roster" ADD CONSTRAINT "roster_status_check" CHECK ("status" IN ('DRAFT', 'PUBLISHED'));
ALTER TABLE "roster" ADD CONSTRAINT "roster_revision_check" CHECK ("revision" >= 1);
ALTER TABLE "roster_entry" ADD CONSTRAINT "roster_entry_status_check" CHECK ("status" IN ('WORKING', 'WEEKLY_OFF', 'PUBLIC_HOLIDAY', 'LEAVE', 'COMP_OFF', 'UNAVAILABLE', 'NON_OPERATING'));
ALTER TABLE "roster_entry" ADD CONSTRAINT "roster_entry_origin_check" CHECK ("origin" IN ('INPUT_LOCKED', 'GENERATED', 'MANUAL'));
ALTER TABLE "cover_assignment" ADD CONSTRAINT "cover_assignment_allocation_check" CHECK ("allocationPercent" BETWEEN 1 AND 100);
ALTER TABLE "cover_assignment" ADD CONSTRAINT "cover_assignment_origin_check" CHECK ("origin" IN ('GENERATED', 'MANUAL'));

-- Indexes from ARCHITECTURE.md section 4
CREATE INDEX IF NOT EXISTS "roster_entry_rosterId_date_idx" ON "roster_entry"("rosterId", "date");
CREATE INDEX IF NOT EXISTS "roster_entry_employeeId_date_idx" ON "roster_entry"("employeeId", "date");
CREATE INDEX IF NOT EXISTS "requirement_override_processId_date_idx" ON "requirement_override"("processId", "date");
CREATE INDEX IF NOT EXISTS "cover_assignment_rosterId_date_idx" ON "cover_assignment"("rosterId", "date");
