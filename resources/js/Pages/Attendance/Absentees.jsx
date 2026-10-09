import SimpleLayout from "@/Layouts/SimpleLayout";
import { useEffect, useMemo, useState, useCallback, useRef } from "react";
import { router } from "@inertiajs/react";

import AbsenteesFiltersPanel from "./Absentees/AbsenteesFiltersPanel";
import AbsenteesStudentList from "./Absentees/AbsenteesStudentList";
import TodayAbsenteesPanel from "./Absentees/TodayAbsenteesPanel";
import {
  buildStudentRecords,
  filterAndSortStudentRecords,
  getDayName,
  getDaysCount,
  getDefaultDateRange,
  getFilteredSections,
} from "./Absentees/utils";

// Server-round-tripped filter state (5 fields: dates, include_today, class,
// section). Set on Apply; read back via `filters` prop on next navigation.
const blankServerFilters = (startDate, endDate) => ({
  start_date: startDate,
  end_date: endDate,
  include_today: false,
  class_id: "",
  section_id: "",
});

// UI-only state (6 fields: collapsible panels + per-row sort/search prefs).
// NOTE: Only `expandedStudents` resets on server data change.
const blankUiState = () => ({
  filterOpen: true, // Start open so users see filters
  todayOpen: false,
  expandedStudents: {},
  searchTerm: "",
  sortBy: "days_desc",
  hideZeroAbsentees: false,
  hideZeroLeaves: false,
});

