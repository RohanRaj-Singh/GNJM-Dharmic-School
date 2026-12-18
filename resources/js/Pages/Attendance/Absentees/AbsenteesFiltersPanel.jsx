import { useEffect, useRef } from "react";
import { SlidersHorizontal, X } from "lucide-react";

import { FilterField, FilterSelect } from "@/Components/FilterBar";
import { formatDateInputValue, formatRangeLabel } from "./utils";

function DatePresets({ onDatePreset }) {
  const presets = [
    {
      label: "Last 7 days",
      getRange: () => {
        const end = new Date();
        end.setDate(end.getDate() - 1);
        const start = new Date();
        start.setDate(start.getDate() - 7);
        return { start: formatDateInputValue(start), end: formatDateInputValue(end) };
      },
    },
    {
      label: "Last 30 days",
      getRange: () => {
        const end = new Date();
        end.setDate(end.getDate() - 1);
        const start = new Date();
        start.setDate(start.getDate() - 30);
        return { start: formatDateInputValue(start), end: formatDateInputValue(end) };
      },
    },
    {
      label: "This month",
      getRange: () => {
        const now = new Date();
        const start = new Date(now.getFullYear(), now.getMonth(), 1);
        const end = new Date();
        end.setDate(end.getDate() - 1);
        return { start: formatDateInputValue(start), end: formatDateInputValue(end) };
      },
    },
  ];

  return (
    <div className="flex flex-wrap gap-2">
      {presets.map((preset) => {
        const range = preset.getRange();
        return (
          <button
            key={preset.label}
            type="button"
            onClick={() => onDatePreset(range.start, range.end)}
            className="text-xs px-3 py-1.5 rounded-full border border-gray-300 text-gray-600 hover:bg-gray-100 hover:border-gray-400 transition-colors min-h-[44px]"
          >
            {preset.label}
          </button>
        );
      })}
    </div>
  );
}

function ActiveFilterChips({ chips }) {
  if (!chips.length) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {chips.map((chip, i) => (
        <span
          key={i}
          className="inline-flex items-center gap-1 text-xs bg-blue-100 text-blue-700 px-2.5 py-1 rounded-full"
        >
          {chip.label}
          <button
            type="button"
            onClick={chip.onClear}
            className="ml-0.5 hover:text-blue-900 min-h-[24px] min-w-[24px] inline-flex items-center justify-center"
            aria-label={`Remove ${chip.label} filter`}
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </span>
      ))}
    </div>
  );
}

export default function AbsenteesFiltersPanel({
  filterOpen,
  onToggleOpen,
  hasActiveFilters,
  startDate,
  endDate,
  classId,
  sectionId,
  classes,
  filteredSections,
  daysCount,
  dateRangeError,
  activeFilterChips = [],
  onStartDateChange,
  onEndDateChange,
  onClassChange,
  onSectionChange,
  onDatePreset,
  onReset,
  onApply,
}) {
  // Escape closes the sheet, focus stays inside it, and the page behind it
  // does not scroll while open.
  const sheetRef = useRef(null);

  useEffect(() => {
    if (!filterOpen) return;

    const getFocusable = () =>
      [
        ...(sheetRef.current?.querySelectorAll(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        ) ?? []),
      ];

    getFocusable()[0]?.focus();

    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        onToggleOpen();
        return;
      }

      if (event.key !== "Tab") return;

      const focusable = getFocusable();
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [filterOpen, onToggleOpen]);

  return (
    <>
      {/* Collapsed summary / trigger */}
      <div className="bg-white border rounded-xl">
        <button
          type="button"
          onClick={onToggleOpen}
          className="w-full min-h-[44px] px-4 py-3 flex items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2 text-left">
            <SlidersHorizontal className="w-5 h-5 text-gray-500" aria-hidden="true" />
            <span>
              <span className="block font-medium text-gray-800">Filters</span>
              <span className="block text-xs text-gray-600">
                {formatRangeLabel(startDate, endDate)} · {daysCount} day
                {daysCount !== 1 ? "s" : ""}
              </span>
            </span>
          </span>
          {hasActiveFilters ? (
            <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">
              Active
            </span>
          ) : null}
        </button>

        {activeFilterChips.length > 0 ? (
          <div className="px-4 pb-3 border-t pt-2">
            <ActiveFilterChips chips={activeFilterChips} />
          </div>
        ) : null}
      </div>

      {/* Mobile-first bottom sheet */}
      {filterOpen ? (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={onToggleOpen}
            aria-hidden="true"
          />

          <div
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-label="Attendance filters"
            className="relative w-full sm:max-w-lg bg-white rounded-t-2xl sm:rounded-2xl max-h-[88vh] flex flex-col"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b">
              <h2 className="font-semibold text-gray-800">Filters</h2>
              <button
                type="button"
                onClick={onToggleOpen}
                aria-label="Close filters"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="p-4 space-y-4 overflow-y-auto">
              <div>
                <p className="text-xs font-medium text-gray-500 mb-2">Date Range</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <FilterField label="From">
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => onStartDateChange(e.target.value)}
                      className={`border rounded px-3 min-h-[44px] text-sm w-full ${
                        dateRangeError ? "border-red-400" : ""
                      }`}
                    />
                  </FilterField>

                  <FilterField label="To">
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => onEndDateChange(e.target.value)}
                      className={`border rounded px-3 min-h-[44px] text-sm w-full ${
                        dateRangeError ? "border-red-400" : ""
                      }`}
                    />
                  </FilterField>
                </div>

                {dateRangeError ? (
                  <p className="text-xs text-red-600 mt-1" role="alert">
                    {dateRangeError}
                  </p>
                ) : (
                  <p className="text-xs text-gray-500 mt-1">
                    {daysCount} day{daysCount !== 1 ? "s" : ""} selected
                  </p>
                )}

                <div className="mt-2">
                  <DatePresets onDatePreset={onDatePreset} />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <FilterField label="Class">
                  <FilterSelect
                    value={classId}
                    onChange={onClassChange}
                    options={classes.map((cls) => ({
                      value: cls.id,
                      label: cls.name,
                    }))}
                    placeholder="All Classes"
                    allValue=""
                    className="border rounded px-3 min-h-[44px] text-sm w-full"
                  />
                </FilterField>

                <FilterField label="Section">
                  <FilterSelect
                    value={sectionId}
                    onChange={onSectionChange}
                    options={filteredSections.map((section) => ({
                      value: section.id,
                      label: section.name,
                    }))}
                    placeholder="All Sections"
                    allValue=""
                    className="border rounded px-3 min-h-[44px] text-sm w-full"
                  />
                </FilterField>
              </div>

              <p className="text-xs text-gray-500">
                Today's absentees are shown in their own tab.
              </p>
            </div>

            <div className="sticky bottom-0 bg-white border-t p-3 flex gap-2">
              <button
                type="button"
                onClick={onReset}
                className="flex-1 min-h-[44px] rounded-lg border border-gray-300 text-gray-700 text-sm font-medium hover:bg-gray-50"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={onApply}
                disabled={Boolean(dateRangeError) || !startDate || !endDate}
                className="flex-1 min-h-[44px] rounded-lg bg-blue-600 text-white text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Apply
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
