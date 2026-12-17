// Seed dataset for Smart Roster Management System
// TASK-022: Per docs/SEED_DATA_SPEC.md
// Dataset name: seed-dataset
// Used for: deployed demo, demo video, seed checks (TC-31), December 2026 walkthrough

// 34 active employees, 5 pods, 15 brands, 4 process types, 3 calendars

// ========================================
// Process types (4)
// ========================================
export const processTypes = [
  { name: 'Customer Support', isActive: true },
  { name: 'Abandoned Cart Conversion', isActive: true },
  { name: 'Retention', isActive: true },
  { name: 'Non-Delivery Report Management', isActive: true },
] as const;

// ========================================
// Calendar profiles (3)
// Each has 7 weekday flags (ISO: 1=Mon..7=Sun) and holiday behaviour
// ========================================
export const calendarProfiles = [
  // Profile 1: Every day including holidays
  {
    name: 'Every day including holidays',
    holidayBehaviour: 'OPERATES',
    weekdayFlags: [true, true, true, true, true, true, true] as const, // 1-7 all true
  },
  // Profile 2: Every day except holidays
  {
    name: 'Every day except holidays',
    holidayBehaviour: 'CLOSED',
    weekdayFlags: [true, true, true, true, true, true, true] as const,
  },
  // Profile 3: Sundays and holidays off
  {
    name: 'Sundays and holidays off',
    holidayBehaviour: 'CLOSED',
    weekdayFlags: [true, true, true, true, true, true, false] as const, // 7=Sunday false
  },
] as const;

// ========================================
// Brands (15)
// 3 multi-employee brands + 12 single-resource brands
// ========================================
export const brands = [
  // Multi-employee brands (3)
  { name: 'NovaSkin', isActive: true, notes: '3 regular employees, minStaff 2 for CS' },
  { name: 'Kaya Care', isActive: true, notes: '3 regular employees, 1 process with NDR' },
  { name: 'Rootly', isActive: true, notes: '2 regular employees' },
  // Single-resource brands (12)
  { name: 'Bloom & Co', isActive: true, notes: 'FLEXIBLE, prefers Tue' },
  { name: 'PetPal', isActive: true, notes: 'FLEXIBLE, prefers Wed' },
  { name: 'FitFuel', isActive: true, notes: 'FLEXIBLE, prefers Thu' },
  { name: 'Loomly', isActive: true, notes: 'FLEXIBLE, prefers Fri' },
  { name: 'SpiceRoute', isActive: true, notes: 'FLEXIBLE, prefers Mon' },
  { name: 'UrbanNest', isActive: true, notes: 'FIXED Sun' },
  { name: 'GlowMint', isActive: true, notes: 'FLEXIBLE, prefers Tue' },
  { name: 'PaperKite', isActive: true, notes: 'FLEXIBLE, prefers Wed' },
  { name: 'Nimbu Labs', isActive: true, notes: 'FLEXIBLE, prefers Sat' },
  { name: 'TerraTrail', isActive: true, notes: 'FLEXIBLE, prefers Thu' },
  { name: 'CuddleCo', isActive: true, notes: 'FLEXIBLE, prefers Fri' },
  { name: 'ZenWear', isActive: true, notes: 'FLEXIBLE, prefers Wed' },
] as const;

// ========================================
// Pods (5) with leads
// ========================================
export const pods = [
  { name: 'Pod Alpha', leadEmployee: 'EMP-001', isActive: true },
  { name: 'Pod Bravo', leadEmployee: 'EMP-007', isActive: true },
  { name: 'Pod Charlie', leadEmployee: 'EMP-013', isActive: true },
  { name: 'Pod Delta', leadEmployee: 'EMP-019', isActive: true },
  { name: 'Pod Echo', leadEmployee: 'EMP-025', isActive: true },
] as const;

