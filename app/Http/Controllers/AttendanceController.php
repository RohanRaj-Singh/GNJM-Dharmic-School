<?php

namespace App\Http\Controllers;

use App\Models\Attendance;
use App\Models\AuditLog;
use App\Models\SchoolClass;
use App\Models\Section;
use App\Models\StudentSection;
use App\Services\AbsenteeService;
use App\Services\StudentReport\StudentReportCache;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class AttendanceController extends Controller
{
    public function __construct(
        private readonly StudentReportCache $reportCache,
        private readonly AbsenteeService $absenteeService,
    ) {}

    /**
     * Store or update attendance for a section (per day)
     */
    public function store(Request $request)
    {
        $this->authorize('mark', Attendance::class);

        $validated = $request->validate([
            'section_id' => ['required', 'exists:sections,id'],
            'attendance' => ['required', 'array'],
            'attendance.*.student_id' => ['required', 'exists:students,id'],
            'attendance.*.status' => ['required', 'in:present,absent,leave'],
            'attendance.*.lesson_learned' => ['nullable', 'boolean'],
            'attendance.*.lesson_note' => ['nullable', 'string', 'max:2000'],
        ]);

        $today = Carbon::today();

        // Resolve every enrollment in ONE query. The old loop ran
        // firstOrFail() per student, so a stale enrollment halfway through
        // left the earlier records saved (no transaction) and the day
        // partially marked.
        $studentIds = collect($validated['attendance'])
            ->pluck('student_id')
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->values()
            ->all();

        $enrollments = StudentSection::where('section_id', $validated['section_id'])
            ->whereIn('student_id', $studentIds)
            ->where('status', 'active')
            ->whereNull('transferred_at')
            ->get()
            ->keyBy('student_id');

        // Preserve the old 404 contract for a promoted/removed student,
        // but fail BEFORE writing anything.
        abort_if($enrollments->count() !== count($studentIds), 404);

        DB::transaction(function () use ($validated, $enrollments, $today) {
            foreach ($validated['attendance'] as $record) {
                $studentSection = $enrollments->get((int) $record['student_id']);

                Attendance::updateOrCreate(
                    [
                        'student_section_id' => $studentSection->id,
                        'date' => $today,
                    ],
                    [
                        'status' => $record['status'],
                        'lesson_learned' =>
                            $record['status'] === 'present'
                                ? ($record['lesson_learned'] ?? false)
                                : false,
                        'lesson_note' =>
                            !empty($record['lesson_note'])
                                ? $record['lesson_note']
                                : null,
                    ]
                );
            }
        });

        foreach ($enrollments->pluck('student_id') as $sid) {
            $this->reportCache->forget((int) $sid);
        }

        AuditLog::record(AuditLog::ACTION_ATTENDANCE_MARKED, null, [
            'section_id' => (int) $validated['section_id'],
            'records'    => count($validated['attendance']),
            'date'       => $today->toDateString(),
        ]);

        /**
         * IMPORTANT:
         * Inertia requests must return a redirect or Inertia response
         */
        return redirect()->route('attendance.sections');
    }

    /**
     * Absent & leave register page (was a ~218-line route closure in
     * routes/attendance.php; the pure computation now lives in AbsenteeService).
     */
    public function absentees(Request $request)
    {
        $this->authorize('viewAny', Attendance::class);

        $user = auth()->user();

        $allowedSectionIds = $user->isTeacher()
            ? $user->sections->pluck('id')->all()
            : Section::pluck('id')->all();

        // Get class and section filters
        $classFilter = $request->query('class_id');
        $sectionFilter = $request->query('section_id');
        $studentSearch = $request->query('search', '');

        // Get date range from request, default to yesterday and before
        $today = Carbon::today();
        $yesterday = $today->copy()->subDay();
        $endDate = $yesterday;
        $startDate = $endDate->copy()->subDays(30);

        $requestStart = $request->query('start_date');
        $requestEnd = $request->query('end_date');
        $hasCustomFilter = false;

        if ($requestStart) {
            $startDate = Carbon::parse($requestStart);
            $hasCustomFilter = true;
        }
        if ($requestEnd) {
            $endDate = Carbon::parse($requestEnd);
            $hasCustomFilter = true;
        }

        // Check if today is included in the filter
        // Use explicit check — PHP's (bool) casts string "false" to true
        $includeToday = in_array($request->query('include_today'), ['1', 'true', true], true);

        // Window of attendance rows the page can actually use. Loading the
        // full history per enrollment (the old behaviour) grew with every
        // marked day and was filtered down in PHP anyway. Today is always
        // included because the "absent today" panel is independent of the
        // date filter.
        $rangeStart = $today->lt($startDate) ? $today : $startDate;
        $rangeEnd = $today->gt($endDate) ? $today : $endDate;

        // Get available classes and sections for filters
        $classes = SchoolClass::select('id', 'name', 'type')->orderBy('name')->get();
        $sections = Section::with('schoolClass')
            ->whereIn('id', $allowedSectionIds)
            ->orderBy('name')
            ->get();

        $enrollments = StudentSection::with([
            'student',
            'section',
            'schoolClass',
            'attendance' => fn ($q) => $q
                ->whereBetween('date', [$rangeStart->toDateString(), $rangeEnd->toDateString()])
                ->orderByDesc('date'),
        ])
            ->where('status', 'active')
            ->whereNull('transferred_at')
            ->whereIn('section_id', $allowedSectionIds)
            ->get();

        $rows = $this->absenteeService->buildRows(
            enrollments: $enrollments,
            today: $today,
            startDate: $startDate,
            endDate: $endDate,
            includeToday: (bool) $includeToday,
            classFilter: $classFilter ? (int) $classFilter : null,
            sectionFilter: $sectionFilter ? (int) $sectionFilter : null,
            search: $studentSearch !== '' ? $studentSearch : null,
        );

        return Inertia::render('Attendance/Absentees', [
            'students'       => $rows['students'],
            'today_absentees' => $rows['today_absentees'],
            'classes'        => $classes,
            'sections'       => $sections->map(fn ($s) => [
                'id'         => $s->id,
                'name'       => $s->name,
                'class_id'   => $s->schoolClass->id ?? null,
                'class_name' => $s->schoolClass->name ?? '',
            ]),
            'filters' => [
                'start_date'        => $startDate->toDateString(),
                'end_date'          => $endDate->toDateString(),
                'include_today'     => $includeToday,
                'has_custom_filter' => $hasCustomFilter,
                'class_id'          => $classFilter,
                'section_id'        => $sectionFilter,
                'search'            => $studentSearch,
            ],
        ]);
    }
}
