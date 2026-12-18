import { useMemo, useState } from "react";
import { CalendarX2 } from "lucide-react";

import SearchInput from "@/Components/SearchInput";

function uniqueBy(items, keyFn) {
  const map = new Map();
  for (const item of items) {
    const key = keyFn(item);
    if (key != null && !map.has(key)) map.set(key, item);
  }
  return [...map.values()];
}

export default function TodayAbsenteesPanel({ students = [] }) {
  const [search, setSearch] = useState("");
  const [classId, setClassId] = useState("");
  const [sectionId, setSectionId] = useState("");

  const classOptions = useMemo(
    () =>
      uniqueBy(students, (student) => student.class_id).map((student) => ({
        id: student.class_id,
        name: student.class_name,
      })),
    [students]
  );

  // Guard against a selection that disappeared after the server data changed.
  const activeClassId = classOptions.some((c) => String(c.id) === String(classId))
    ? classId
    : "";

  const sectionOptions = useMemo(
    () =>
      uniqueBy(
        students.filter(
          (student) =>
            !activeClassId || String(student.class_id) === String(activeClassId)
        ),
        (student) => student.section_id
      ).map((student) => ({
        id: student.section_id,
        name: student.section_name,
      })),
    [students, activeClassId]
  );

  const activeSectionId = sectionOptions.some(
    (s) => String(s.id) === String(sectionId)
  )
    ? sectionId
    : "";

  const filteredStudents = useMemo(() => {
    const term = search.trim().toLowerCase();

    return students.filter((student) => {
      if (
        activeClassId &&
        String(student.class_id) !== String(activeClassId)
      ) {
        return false;
      }
      if (
        activeSectionId &&
        String(student.section_id) !== String(activeSectionId)
      ) {
        return false;
      }
      if (!term) return true;

      return [
        student.name,
        student.father_name,
        student.class_name,
        student.section_name,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(term);
    });
  }, [students, search, activeClassId, activeSectionId]);

  const hasLocalFilters =
    search.trim() !== "" || activeClassId !== "" || activeSectionId !== "";

  const clearFilters = () => {
    setSearch("");
    setClassId("");
    setSectionId("");
  };

  return (
    <div className="bg-white border rounded-xl overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b bg-red-50">
        <div className="flex items-center gap-2">
          <CalendarX2 className="w-5 h-5 text-red-600" aria-hidden="true" />
          <span className="font-medium text-red-800">Absent today</span>
        </div>
        <span className="text-xs bg-red-600 text-white px-2 py-0.5 rounded-full">
          {hasLocalFilters
            ? `${filteredStudents.length}/${students.length}`
            : students.length}
        </span>
      </div>

      {students.length > 0 ? (
        <div className="p-3 border-b space-y-2">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search today's absentees"
            className="border rounded-lg px-3 min-h-[44px] text-sm w-full"
          />

          <div className="grid grid-cols-2 gap-2">
            <select
              value={activeClassId}
              onChange={(e) => {
                setClassId(e.target.value);
                setSectionId("");
              }}
              aria-label="Filter today's absentees by class"
              className="border rounded-lg px-3 min-h-[44px] text-sm bg-white"
            >
              <option value="">All classes</option>
              {classOptions.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                </option>
              ))}
            </select>

            <select
              value={activeSectionId}
              onChange={(e) => setSectionId(e.target.value)}
              aria-label="Filter today's absentees by section"
              className="border rounded-lg px-3 min-h-[44px] text-sm bg-white"
            >
              <option value="">All sections</option>
              {sectionOptions.map((section) => (
                <option key={section.id} value={section.id}>
                  {section.name}
                </option>
              ))}
            </select>
          </div>

          {hasLocalFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-medium text-blue-700 min-h-[32px]"
            >
              Clear filters
            </button>
          ) : null}
        </div>
      ) : null}

      {students.length === 0 ? (
        <p className="px-4 py-6 text-sm text-gray-600 text-center">
          No one is marked absent today.
        </p>
      ) : filteredStudents.length === 0 ? (
        <div className="px-4 py-6 text-center">
          <p className="text-sm text-gray-600">
            No students match these filters.
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="text-xs font-medium text-blue-700 mt-2 min-h-[32px]"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <ul className="divide-y">
          {filteredStudents.map((student) => (
            <li
              key={`${student.id}-${student.section_id}`}
              className="flex items-center justify-between gap-3 px-4 py-3"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-gray-900 truncate">
                  {student.name}
                </p>
                <p className="text-xs text-gray-600 truncate">
                  S/o {student.father_name || "—"}
                </p>
                <div className="flex flex-wrap gap-1.5 mt-1">
                  <span className="text-[11px] bg-gray-100 text-gray-700 px-2 py-0.5 rounded-full">
                    {student.class_name}
                  </span>
                  <span className="text-[11px] bg-gray-100 text-gray-700 px-2 py-0.5 rounded-full">
                    {student.section_name}
                  </span>
                </div>
              </div>
              <span className="shrink-0 text-[11px] font-medium bg-red-100 text-red-700 px-2 py-1 rounded-full">
                Today
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
