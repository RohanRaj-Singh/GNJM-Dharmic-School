import SimpleLayout from "@/Layouts/SimpleLayout";
import { router } from "@inertiajs/react";
import { useRef, useState } from "react";

import AttendanceMarkPage from "./AttendanceMarkPage";
import AttendanceSummaryPage from "./AttendanceSummaryPage";
import { division as resolveDivision } from "@/utils/divisionType";

export default function Mark({
  section,
  existingAttendance = [],
}) {
  const parseLessonLearned = (value) => {
    if (typeof value === "boolean") return value;
    if (typeof value === "number") return value === 1;
    if (typeof value === "string") {
      const v = value.trim().toLowerCase();
      return v === "1" || v === "true";
    }
    return false;
  };

  // 3-arg resolver (with explicit `classes.division`) — see
  // class-rename-bucket-lock. Honors the seam before falling back to name/type.
  const divisionKey = resolveDivision(
    section.school_class?.type,
    section.school_class?.name,
    section.school_class?.division
  );
  const now = new Date();
  const dayLabel = now.toLocaleDateString(undefined, { weekday: "long" });
  const dateLabel = now.toLocaleDateString(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const normalizeExisting = (r) => ({
    student_section_id: r.student_section_id,
    student_id: r.student_section?.student?.id,
    name: r.student_section?.student?.name ?? "Unknown",
    father_name: r.student_section?.student?.father_name ?? null,
    status: r.status ?? "present",
    lesson_learned: parseLessonLearned(r.lesson_learned),
    lesson_note: r.lesson_note ?? "",
  });

  const normalizeFresh = (ss) => ({
    student_section_id: ss.id,
    student_id: ss.student.id,
    name: ss.student.name,
    father_name: ss.student.father_name ?? null,
    status: "present",
    lesson_learned: false,
    lesson_note: "",
  });

  const normalizeChange = (changes) => {
    const updated = { ...changes };
    // lesson_learned forced off for absent/leave
    if (updated.status === "absent" || updated.status === "leave") {
      updated.lesson_learned = false;
    }
    return updated;
  };

  const sortRecordsByName = (rows) =>
    [...rows].sort((a, b) =>
      String(a.name ?? "").localeCompare(String(b.name ?? ""), undefined, {
        sensitivity: "base",
      })
    );

  const serializeRecords = (rows) =>
    JSON.stringify(
      rows.map((row) => ({
        student_id: row.student_id,
        status: row.status,
        lesson_learned: !!row.lesson_learned,
        lesson_note: row.lesson_note ?? "",
      }))
    );

  // The summary must always cover the whole class. Saved records only tell
  // us the status of students who were already marked today; students
  // enrolled later (or never marked) must still appear. Merge the current
  // roster with today's saved records, keyed by student.
  const buildInitialRecords = () => {
    const savedByStudent = new Map();
    existingAttendance
      .map(normalizeExisting)
      .filter((r) => r.student_id)
      .forEach((r) => savedByStudent.set(String(r.student_id), r));

    const rosterByStudent = new Map();
    for (const ss of section.student_sections ?? []) {
      const fresh = normalizeFresh(ss);
      rosterByStudent.set(String(fresh.student_id), fresh);
    }

    return sortRecordsByName(
      [...rosterByStudent.entries()].map(([studentId, fresh]) => {
        const saved = savedByStudent.get(studentId);
        if (!saved) return fresh;
        // Keep the current enrollment id (lesson-notes + save target) and
        // only carry over the saved status fields.
        return {
          ...fresh,
          status: saved.status,
          lesson_learned: saved.lesson_learned,
          lesson_note: saved.lesson_note,
        };
      })
    );
  };

  const initialRecords = buildInitialRecords();

  const [records, setRecords] = useState(() =>
    initialRecords
  );
  const initialSnapshotRef = useRef(serializeRecords(initialRecords));

  const [mode, setMode] = useState(
    existingAttendance.length > 0 ? "summary" : "mark"
  );

  const hasUnsavedChanges =
    serializeRecords(records) !== initialSnapshotRef.current;

  const [index, setIndex] = useState(0);

  const updateCurrent = (changes) => {
    setRecords((prev) =>
      prev.map((r, i) => (i === index ? { ...r, ...normalizeChange(changes) } : r))
    );
  };

  const updateRecord = (studentId, changes) => {
    setRecords((prev) =>
      prev.map((r) =>
        r.student_id === studentId ? { ...r, ...normalizeChange(changes) } : r
      )
    );
  };

  const saveAttendance = () => {
    router.post(
      "/attendance",
      {
        section_id: section.id,
        attendance: records,
      },
      {
        onSuccess: () => {
          router.visit("/attendance/sections");
        },
      }
    );
  };

return (
    <SimpleLayout
      title="Mark Attendance"
      hasUnsavedChanges={hasUnsavedChanges}
      alwaysConfirmLeave={true}
      backRoute="/attendance/sections"
      homeRoute="/attendance/sections"
    >
      <h2 className="font-semibold text-gray-800 mb-2 text-center">
        {section.school_class.name} - {section.name}
      </h2>
      <p className="text-center text-xs text-gray-500 mb-4">
        {dayLabel}, {dateLabel}
      </p>

      {records.length === 0 && (
        <p className="text-center text-gray-500">
          No students found in this section
        </p>
      )}

      {mode === "mark" && records.length > 0 && (
        <AttendanceMarkPage
          records={records}
          index={index}
          setIndex={setIndex}
          divisionKey={divisionKey}
          updateCurrent={updateCurrent}
          onFinish={() => setMode("summary")}
        />
      )}

      {mode === "summary" && records.length > 0 && (
        <>
          <button
            onClick={() => {
              setIndex(0);
              setMode("mark");
            }}
            className="w-full mb-3 py-2 rounded-lg border border-gray-300 bg-white text-gray-700 text-sm"
          >
            Edit / continue marking ({records.length} students)
          </button>
          <AttendanceSummaryPage
            records={records}
            divisionKey={divisionKey}
            updateRecord={updateRecord}
            onSave={saveAttendance}
          />
        </>
      )}
    </SimpleLayout>
  );
}
