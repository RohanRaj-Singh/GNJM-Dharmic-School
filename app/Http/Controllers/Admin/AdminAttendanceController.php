<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Attendance;
use App\Models\AuditLog;
use App\Models\Section;
use App\Enums\AttendanceStatus;
use App\Services\StudentReport\StudentReportCache;
use App\Support\DivisionTypeResolver;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Inertia\Inertia;
use App\Models\SchoolClass;

class AdminAttendanceController extends Controller
{
    public function __construct(
        private readonly StudentReportCache $reportCache,
    ) {}

    public function index()
    {
        return Inertia::render('Admin/Attendance/Index', [
            'classes' => SchoolClass::select('id', 'name', 'type', 'division')
                ->orderBy('name')
                ->get(),
        ]);
    }

    /* ---------------------------------------------
     | Build attendance grid
     --------------------------------------------- */
    public function grid(Request $request)
    {
        $this->authorize('viewAny', Attendance::class);

        $request->validate([
            'section_id' => 'required|exists:sections,id',
            'year'       => 'required|integer',
            'month'      => 'required|integer|min:1|max:12',
        ]);

        $section = Section::with([
            'schoolClass',
            'studentSections' => fn ($q) => $q->where('status', 'active')->whereNull('transferred_at'),
            'studentSections.student',
        ])->findOrFail($request->section_id);

        $class = $section->schoolClass;

        // Lesson-learned is a Kirtan-only field; the grid day-rule itself is
        // now driven by the class's configured attendance days (Stage B).
        $isKirtan = DivisionTypeResolver::isKirtan(
            $class->type ?? null,
            $class->name ?? null,
            $class->division ?? null,
        );

        $start = Carbon::create($request->year, $request->month, 1);
        $end   = $start->copy()->endOfMonth();

        /* ---------- Days (config-driven) ---------- */
        $days = [];
        for ($d = $start->copy(); $d <= $end; $d->addDay()) {
            $days[] = [
                'date'    => $d->toDateString(),
                'day'     => $d->format('d'),
                'enabled' => $class->isAttendanceDay($d),
            ];
        }

        /* ---------- Students ---------- */
        // One attendance query for the whole grid. The previous loop ran a
        // query per student (N+1), each with a redundant whereHas.
        $attendanceByEnrollment = Attendance::whereIn(
            'student_section_id',
            $section->studentSections->pluck('id')
        )
            ->whereBetween('date', [$start->toDateString(), $end->toDateString()])
            ->get(['student_section_id', 'date', 'status', 'lesson_learned'])
            ->groupBy('student_section_id');

        $students = [];

        foreach ($section->studentSections as $enrollment) {
            $records = ($attendanceByEnrollment[$enrollment->id] ?? collect())
                ->keyBy(fn ($r) => $enrollment->id . '-' . $r->date)
                ->map(fn ($r) => [
                    'status'         => $r->status,
                    'lesson_learned' => $r->lesson_learned,
                ]);

            $students[] = [
                'id'      => $enrollment->id,
                'name'    => $enrollment->student->name,
                'father_name' => $enrollment->student->father_name,
                'records' => $records,
            ];
        }

        return response()->json([
            'is_kirtan' => $isKirtan,
            'days'      => $days,
            'students'  => $students,
        ]);
    }

    /* ---------------------------------------------
     | Save attendance
     --------------------------------------------- */
public function save(Request $request)
{
    $this->authorize('mark', Attendance::class);

    $request->validate([
        'section_id' => 'required|exists:sections,id',
        'year'       => 'required|integer',
        'month'      => 'required|integer|min:1|max:12',
        'records'    => 'array',
    ]);

    $section = Section::with(['studentSections' => fn ($q) => $q->where('status', 'active')->whereNull('transferred_at')])->findOrFail($request->section_id);

    // student_section_id => student_id, so no per-cell student lookup.
    $validIds = $section->studentSections->pluck('student_id', 'id');
    $records = is_array($request->records) ? $request->records : [];
    $affectedStudentIds = [];

    DB::transaction(function () use ($records, $validIds, &$affectedStudentIds) {
        foreach ($records as $key => $payload) {
            if (!is_array($payload)) {
                continue;
            }

            $studentSectionId = null;
            $date = null;

            // New format: [{ student_section_id, date, status, lesson_learned }]
            if (array_key_exists('student_section_id', $payload) || array_key_exists('date', $payload)) {
                $studentSectionId = (string) Arr::get($payload, 'student_section_id', '');
                $date = (string) Arr::get($payload, 'date', '');
            } else {
                // Legacy format: { "studentSectionId-YYYY-MM-DD": { status, lesson_learned } }
                if (!preg_match('/^(\d+)-(\d{4}-\d{2}-\d{2})$/', (string) $key, $matches)) {
                    continue;
                }

                $studentSectionId = $matches[1];
                $date = $matches[2];
            }

            if (!preg_match('/^\d+$/', $studentSectionId) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) {
                Log::warning('[AdminAttendanceController::save] Invalid format:', ['studentSectionId' => $studentSectionId, 'date' => $date]);
                continue;
            }

            $enrollmentId = (int) $studentSectionId;

            // 🔐 HARD SAFETY
            if (!isset($validIds[$enrollmentId])) {
                continue; // ⛔ ignore instead of 403
            }

            if (!array_key_exists('status', $payload)) {
                continue;
            }

            $status = $payload['status'];
            $studentId = (int) $validIds[$enrollmentId];

            if ($status === null) {
                Attendance::where([
                    'student_section_id' => $studentSectionId,
                    'date' => $date,
                ])->delete();
                $affectedStudentIds[$studentId] = true;
                continue;
            }

            if (!in_array($status, AttendanceStatus::values(), true)) {
                continue;
            }

            Attendance::updateOrCreate(
                [
                    'student_section_id' => $studentSectionId,
                    'date'               => $date,
                ],
                [
                    'student_id'     => $studentId,
                    'status'         => $status,
                    'lesson_learned' => $status === 'present'
                        ? (bool) ($payload['lesson_learned'] ?? false)
                        : null,
                    'lesson_note'    =>
                        !empty($payload['lesson_note'])
                            ? $payload['lesson_note']
                            : null,
                ]
            );

            $affectedStudentIds[$studentId] = true;
        }
    });

    foreach (array_keys($affectedStudentIds) as $sid) {
        $this->reportCache->forget((int) $sid);
    }

    AuditLog::record(AuditLog::ACTION_ATTENDANCE_MARKED, null, [
        'section_id' => (int) $request->section_id,
        'year'       => (int) $request->year,
        'month'      => (int) $request->month,
        'records'    => count($records),
    ]);

    return response()->json(['success' => true]);
}

}