// ========================================
// Employees (34)
// Codes EMP-001 to EMP-034
// ========================================
export const employees = [
  // Regular employees (19 distinct) - from seed spec section 4
  // EMP-001 to EMP-019 are regular, EMP-020 to EMP-030 are backup-only, EMP-031 to EMP-033 are unassigned, EMP-034 is also unassigned

  // Regular employees (first 19)
  {
    code: 'EMP-001',
    fullName: 'Aarav Sharma',
    pod: 'Pod Alpha',
    policy: 'FLEXIBLE',
    preferredWeekday: 2,
    quota: 1,
    hasExplicitQuota: false,
  },
  {
    code: 'EMP-002',
    fullName: 'Meera Iyer',
    pod: 'Pod Alpha',
    policy: 'FLEXIBLE',
    preferredWeekday: 5,
    quota: 1,
    hasExplicitQuota: false,
  },
  {
    code: 'EMP-003',
    fullName: 'Rohan Patel',
    pod: 'Pod Bravo',
    policy: 'FLEXIBLE',
    preferredWeekday: 3,
    quota: 1,
    hasExplicitQuota: false,
  },
  {
    code: 'EMP-004',
    fullName: 'Diya Nair',
    pod: 'Pod Bravo',
    policy: 'FLEXIBLE',
    preferredWeekday: 2,
    weeklyOffsPerWeek: 2,
    quota: 2,
    hasExplicitQuota: true,
  },
  {
    code: 'EMP-005',
    fullName: 'Sana Khan',
    pod: 'Pod Echo',
    policy: 'FLEXIBLE',
    preferredWeekday: 1,
    quota: 1,
    hasExplicitQuota: false,
  },
  {
    code: 'EMP-006',
    fullName: 'Ishaan Verma',
    pod: 'Pod Echo',
    policy: 'FLEXIBLE',
    preferredWeekday: 4,
    quota: 1,
    hasExplicitQuota: false,
  },
  {
    code: 'EMP-007',
    fullName: 'Nisha Kulkarni',
    pod: 'Pod Bravo',
    policy: 'FLEXIBLE',
    preferredWeekday: 1,
    quota: 1,
    hasExplicitQuota: false,
  },
  {
    code: 'EMP-008',
    fullName: 'Arjun Mehta',
    pod: 'Pod Bravo',
    policy: 'FLEXIBLE',
    preferredWeekday: 3,
    quota: 1,
    hasExplicitQuota: false,
  },
  {
    code: 'EMP-009',
    fullName: 'Kavya Menon',
    pod: 'Pod Charlie',
    policy: 'FLEXIBLE',
    preferredWeekday: 4,
    quota: 1,
    hasExplicitQuota: false,
  },
  {
    code: 'EMP-010',
    fullName: 'Vivaan Joshi',
    pod: 'Pod Bravo',
    policy: 'FLEXIBLE',
    preferredWeekday: 5,
    quota: 1,
    hasExplicitQuota: false,
  },
  {
    code: 'EMP-011',
    fullName: 'Anika Desai',
    pod: 'Pod Alpha',
    policy: 'FLEXIBLE',
    preferredWeekday: 1,
    quota: 1,
    hasExplicitQuota: false,
  },
  {
    code: 'EMP-012',
    fullName: 'Dev Malhotra',
    pod: 'Pod Delta',
    policy: 'FIXED',
    preferredWeekday: 1,
    quota: 0,
    hasExplicitQuota: false,
  },
  {
    code: 'EMP-013',
    fullName: 'Isha Kapoor',
    pod: 'Pod Delta',
    policy: 'FLEXIBLE',
    preferredWeekday: 2,
    quota: 1,
    hasExplicitQuota: false,
  },
  {
    code: 'EMP-014',
    fullName: 'Aditya Bose',
    pod: 'Pod Alpha',
    policy: 'FLEXIBLE',
    preferredWeekday: 3,
    quota: 1,
    hasExplicitQuota: false,
  },
  {
    code: 'EMP-015',
    fullName: 'Sara Fernandes',
    pod: 'Pod Delta',
    policy: 'FLEXIBLE',
    preferredWeekday: 6,
    quota: 1,
    hasExplicitQuota: false,
  },
  {
    code: 'EMP-016',
    fullName: 'Rahul Nambiar',
    pod: 'Pod Delta',
    policy: 'FLEXIBLE',
    preferredWeekday: 4,
    quota: 1,
    hasExplicitQuota: false,
  },
  {
    code: 'EMP-017',
    fullName: 'Tanvi Shah',
    pod: 'Pod Delta',
    policy: 'FLEXIBLE',
    preferredWeekday: 5,
    quota: 1,
    hasExplicitQuota: false,
  },
  {
    code: 'EMP-018',
    fullName: 'Yash Thakur',
    pod: 'Pod Echo',
    policy: 'FLEXIBLE',
    preferredWeekday: 3,
    quota: 1,
    hasExplicitQuota: false,
  },

  // Backup-only employees (12) - one pod each, 2 backup-only assignments each
  {
    code: 'EMP-019',
    fullName: 'Priya Sen',
    pod: 'Pod Bravo',
    isBackupOnly: true,
    backupProcesses: ['CS', 'ACC'],
  },
  {
    code: 'EMP-020',
    fullName: 'Nikhil Jain',
    pod: 'Pod Bravo',
    isBackupOnly: true,
    backupProcesses: ['ACC', 'CS'],
  },
  {
    code: 'EMP-021',
    fullName: 'Sneha Reddy',
    pod: 'Pod Alpha',
    isBackupOnly: true,
    backupProcesses: ['CS', 'CS'],
  },
  {
    code: 'EMP-022',
    fullName: 'Manav Gupta',
    pod: 'Pod Charlie',
    isBackupOnly: true,
    backupProcesses: ['CS', 'CS'],
  },
  {
    code: 'EMP-023',
    fullName: 'Pooja Bhatt',
    pod: 'Pod Charlie',
    isBackupOnly: true,
    backupProcesses: ['ACC', 'ACC'],
  },
  {
    code: 'EMP-024',
    fullName: 'Karan Kohli',
    pod: 'Pod Delta',
    isBackupOnly: true,
    backupProcesses: ['CS', 'CS'],
  },
  {
    code: 'EMP-025',
    fullName: 'Ritu Agarwal',
    pod: 'Pod Delta',
    isBackupOnly: true,
    backupProcesses: ['Retention', 'Retention'],
  },
  {
    code: 'EMP-026',
    fullName: 'Sameer Ali',
    pod: 'Pod Echo',
    isBackupOnly: true,
    backupProcesses: ['NDR', 'NDR'],
  },
  {
    code: 'EMP-027',
    fullName: 'Nandini Rao',
    pod: 'Pod Echo',
    isBackupOnly: true,
    backupProcesses: ['NDR', 'NDR'],
  },
  {
    code: 'EMP-028',
    fullName: 'Om Prakash',
    pod: 'Pod Alpha',
    isBackupOnly: true,
    backupProcesses: ['ACC', 'ACC'],
  },
  {
    code: 'EMP-029',
    fullName: 'Bhavna Shah',
    pod: 'Pod Bravo',
    isBackupOnly: true,
    backupProcesses: ['CS', 'CS'],
  },
  {
    code: 'EMP-030',
    fullName: 'Vikram Sethi',
    pod: 'Pod Charlie',
    isBackupOnly: true,
    backupProcesses: ['CS', 'CS'],
  },

  // Unassigned employees (3)
  {
    code: 'EMP-031',
    fullName: 'Neha Pillai',
    pod: 'Pod Alpha',
    isActive: true,
    hasAssignments: false,
  },
  {
    code: 'EMP-032',
    fullName: 'Farhan Qureshi',
    pod: 'Pod Delta',
    isActive: true,
    hasAssignments: false,
  },
  {
    code: 'EMP-033',
    fullName: 'Riya Chatterjee',
    pod: 'Pod Echo',
    isActive: true,
    hasAssignments: false,
  },
] as const;