function useDebouncedCallback(callback, delay) {
  const timeoutRef = useRef(null);
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  return useCallback(
    (...args) => {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = setTimeout(() => callbackRef.current(...args), delay);
    },
    [delay]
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

  const isInitialMount = useRef(true);

  const [serverFilters, setServerFilters] = useState(() =>
    blankServerFilters(
      filters.start_date || defaultStartDate,
      filters.end_date || defaultEndDate
    )
  );
  const [ui, setUi] = useState(blankUiState);

  // Re-hydrate server filter state from the next-page props (when the user
  // navigates back/forward or re-applies). UI state is preserved except
  // expandedStudents (which is data-dependent).
  useEffect(() => {
    setServerFilters(
      blankServerFilters(
        filters.start_date || defaultStartDate,
        filters.end_date || defaultEndDate
      )
    );
    setServerFilters((current) => ({
      ...current,
      include_today: !!filters.include_today,
      class_id: filters.class_id || "",
      section_id: filters.section_id || "",
    }));
    // Only reset expandedStudents on data change, preserve everything else
    setUi((current) => ({
      ...current,
      expandedStudents: {},
    }));
    isInitialMount.current = false;
  }, [
    defaultEndDate,
    defaultStartDate,
    filters.class_id,
    filters.end_date,
    filters.include_today,
    filters.section_id,
    filters.start_date,
  ]);

  const { startDate, endDate, includeToday, classId, sectionId } = serverFilters;
  const {
    filterOpen,
    todayOpen,
    expandedStudents,
    searchTerm,
    sortBy,
    hideZeroAbsentees,
    hideZeroLeaves,
  } = ui;

  // Single source of truth for "are any filters user-visible active?".
  const hasActiveFilters = useMemo(
    () =>
      !!filters.has_custom_filter ||
      includeToday ||
      !!classId ||
      !!sectionId,
    [filters.has_custom_filter, includeToday, classId, sectionId]
  );

  const daysCount = useMemo(() => getDaysCount(startDate, endDate), [startDate, endDate]);
  const dateRangeError =
    startDate && endDate && daysCount === 0
      ? "To Date must be the same as or after From Date."
      : "";

  const filteredSections = useMemo(
    () => getFilteredSections(sections, classId),
    [sections, classId]
  );

  const studentRecords = useMemo(() => buildStudentRecords(students), [students]);

  const visibleStudentRecords = useMemo(
    () =>
      filterAndSortStudentRecords({
        studentRecords,
        searchTerm,
        sortBy,
        hideZeroAbsentees,
        hideZeroLeaves,
      }),
    [hideZeroAbsentees, hideZeroLeaves, searchTerm, sortBy, studentRecords]
  );

  const setField = (field, value) =>
    setServerFilters((current) => ({ ...current, [field]: value }));

  const setUiField = (field, value) =>
    setUi((current) => ({ ...current, [field]: value }));

  // Navigate to server with current filters. Used by both immediate and
  // debounced paths.
  const navigateToFilters = useCallback(
    (overrides = {}) => {
      if (isInitialMount.current) return;

      const params = {
        start_date: overrides.start_date ?? startDate,
        end_date: overrides.end_date ?? endDate,
        include_today: overrides.include_today ?? (includeToday ? "1" : "0"),
        class_id: (overrides.class_id ?? classId) || undefined,
        section_id: (overrides.section_id ?? sectionId) || undefined,
      };

      router.get("/attendance/absentees", params, {
        preserveState: true,
        preserveScroll: true,
        replace: true,
      });
    },
    [startDate, endDate, includeToday, classId, sectionId]
  );

  // Debounced version for date changes (500ms)
  const debouncedNavigate = useDebouncedCallback(navigateToFilters, 500);

  // Immediate apply for class/section/includeToday changes
  const applyFilterImmediate = useCallback(
    (overrides = {}) => {
      if (dateRangeError) return;
      navigateToFilters(overrides);
    },
    [dateRangeError, navigateToFilters]
  );

  // Date change handlers — update local state immediately for visual feedback,
  // then debounce the server round-trip.
  const handleStartDateChange = useCallback(
    (value) => {
      setField("start_date", value);
      const newDays = getDaysCount(value, endDate);
      if (value && endDate && newDays > 0) {
        debouncedNavigate({ start_date: value });
      }
    },
    [endDate, debouncedNavigate]
  );

  const handleEndDateChange = useCallback(
    (value) => {
      setField("end_date", value);
      const newDays = getDaysCount(startDate, value);
      if (startDate && value && newDays > 0) {
        debouncedNavigate({ end_date: value });
      }
    },
    [startDate, debouncedNavigate]
  );

  const handleClassChange = useCallback(
    (value) => {
      setField("class_id", value);
      setField("section_id", "");
      if (!dateRangeError) {
        navigateToFilters({ class_id: value, section_id: "" });
      }
    },
    [dateRangeError, navigateToFilters]
  );

  const handleSectionChange = useCallback(
    (value) => {
      setField("section_id", value);
      if (!dateRangeError) {
        navigateToFilters({ section_id: value });
      }
    },
    [dateRangeError, navigateToFilters]
  );

  const handleIncludeTodayChange = useCallback(
    (value) => {
      setField("include_today", value);
      if (!dateRangeError) {
        navigateToFilters({ include_today: value ? "1" : "0" });
      }
    },
    [dateRangeError, navigateToFilters]
  );

  const handleDatePreset = useCallback(
    (start, end) => {
      setField("start_date", start);
      setField("end_date", end);
      if (!dateRangeError) {
        navigateToFilters({ start_date: start, end_date: end });
      }
    },
    [dateRangeError, navigateToFilters]
  );

  const resetFilter = useCallback(() => {
    const { startDate: nextStartDate, endDate: nextEndDate } = getDefaultDateRange();
    setServerFilters(blankServerFilters(nextStartDate, nextEndDate));
    setUi((current) => ({
      ...current,
      expandedStudents: {},
      searchTerm: "",
      sortBy: "days_desc",
      hideZeroAbsentees: false,
      hideZeroLeaves: false,
    }));

    router.get("/attendance/absentees", {}, {
      preserveState: false,
      preserveScroll: true,
      replace: true,
    });
  }, []);

  // Active filter summary for chips display
  const activeFilterChips = useMemo(() => {
    const chips = [];
    if (classId) {
      const cls = classes.find((c) => String(c.id) === String(classId));
      chips.push({ label: `Class: ${cls?.name || classId}`, onClear: () => handleClassChange("") });
    }
    if (sectionId) {
      const sec = filteredSections.find((s) => String(s.id) === String(sectionId));
      chips.push({ label: `Section: ${sec?.name || sectionId}`, onClear: () => handleSectionChange("") });
    }
    if (includeToday) {
      chips.push({ label: "Including Today", onClear: () => handleIncludeTodayChange(false) });
    }
    return chips;
  }, [classId, sectionId, includeToday, classes, filteredSections, handleClassChange, handleSectionChange, handleIncludeTodayChange]);

  return (
    <SimpleLayout title="Attendance - Absent & Leave Register">
      <div className="space-y-4">
        {/* Filter Panel */}
        <AbsenteesFiltersPanel
          filterOpen={filterOpen}
          onToggleOpen={() => setUiField("filterOpen", !filterOpen)}
          hasActiveFilters={hasActiveFilters}
          startDate={startDate}
          endDate={endDate}
          classId={classId}
          sectionId={sectionId}
          includeToday={includeToday}
          classes={classes}
          filteredSections={filteredSections}
          daysCount={daysCount}
          dateRangeError={dateRangeError}
          activeFilterChips={activeFilterChips}
          onStartDateChange={handleStartDateChange}
          onEndDateChange={handleEndDateChange}
          onClassChange={handleClassChange}
          onSectionChange={handleSectionChange}
          onIncludeTodayChange={handleIncludeTodayChange}
          onDatePreset={handleDatePreset}
          onReset={resetFilter}
        />

        {/* Today's Absentees — Promoted to top for visibility */}
        <TodayAbsenteesPanel
          students={today_absentees}
          isOpen={todayOpen}
          onToggle={() => setUiField("todayOpen", !todayOpen)}
        />

        {/* Summary Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <p className="text-sm text-gray-600">
            {daysCount > 0 && (
              <span>
                {daysCount} day{daysCount !== 1 ? "s" : ""} ({startDate} to {endDate})
              </span>
            )}
            {dateRangeError && (
              <span className="text-red-600">{dateRangeError}</span>
            )}
          </p>
          <p className="text-sm font-medium text-gray-700">
            {visibleStudentRecords.length} student{visibleStudentRecords.length !== 1 ? "s" : ""}
          </p>
        </div>

        {/* Student List */}
        <AbsenteesStudentList
          records={visibleStudentRecords}
          searchTerm={searchTerm}
          sortBy={sortBy}
          hideZeroAbsentees={hideZeroAbsentees}
          hideZeroLeaves={hideZeroLeaves}
          expandedStudents={expandedStudents}
          onSearchChange={(value) => setUiField("searchTerm", value)}
          onSortChange={(value) => setUiField("sortBy", value)}
          onHideZeroAbsenteesChange={(value) => setUiField("hideZeroAbsentees", value)}
          onHideZeroLeavesChange={(value) => setUiField("hideZeroLeaves", value)}
          onToggleStudent={(studentKey) =>
            setUiField("expandedStudents", {
              ...expandedStudents,
              [studentKey]: !expandedStudents[studentKey],
            })
          }
          getDayName={getDayName}
        />

        {visibleStudentRecords.length === 0 && (!today_absentees || today_absentees.length === 0) && (
          <p className="text-center text-sm text-gray-500 py-8">No absent or leave records found</p>
        )}
      </div>
    </SimpleLayout>
  );
}