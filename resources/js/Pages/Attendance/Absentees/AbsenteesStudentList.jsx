import { useEffect, useState } from "react";
import { Link } from "@inertiajs/react";
import {
  AlertTriangle,
  ChevronDown,
  ExternalLink,
} from "lucide-react";

import SearchInput from "@/Components/SearchInput";
import { formatShortDate, getDayName, getSeverity } from "./utils";

const PAGE_SIZE = 20;

const SEVERITY_TONES = {
  danger: "bg-red-50 text-red-700 border-red-200",
  warning: "bg-amber-50 text-amber-700 border-amber-200",
  muted: "bg-gray-50 text-gray-600 border-gray-200",
};

function DateGroup({ label, dates, tone }) {
  if (dates.length === 0) return null;

  const badge =
    tone === "danger"
      ? "bg-red-50 text-red-700"
      : "bg-amber-50 text-amber-700";

  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-600 mb-1.5">
        {label} ({dates.length})
      </p>
      <div className="flex flex-wrap gap-1.5">
        {dates.map((date) => (
          <span
            key={date}
            className={`inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full ${badge}`}
          >
            {formatShortDate(date)}
            <span className="opacity-70">{getDayName(date)}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function StudentRecordItem({ student }) {
  const [isExpanded, setIsExpanded] = useState(false);

  const severity = getSeverity(student.category);
  const tone = SEVERITY_TONES[severity.tone] ?? SEVERITY_TONES.muted;
  const absentDates = student.allDates
    .filter((item) => item.type === "Absent")
    .map((item) => item.date);
  const leaveDates = student.allDates
    .filter((item) => item.type === "Leave")
    .map((item) => item.date);

  return (
    <div className="border rounded-xl bg-white overflow-hidden">
      <button
        type="button"
        onClick={() => setIsExpanded((open) => !open)}
        aria-expanded={isExpanded}
        className="w-full text-left p-4 min-h-[44px] hover:bg-gray-50"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-semibold text-gray-900 truncate">{student.name}</p>
            <p className="text-xs text-gray-600 truncate">
              S/o {student.father_name || "—"}
            </p>
            <div className="flex flex-wrap gap-1.5 mt-1.5">
              {student.class_name ? (
                <span className="text-[11px] bg-gray-100 text-gray-700 px-2 py-0.5 rounded-full">
                  {student.class_name}
                </span>
              ) : null}
              {student.section_name ? (
                <span className="text-[11px] bg-gray-100 text-gray-700 px-2 py-0.5 rounded-full">
                  {student.section_name}
                </span>
              ) : null}
            </div>
          </div>

          <ChevronDown
            className={`w-5 h-5 shrink-0 text-gray-400 transition-transform ${
              isExpanded ? "rotate-180" : ""
            }`}
            aria-hidden="true"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 mt-3">
          <span
            className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-full border ${tone}`}
          >
            <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
            {severity.label}
          </span>
          <span className="text-xs text-gray-600">
            {student.absentCount} absent · {student.leaveCount} on leave
          </span>
        </div>

        {student.latestDate ? (
          <p className="text-xs text-gray-500 mt-1">
            Last record: {formatShortDate(student.latestDate)}
          </p>
        ) : null}
      </button>

      {isExpanded ? (
        <div className="border-t bg-gray-50 p-4 space-y-3">
          {student.allDates.length === 0 ? (
            <p className="text-sm text-gray-600">
              No absent or leave records in this range.
            </p>
          ) : (
            <>
              <DateGroup label="Absent" dates={absentDates} tone="danger" />
              <DateGroup label="Leave" dates={leaveDates} tone="warning" />
            </>
          )}

          <Link
            href={`/students/${student.id}`}
            className="inline-flex items-center gap-1 text-sm font-medium text-blue-700 min-h-[44px]"
          >
            Open student
            <ExternalLink className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      ) : null}
    </div>
  );
}

export default function AbsenteesStudentList({
  records,
  searchTerm,
  sortBy,
  onSearchChange,
  onSortChange,
}) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // New filter/search result set -> start from the first page again.
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [records]);

  const visibleRecords = records.slice(0, visibleCount);

  return (
    <div className="bg-white border rounded-xl overflow-hidden">
      <div className="p-4 space-y-3">
        <SearchInput
          value={searchTerm}
          onChange={onSearchChange}
          placeholder="Search student, father, or section"
          className="border rounded-lg px-3 min-h-[44px] text-sm w-full"
        />

        <div className="flex items-center justify-between gap-3">
          <label htmlFor="absentees-sort" className="text-xs text-gray-600">
            Sort
          </label>
          <select
            id="absentees-sort"
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value)}
            className="border rounded-lg px-3 min-h-[44px] text-sm bg-white"
          >
            <option value="severity">Severity (default)</option>
            <option value="name_asc">Name A–Z</option>
            <option value="absent_desc">Most absences</option>
          </select>
        </div>

        {records.length === 0 ? (
          <div className="text-center py-6">
            <p className="text-sm text-gray-600">No absences in this period.</p>
            <p className="text-xs text-gray-500 mt-1">
              Try a longer date range or clear the search.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {visibleRecords.map((student) => (
              <StudentRecordItem key={student.recordKey} student={student} />
            ))}

            {visibleCount < records.length ? (
              <button
                type="button"
                onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
                className="w-full min-h-[44px] rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Show {Math.min(PAGE_SIZE, records.length - visibleCount)} more
              </button>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