// ========================================
// Process assignments - NovaSkin (B1): CS 2 staff, ACC 1 staff
// ========================================
export const novaSkinProcesses = [
  {
    name: 'NovaSkin Customer Support',
    processType: 'CS',
    calendar: 'Every day including holidays',
    minStaff: 2,
    shift: '09:00-18:00',
    assignees: ['EMP-001', 'EMP-002'],
  },
  {
    name: 'NovaSkin Abandoned Cart',
    processType: 'ACC',
    calendar: 'Every day except holidays',
    minStaff: 1,
    shift: '10:00-19:00',
    assignees: ['EMP-003'],
  },
] as const;

// ========================================
// Process assignments - Kaya Care (B2): CS 1 staff, ACC 1 staff, NDR 1 staff
// ========================================
export const kayaCareProcesses = [
  {
    name: 'Kaya Care Customer Support',
    processType: 'CS',
    calendar: 'Every day except holidays',
    minStaff: 1,
    shift: '09:00-18:00',
    assignees: ['EMP-005'],
  },
  {
    name: 'Kaya Care Abandoned Cart',
    processType: 'ACC',
    calendar: 'Sundays and holidays off',
    minStaff: 1,
    shift: '10:00-19:00',
    assignees: ['EMP-003'],
  },
  {
    name: 'Kaya Care NDR',
    processType: 'NDR',
    calendar: 'Every day including holidays',
    minStaff: 1,
    shift: 'none',
    assignees: ['EMP-005'],
  },
] as const;

// ========================================
// Process assignments - Rootly (B3): CS 1 staff, ACC 1 staff, NDR 1 staff
// ========================================
export const rootlyProcesses = [
  {
    name: 'Rootly Customer Support',
    processType: 'CS',
    calendar: 'Every day except holidays',
    minStaff: 1,
    shift: '09:00-18:00',
    assignees: ['EMP-006'],
  },
  {
    name: 'Rootly Abandoned Cart',
    processType: 'ACC',
    calendar: 'Every day except holidays',
    minStaff: 1,
    shift: '10:00-19:00',
    assignees: ['EMP-006'],
  },
  {
    name: 'Rootly NDR',
    processType: 'NDR',
    calendar: 'Sundays and holidays off',
    minStaff: 1,
    shift: '11:00-20:00',
    assignees: ['EMP-006'],
  },
] as const;

