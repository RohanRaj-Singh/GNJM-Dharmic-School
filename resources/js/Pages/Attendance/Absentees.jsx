import SimpleLayout from "@/Layouts/SimpleLayout";
import { useCallback, useEffect, useMemo, useState } from "react";
import { router } from "@inertiajs/react";

import AbsenteesFiltersPanel from "./Absentees/AbsenteesFiltersPanel";
import AbsenteesStudentList from "./Absentees/AbsenteesStudentList";
import TodayAbsenteesPanel from "./Absentees/TodayAbsenteesPanel";
import {
  buildStudentRecords,
  filterAndSortStudentRecords,
  formatRangeLabel,
  getDaysCount,
  getDefaultDateRange,
  getFilteredSections,
  summarizeRecords,
} from "./Absentees/utils";

const blankFilters = (startDate, endDate) => ({
  start_date: startDate,
  end_date: endDate,
  class_id: "",
  section_id: "",
});

function TabButton({ active, onClick, count, children }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`min-h-[44px] rounded-lg text-sm font-medium transition ${
        active
          ? "bg-white text-gray-900 shadow-sm"
          : "text-gray-600 hover:text-gray-800"
      }`}
    >
      {children}
      <span
        className={`ml-2 text-xs px-2 py-0.5 rounded-full ${
          active ? "bg-blue-100 text-blue-700" : "bg-gray-300 text-gray-700"
        }`}
      >
        {count}
      </span>
    </button>
  );
}

