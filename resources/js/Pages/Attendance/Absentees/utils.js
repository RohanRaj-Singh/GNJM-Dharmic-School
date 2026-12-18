export const DEFAULT_LOOKBACK_DAYS = 30;

const DATE_INPUT_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function formatDateInputValue(date) {
  return DATE_INPUT_FORMATTER.format(date);
}

export function getDefaultDateRange() {
  const start = new Date();
  start.setDate(start.getDate() - DEFAULT_LOOKBACK_DAYS);

  const end = new Date();
  end.setDate(end.getDate() - 1);

  return {
    startDate: formatDateInputValue(start),
    endDate: formatDateInputValue(end),
  };
}

export function getDaysCount(startDate, endDate) {
  const start = new Date(startDate);
  const end = new Date(endDate);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return 0;
  }

  const diff = Math.ceil((end - start) / (1000 * 60 * 60 * 24)) + 1;
  return Math.max(diff, 0);
}

export function getDayName(dateStr) {
  const date = parseDateOnly(dateStr);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return date.toLocaleDateString("en-US", { weekday: "short" });
}

export function getTimestamp(dateStr) {
  const timestamp = new Date(dateStr).getTime();
  return Number.isNaN(timestamp) ? 0 : timestamp;
}

// Parse "YYYY-MM-DD" as a local calendar date. `new Date("2026-08-11")` is
// UTC and can render as the previous day in negative-offset timezones.
function parseDateOnly(value) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    return new Date(`${value.slice(0, 10)}T00:00:00`);
  }
  return new Date(value);
}

/** "11 Dec" (adds the year only when it is not the current year). */
export function formatShortDate(dateStr) {
  const date = parseDateOnly(dateStr);
  if (Number.isNaN(date.getTime())) return dateStr || "-";

  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

/** "12 Nov – 11 Dec 2026" for the applied period. */
export function formatRangeLabel(startDate, endDate) {
  const start = parseDateOnly(startDate);
  const end = parseDateOnly(endDate);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return `${startDate || "-"} – ${endDate || "-"}`;
  }

  const sameYear = start.getFullYear() === end.getFullYear();
  const startLabel = start.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  });
  const endLabel = end.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  return `${startLabel} – ${endLabel}`;
}

export function buildStudentRecords(students = []) {
  return students.map((student) => {
    const absentDates = (student.all_absent_dates || []).map((date) => ({
      date,
      type: "Absent",
      sortValue: getTimestamp(date),
    }));
    const leaveDates = (student.all_leave_dates || []).map((date) => ({
      date,
      type: "Leave",
      sortValue: getTimestamp(date),
    }));
    const allDates = [...absentDates, ...leaveDates].sort(
      (a, b) => b.sortValue - a.sortValue
    );

    // The backend ships class/section separately; fall back to splitting the
    // legacy combined label for older payloads.
    const [fallbackClass, fallbackSection] = String(student.section || "").split(" - ");

    return {
      ...student,
      recordKey: `${student.id}-${student.section || "no-section"}`,
      class_name: student.class_name || fallbackClass || "",
      section_name: student.section_name || fallbackSection || "",
      absentCount: absentDates.length,
      leaveCount: leaveDates.length,
      totalCount: absentDates.length + leaveDates.length,
      latestDate: allDates[0]?.date || null,
      latestDateValue: allDates[0]?.sortValue || 0,
      allDates,
    };
  });
}

export function getFilteredSections(sections = [], classId) {
  const pool = !classId
    ? sections
    : sections.filter((section) => String(section.class_id) === String(classId));

  return [...pool].sort((a, b) =>
    String(a.name || "").localeCompare(String(b.name || ""), undefined, {
      sensitivity: "base",
    })
  );
}

const SEVERITY = {
  absent_3_plus: { rank: 0, label: "3+ days absent", tone: "danger" },
  absent_2: { rank: 1, label: "2 days absent", tone: "danger" },
  absent_1: { rank: 2, label: "1 day absent", tone: "danger" },
  leave_2_plus: { rank: 3, label: "On leave 2+ days", tone: "warning" },
  leave_1: { rank: 4, label: "On leave", tone: "warning" },
  clear: { rank: 5, label: "No absences", tone: "muted" },
};

export function getSeverity(category) {
  if (SEVERITY[category]) return SEVERITY[category];
  return {
    rank: 5,
    label: category ? String(category).replaceAll("_", " ") : "No absences",
    tone: "muted",
  };
}

export function summarizeRecords(records = []) {
  return records.reduce(
    (acc, record) => {
      if (record.totalCount > 0) acc.needsAttention += 1;
      if (record.category === "absent_3_plus") acc.critical += 1;
      acc.absent += record.absentCount;
      acc.leave += record.leaveCount;
      return acc;
    },
    { needsAttention: 0, critical: 0, absent: 0, leave: 0 }
  );
}

export function sortStudentRecords(records, sortBy) {
  const compareNames = (a, b) =>
    String(a.name || "").localeCompare(String(b.name || ""), undefined, {
      sensitivity: "base",
    });

  return [...records].sort((a, b) => {
    if (sortBy === "name_asc") return compareNames(a, b);
    if (sortBy === "name_desc") return compareNames(b, a);

    if (sortBy === "absent_desc") {
      if (b.absentCount !== a.absentCount) return b.absentCount - a.absentCount;
      if (b.leaveCount !== a.leaveCount) return b.leaveCount - a.leaveCount;
      if (b.latestDateValue !== a.latestDateValue) return b.latestDateValue - a.latestDateValue;
      return compareNames(a, b);
    }

    // Default: severity (3+ absent first), then most recent, then name.
    const rankA = getSeverity(a.category).rank;
    const rankB = getSeverity(b.category).rank;
    if (rankA !== rankB) return rankA - rankB;
    if (b.latestDateValue !== a.latestDateValue) return b.latestDateValue - a.latestDateValue;
    return compareNames(a, b);
  });
}

export function filterAndSortStudentRecords({
  studentRecords,
  searchTerm,
  sortBy,
  onlyWithIncidents,
}) {
  const needle = searchTerm.trim().toLowerCase();

  const filtered = studentRecords.filter((student) => {
    // Watchlist default: only students who actually have an absent/leave day.
    // While searching we look through the whole roster so a clear student can
    // still be found.
    if (onlyWithIncidents && student.totalCount === 0) return false;
    if (!needle) return true;

    const haystack = [
      student.name,
      student.father_name,
      student.section,
      student.class_name,
      student.section_name,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return haystack.includes(needle);
  });

  return sortStudentRecords(filtered, sortBy);
}
