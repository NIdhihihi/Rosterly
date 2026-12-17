-- CreateTable
CREATE TABLE "rate_limit_bucket" (
    "key" TEXT NOT NULL,
    "window_start" TIMESTAMP(3) NOT NULL,
    "count" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rate_limit_bucket_pkey" PRIMARY KEY ("key","window_start")
);

-- CreateTable
CREATE TABLE "setting" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "setting_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "pod" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "lead_employee_id" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "employee" (
    "id" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "employeeCode" TEXT NOT NULL,
    "pod_id" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "weeklyOffPolicy" TEXT NOT NULL,
    "fixedWeeklyOffWeekdays" TEXT NOT NULL,
    "weeklyOffsPerWeek" INTEGER,
    "preferredWeeklyOffWeekdays" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "process_type" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "brand" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "calendar_profile" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "holidayBehaviour" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "calendar_profile_day" (
    "calendarProfile" TEXT NOT NULL,
    "weekday" INTEGER NOT NULL,
    "operates" BOOLEAN NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "process" (
    "id" TEXT NOT NULL,
    "brand" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "processType" TEXT NOT NULL,
    "processTypeId" TEXT NOT NULL,
    "calendarProfile" TEXT NOT NULL,
    "calendarProfileId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "minStaffDefault" INTEGER NOT NULL,
    "shiftStart" TEXT,
    "shiftEnd" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "requirement_override" (
    "id" TEXT NOT NULL,
    "process" TEXT NOT NULL,
    "processId" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "date" TEXT,
    "weekday" INTEGER,
    "operates" BOOLEAN,
    "minStaff" INTEGER,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "requirement_override_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assignment" (
    "id" TEXT NOT NULL,
    "employee" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "process" TEXT NOT NULL,
    "processId" TEXT NOT NULL,
    "allocationPercent" INTEGER NOT NULL,
    "isBackupOnly" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "holiday" (
    "date" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "leave" (
    "id" TEXT NOT NULL,
    "employee" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "startDate" TEXT NOT NULL,
    "endDate" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "leave_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comp_off" (
    "id" TEXT NOT NULL,
    "employee" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "comp_off_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "unavailability" (
    "id" TEXT NOT NULL,
    "employee" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "roster" (
    "id" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "generatedAt" TEXT,
    "publishedAt" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "roster_entry" (
    "id" TEXT NOT NULL,
    "roster" TEXT NOT NULL,
    "rosterId" TEXT NOT NULL,
    "employee" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "cover_assignment" (
    "id" TEXT NOT NULL,
    "roster" TEXT NOT NULL,
    "rosterId" TEXT NOT NULL,
    "process" TEXT NOT NULL,
    "processId" TEXT NOT NULL,
    "employee" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "allocationPercent" INTEGER NOT NULL,
    "origin" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "audit_entry" (
    "id" TEXT NOT NULL,
    "roster" TEXT,
    "rosterId" TEXT,
    "kind" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "payload" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_entry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "pod_name_key" ON "pod"("name");

-- CreateIndex
CREATE UNIQUE INDEX "employee_employeeCode_key" ON "employee"("employeeCode");

-- CreateIndex
CREATE UNIQUE INDEX "process_type_name_key" ON "process_type"("name");

-- CreateIndex
CREATE UNIQUE INDEX "brand_name_key" ON "brand"("name");

-- CreateIndex
CREATE UNIQUE INDEX "calendar_profile_name_key" ON "calendar_profile"("name");

-- CreateIndex
CREATE UNIQUE INDEX "calendar_profile_day_calendarProfile_weekday_key" ON "calendar_profile_day"("calendarProfile", "weekday");

-- CreateIndex
CREATE UNIQUE INDEX "process_brandId_name_key" ON "process"("brandId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "requirement_override_processId_scope_date_key" ON "requirement_override"("processId", "scope", "date");

-- CreateIndex
CREATE UNIQUE INDEX "requirement_override_processId_scope_weekday_key" ON "requirement_override"("processId", "scope", "weekday");

-- CreateIndex
CREATE UNIQUE INDEX "assignment_employeeId_processId_key" ON "assignment"("employeeId", "processId");

-- CreateIndex
CREATE UNIQUE INDEX "holiday_date_key" ON "holiday"("date");

-- CreateIndex
CREATE INDEX "leave_employeeId_startDate_endDate_idx" ON "leave"("employeeId", "startDate", "endDate");

-- CreateIndex
CREATE UNIQUE INDEX "unavailability_employeeId_date_key" ON "unavailability"("employeeId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "roster_month_key" ON "roster"("month");

-- CreateIndex
CREATE UNIQUE INDEX "roster_entry_rosterId_employeeId_date_key" ON "roster_entry"("rosterId", "employeeId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "cover_assignment_rosterId_processId_employeeId_date_key" ON "cover_assignment"("rosterId", "processId", "employeeId", "date");

-- CreateIndex
CREATE INDEX "audit_entry_rosterId_created_at_idx" ON "audit_entry"("rosterId", "created_at");