export default function Absentees({
  students = [],
  today_absentees = [],
  classes = [],
  sections = [],
  filters = {},
}) {
  const { startDate: defaultStartDate, endDate: defaultEndDate } = useMemo(
    () => getDefaultDateRange(),
    []
  );

  // Applied filters come from the URL (server props). Edits stay in a local
  // draft until the user taps Apply, so adjusting dates/class costs one
  // request instead of one per field.
  const appliedFilters = useMemo(
    () => ({
      start_date: filters.start_date || defaultStartDate,
      end_date: filters.end_date || defaultEndDate,
      class_id: filters.class_id || "",
      section_id: filters.section_id || "",
    }),
    [
      filters.start_date,
      filters.end_date,
      filters.class_id,
      filters.section_id,
      defaultStartDate,
      defaultEndDate,
    ]
  );

  const [draftFilters, setDraftFilters] = useState(appliedFilters);
  const [filterOpen, setFilterOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [sortBy, setSortBy] = useState("severity");
  const [tab, setTab] = useState(() =>
    today_absentees.length > 0 ? "today" : "watchlist"
  );

  // Back/forward or a chip clear re-hydrates the draft from the URL.
  useEffect(() => {
    setDraftFilters(appliedFilters);
  }, [appliedFilters]);

  const {
    start_date: startDate,
    end_date: endDate,
    class_id: classId,
    section_id: sectionId,
  } = appliedFilters;

  const {
    start_date: draftStartDate,
    end_date: draftEndDate,
    class_id: draftClassId,
    section_id: draftSectionId,
  } = draftFilters;

  const draftDaysCount = getDaysCount(draftStartDate, draftEndDate);
  const dateRangeError =
    draftStartDate && draftEndDate && draftDaysCount === 0
      ? "To Date must be the same as or after From Date."
      : "";

  const hasActiveFilters =
    !!classId ||
    !!sectionId ||
    startDate !== defaultStartDate ||
    endDate !== defaultEndDate;

  const filteredSections = useMemo(
    () => getFilteredSections(sections, draftClassId),
    [sections, draftClassId]
  );

  const studentRecords = useMemo(() => buildStudentRecords(students), [students]);

  const summary = useMemo(
    () => summarizeRecords(studentRecords),
    [studentRecords]
  );

  const visibleStudentRecords = useMemo(
    () =>
      filterAndSortStudentRecords({
        studentRecords,
        searchTerm,
        sortBy,
        // Default view is the watchlist; searching reaches the full roster.
        onlyWithIncidents: searchTerm.trim() === "",
      }),
    [studentRecords, searchTerm, sortBy]
  );

  const setDraftField = (field, value) =>
    setDraftFilters((current) => ({ ...current, [field]: value }));

  const handleClassChange = (value) =>
    setDraftFilters((current) => ({
      ...current,
      class_id: value,
      section_id: "",
    }));

  const navigate = useCallback((next) => {
    router.get(
      "/attendance/absentees",
      {
        start_date: next.start_date,
        end_date: next.end_date,
        class_id: next.class_id || undefined,
        section_id: next.section_id || undefined,
      },
      { preserveState: true, preserveScroll: true, replace: true }
    );
  }, []);

  const handleApply = () => {
    if (dateRangeError) return;
    setFilterOpen(false);
    navigate(draftFilters);
  };

  // Closing without Apply discards unapplied edits, so the collapsed header
  // never shows a range that is not actually active.
  const handleToggleFilters = useCallback(() => {
    if (filterOpen) setDraftFilters(appliedFilters);
    setFilterOpen((open) => !open);
  }, [filterOpen, appliedFilters]);

  const handleReset = () => {
    const { startDate, endDate } = getDefaultDateRange();
    setDraftFilters(blankFilters(startDate, endDate));
    setSearchTerm("");
    setSortBy("severity");
    setFilterOpen(false);

    router.get("/attendance/absentees", {}, {
      preserveState: false,
      preserveScroll: true,
      replace: true,
    });
  };

  const activeFilterChips = useMemo(() => {
    const chips = [];

    if (classId) {
      const cls = classes.find((c) => String(c.id) === String(classId));
      chips.push({
        label: `Class: ${cls?.name || classId}`,
        onClear: () =>
          navigate({ ...appliedFilters, class_id: "", section_id: "" }),
      });
    }

    if (sectionId) {
      const sec = sections.find((s) => String(s.id) === String(sectionId));
      chips.push({
        label: `Section: ${sec?.name || sectionId}`,
        onClear: () => navigate({ ...appliedFilters, section_id: "" }),
      });
    }

    return chips;
  }, [classId, sectionId, classes, sections, navigate, appliedFilters]);

  return (
    <SimpleLayout title="Absent & Leave">
      <div className="space-y-3">
        <AbsenteesFiltersPanel
          filterOpen={filterOpen}
          onToggleOpen={handleToggleFilters}
          hasActiveFilters={hasActiveFilters}
          startDate={draftStartDate}
          endDate={draftEndDate}
          classId={draftClassId}
          sectionId={draftSectionId}
          classes={classes}
          filteredSections={filteredSections}
          daysCount={draftDaysCount}
          dateRangeError={dateRangeError}
          activeFilterChips={activeFilterChips}
          onStartDateChange={(value) => setDraftField("start_date", value)}
          onEndDateChange={(value) => setDraftField("end_date", value)}
          onClassChange={handleClassChange}
          onSectionChange={(value) => setDraftField("section_id", value)}
          onDatePreset={(start, end) =>
            setDraftFilters((current) => ({
              ...current,
              start_date: start,
              end_date: end,
            }))
          }
          onReset={handleReset}
          onApply={handleApply}
        />

        <div
          role="tablist"
          aria-label="Absentee views"
          className="grid grid-cols-2 gap-1 bg-gray-200 p-1 rounded-xl"
        >
          <TabButton
            active={tab === "today"}
            onClick={() => setTab("today")}
            count={today_absentees.length}
          >
            Today
          </TabButton>
          <TabButton
            active={tab === "watchlist"}
            onClick={() => setTab("watchlist")}
            count={summary.needsAttention}
          >
            Watchlist
          </TabButton>
        </div>

        <div role="tabpanel">
          {tab === "today" ? (
            <TodayAbsenteesPanel students={today_absentees} />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-sm">
                <p className="text-gray-600">
                  {summary.needsAttention} need attention
                  {summary.critical > 0
                    ? ` · ${summary.critical} critical`
                    : ""}
                </p>
                <p className="font-medium text-gray-700">
                  {formatRangeLabel(startDate, endDate)}
                </p>
              </div>

              <AbsenteesStudentList
                records={visibleStudentRecords}
                searchTerm={searchTerm}
                sortBy={sortBy}
                onSearchChange={setSearchTerm}
                onSortChange={setSortBy}
              />
            </>
          )}
        </div>
      </div>
    </SimpleLayout>
  );
}