// ========================================
// Single-resource brand processes
// ========================================
export const singleBrandProcesses = [
  // Bloom & Co (B4)
  {
    name: 'Bloom & Co Customer Support',
    processType: 'CS',
    calendar: 'Every day including holidays',
    minStaff: 1,
    shift: '09:00-18:00',
    assignee: 'EMP-001',
  },
  // PetPal (B5)
  {
    name: 'PetPal Customer Support',
    processType: 'CS',
    calendar: 'Every day including holidays',
    minStaff: 1,
    shift: '09:00-18:00',
    assignee: 'EMP-007',
  },
  // FitFuel (B6)
  {
    name: 'FitFuel Customer Support',
    processType: 'CS',
    calendar: 'Every day including holidays',
    minStaff: 1,
    shift: '09:00-18:00',
    assignee: 'EMP-009',
  },
  // Loomly (B7)
  {
    name: 'Loomly Customer Support',
    processType: 'CS',
    calendar: 'Except holidays',
    minStaff: 1,
    shift: '09:00-18:00',
    assignee: 'EMP-010',
  },
  // SpiceRoute (B8)
  {
    name: 'SpiceRoute Customer Support',
    processType: 'CS',
    calendar: 'Except holidays',
    minStaff: 1,
    shift: '09:00-18:00',
    assignee: 'EMP-011',
  },
  // UrbanNest (B9)
  {
    name: 'UrbanNest Customer Support',
    processType: 'CS',
    calendar: 'Except holidays',
    minStaff: 1,
    shift: '09:00-18:00',
    assignee: 'EMP-012',
  },
  // GlowMint (B10)
  {
    name: 'GlowMint Customer Support',
    processType: 'CS',
    calendar: 'Sundays and holidays off',
    minStaff: 1,
    shift: '09:00-18:00',
    assignee: 'EMP-013',
  },
  // PaperKite (B11)
  {
    name: 'PaperKite Customer Support',
    processType: 'CS',
    calendar: 'Sundays and holidays off',
    minStaff: 1,
    shift: '09:00-18:00',
    assignee: 'EMP-014',
  },
  // Nimbu Labs (B12)
  {
    name: 'Nimbu Labs Customer Support',
    processType: 'CS',
    calendar: 'Sundays and holidays off',
    minStaff: 1,
    shift: '09:00-18:00',
    assignee: 'EMP-015',
  },
  // TerraTrail (B13)
  {
    name: 'TerraTrail Customer Support',
    processType: 'CS',
    calendar: 'Every day including holidays',
    minStaff: 1,
    shift: '09:00-18:00',
    assignee: 'EMP-016',
  },
  // CuddleCo (B14)
  {
    name: 'CuddleCo Customer Support',
    processType: 'CS',
    calendar: 'Every day including holidays',
    minStaff: 1,
    shift: '09:00-18:00',
    assignee: 'EMP-017',
  },
  // ZenWear (B15)
  {
    name: 'ZenWear Customer Support',
    processType: 'CS',
    calendar: 'Every day including holidays',
    minStaff: 1,
    shift: '09:00-18:00',
    assignee: 'EMP-018',
  },
] as const;

// ========================================
// Requirement overrides (4)
// ========================================
export const requirementOverrides = [
  {
    process: 'Kaya Care NDR',
    scope: 'WEEKDAY',
    weekday: 6,
    operates: false,
    minStaff: null,
    reason: 'NDR closed on Saturdays',
  },
  {
    process: 'Kaya Care ACC',
    scope: 'DATE',
    date: '2026-12-25',
    operates: true,
    minStaff: 1,
    reason: 'Year-end sale day',
  },
  {
    process: 'GlowMint CS',
    scope: 'DATE',
    date: '2026-12-31',
    operates: null,
    minStaff: 2,
    reason: 'Year-end support (infeasible with one employee)',
  },
  {
    process: 'Rootly ACC',
    scope: 'DATE',
    date: '2026-12-24',
    operates: false,
    minStaff: null,
    reason: 'Office closed on Christmas Eve',
  },
] as const;

// ========================================
// Holidays (3)
// ========================================
export const holidays = [
  { date: '2026-12-25', name: 'Winter Festival' },
  { date: '2027-01-01', name: "New Year's Day" },
  { date: '2027-01-26', name: 'Republic Day' },
] as const;

