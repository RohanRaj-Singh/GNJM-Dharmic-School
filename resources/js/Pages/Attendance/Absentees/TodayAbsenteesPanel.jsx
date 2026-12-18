import { CalendarX2 } from "lucide-react";

export default function TodayAbsenteesPanel({ students = [] }) {
  return (
    <div className="bg-white border rounded-xl overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 border-b bg-red-50">
        <div className="flex items-center gap-2">
          <CalendarX2 className="w-5 h-5 text-red-600" aria-hidden="true" />
          <span className="font-medium text-red-800">Absent today</span>
        </div>
        <span className="text-xs bg-red-600 text-white px-2 py-0.5 rounded-full">
          {students.length}
        </span>
      </div>

      {students.length === 0 ? (
        <p className="px-4 py-6 text-sm text-gray-600 text-center">
          Everyone is marked present today.
        </p>
      ) : (
        <ul className="divide-y">
          {students.map((student) => (
            <li
              key={`${student.id}-${student.section}`}
              className="flex items-center justify-between gap-3 px-4 py-3"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-gray-900 truncate">
                  {student.name}
                </p>
                <p className="text-xs text-gray-600 truncate">
                  S/o {student.father_name || "—"} · {student.section}
                </p>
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
