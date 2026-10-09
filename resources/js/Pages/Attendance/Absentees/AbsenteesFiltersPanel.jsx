import { FilterField, FilterSelect } from "@/Components/FilterBar";
import { formatDateInputValue } from "./utils";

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
            className="text-xs px-3 py-1.5 rounded-full border border-gray-300 text-gray-600 hover:bg-gray-100 hover:border-gray-400 transition-colors"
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
    <div className="flex flex-wrap gap-2 pt-2">
      {chips.map((chip, i) => (
        <span
          key={i}
          className="inline-flex items-center gap-1 text-xs bg-blue-100 text-blue-700 px-2.5 py-1 rounded-full"
        >
          {chip.label}
          <button
            type="button"
            onClick={chip.onClear}
            className="ml-0.5 hover:text-blue-900"
            aria-label={`Remove ${chip.label} filter`}
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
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
  includeToday,
  classes,
  filteredSections,
  daysCount,
  dateRangeError,
  activeFilterChips = [],
  onStartDateChange,
  onEndDateChange,
  onClassChange,
  onSectionChange,
  onIncludeTodayChange,
  onDatePreset,
  onReset,
}) {
  return (
    <div className="bg-white border rounded-lg overflow-hidden">
      <button
        type="button"
        onClick={onToggleOpen}
        className="w-full flex items-center justify-between px-4 py-3 bg-gray-50 hover:bg-gray-100 transition-colors"
      >
        <div className="flex items-center gap-2">
          <svg className="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
          </svg>
          <span className="font-medium text-gray-700">Filters</span>
          {hasActiveFilters && (
            <span className="text-xs bg-blue-200 text-blue-700 px-2 py-0.5 rounded-full">
              Active
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {hasActiveFilters && filterOpen && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onReset();
              }}
              className="text-xs text-red-600 hover:text-red-800 px-2 py-1 rounded hover:bg-red-50 transition-colors"
            >
              Reset All
            </button>
          )}
          <svg
            className={`w-5 h-5 text-gray-500 transition-transform ${filterOpen ? "rotate-180" : ""}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </div>
      </button>

      {/* Always show active filter chips, even when panel is collapsed */}
      {!filterOpen && activeFilterChips.length > 0 && (
        <div className="px-4 py-2 border-t">
          <ActiveFilterChips chips={activeFilterChips} />
        </div>
      )}

      {filterOpen && (
        <div className="p-4 space-y-4">
          {/* Date Range */}
          <div>
            <p className="text-xs font-medium text-gray-500 mb-2">Date Range</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FilterField label="From">
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => onStartDateChange(e.target.value)}
                  className={`border rounded px-3 py-2 text-sm w-full ${dateRangeError ? "border-red-400" : ""}`}
                />
              </FilterField>

              <FilterField label="To">
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => onEndDateChange(e.target.value)}
                  className={`border rounded px-3 py-2 text-sm w-full ${dateRangeError ? "border-red-400" : ""}`}
                />
              </FilterField>
            </div>
            {dateRangeError ? (
              <p className="text-xs text-red-600 mt-1">{dateRangeError}</p>
            ) : (
              <p className="text-xs text-gray-400 mt-1">
                {daysCount} day{daysCount !== 1 ? "s" : ""} selected
              </p>
            )}
            <div className="mt-2">
              <DatePresets onDatePreset={onDatePreset} />
            </div>
          </div>

          {/* Class & Section */}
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
                className="border rounded px-3 py-2 text-sm w-full"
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
                className="border rounded px-3 py-2 text-sm w-full"
              />
            </FilterField>
          </div>

          {/* Include Today */}
          <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
            <input
              type="checkbox"
              checked={includeToday}
              onChange={(e) => onIncludeTodayChange(e.target.checked)}
              className="w-4 h-4 rounded"
            />
            Include today&apos;s records
          </label>

          {/* Active filter chips (when panel is open) */}
          <ActiveFilterChips chips={activeFilterChips} />
        </div>
      )}
    </div>
  );
}