// ========================================
// Leaves (10 records: 5 approved, 3 requested, 1 rejected, 1 cancelled)
// ========================================
export const leaves = [
  // Approved leaves (5)
  {
    employeeCode: 'EMP-007',
    from: '2026-12-10',
    to: '2026-12-10',
    status: 'APPROVED',
    reason: 'Family function',
  },
  {
    employeeCode: 'EMP-001',
    from: '2026-12-15',
    to: '2026-12-15',
    status: 'APPROVED',
    reason: 'Medical leave',
  },
  {
    employeeCode: 'EMP-012',
    from: '2026-12-06',
    to: '2026-12-06',
    status: 'APPROVED',
    reason: 'Personal work',
  },
  {
    employeeCode: 'EMP-006',
    from: '2026-12-13',
    to: '2026-12-13',
    status: 'APPROVED',
    reason: 'Personal work',
  },
  {
    employeeCode: 'EMP-013',
    from: '2026-12-25',
    to: '2026-12-25',
    status: 'APPROVED',
    reason: 'Festival',
  },
  // Requested leaves (3) - ignored by roster
  {
    employeeCode: 'EMP-020',
    from: '2026-12-17',
    to: '2026-12-17',
    status: 'REQUESTED',
    reason: 'Family event',
  },
  {
    employeeCode: 'EMP-021',
    from: '2026-12-18',
    to: '2026-12-18',
    status: 'REQUESTED',
    reason: 'Exam',
  },
  {
    employeeCode: 'EMP-010',
    from: '2026-12-22',
    to: '2026-12-23',
    status: 'REQUESTED',
    reason: 'Travel',
  },
  // Rejected (1) - ignored
  { employeeCode: 'EMP-017', from: '2026-12-28', to: '2026-12-28', status: 'REJECTED', reason: '' },
  // Cancelled (1) - ignored
  {
    employeeCode: 'EMP-018',
    from: '2026-12-29',
    to: '2026-12-29',
    status: 'CANCELLED',
    reason: '',
  },
] as const;

// ========================================
// Comp-offs (3)
// ========================================
export const compOffs = [
  { employeeCode: 'EMP-006', date: '2026-12-06', status: 'APPROVED', reason: '' },
  { employeeCode: 'EMP-013', date: '2026-12-20', status: 'APPROVED', reason: '' },
  { employeeCode: 'EMP-003', date: '2026-12-22', status: 'REQUESTED', reason: '' },
] as const;

// ========================================
// Unavailability (2)
// ========================================
export const unavailabilities = [
  { employeeCode: 'EMP-005', date: '2026-12-18', reason: 'Unwell' },
  { employeeCode: 'EMP-012', date: '2026-12-20', reason: 'Travel' },
] as const;

// ========================================
// Settings (9 keys)
// ========================================
export const settings = {
  weekStartsOn: 1,
  timezone: 'Asia/Kolkata',
  defaultWeeklyOffsPerWeek: 1,
  nonOperatingWeekdaysCountTowardWeeklyOff: true,
  generatorUsesBackupCover: true,
  defaultCoverAllocationPercent: 50,
  maxRepairIterations: 500,
  suggestionsPerConflict: 5,
  autoRepairOnInputChange: false,
} as const;

// ========================================
// Holiday dates list (for quick reference)
// ========================================
export const holidayDates = ['2026-12-25', '2027-01-01', '2027-01-26'];

// ========================================
// Expected baseline after FULL generate for 2026-12:
// ========================================
// - Roster status: DRAFT, revision 1
// - Entries: 34 × 31 = 1054
// - ERROR conflicts (5):
//   1. NO_COVERAGE Bloom & Co CS · 2026-12-10 · cause LEAVE (Nisha Kulkarni)
//   2. NO_COVERAGE Bloom & Co ACC · 2026-12-10 · cause LEAVE (Nisha Kulkarni)
//   3. BELOW_MINIMUM NovaSkin CS · 2026-12-15 · cause LEAVE (Aarav Sharma), available 1 of 2
//   4. NO_COVERAGE Kaya Care NDR · 2026-12-18 · cause UNAVAILABLE (Sana Khan)
//   5. INFEASIBLE_REQUIREMENT GlowMint CS · 2026-12-31 · required 2, assigned 1
// - INFO: 12 SINGLE_POINT_OF_FAILURE (one per single-resource brand)
// - WARNING: 0 or more PREFERENCE_VIOLATED (≤ 5)
// - Fixed offs: Aarav on Sundays, Dev on Sundays, Ananya on Sundays
// - Covers: GENERATED cover assignments on flexible offs for sole employees
