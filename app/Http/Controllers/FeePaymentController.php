<?php

namespace App\Http\Controllers;

use App\Models\AuditLog;
use App\Models\Fee;
use App\Services\StudentReport\StudentReportCache;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class FeePaymentController extends Controller
{
    public function __construct(
        private readonly StudentReportCache $reportCache,
    ) {}

    public function store(Request $request)
{
    $request->validate([
        'fee_ids' => ['required', 'array', 'min:1'],
        'fee_ids.*' => ['exists:fees,id'],
        // before_or_equal:today — a future-dated payment is almost certainly
        // a typo (you can't collect money tomorrow). See
        // docs/architecture/14-Accountant-Teacher-UI-UX-Audit.md §2.3.
        'collection_date' => ['required', 'date', 'before_or_equal:today'],
    ]);

    $collectionDate = Carbon::parse($request->collection_date, config('app.timezone'))
        ->startOfDay();

    // Dedupe so a repeated id can never create two payments.
    $feeIds = array_values(array_unique($request->fee_ids));

    // Collect distinct student IDs that this write will affect, so we can
    // invalidate their reports in a single pass.
    $studentIds = DB::table('fees')
        ->whereIn('id', $feeIds)
        ->pluck('student_id')
        ->unique()
        ->all();

    $fees = Fee::whereIn('id', $feeIds)->get()->keyBy('id');

    // All-or-nothing: a failure (or a policy denial) halfway through the
    // selected months used to leave a partial collection behind.
    DB::transaction(function () use ($feeIds, $fees, $collectionDate) {
        foreach ($feeIds as $feeId) {

            $fee = $fees->get($feeId);
            if (!$fee) {
                abort(404);
            }

            // The store loop collects arbitrary fee ids, so authorize the actual
            // instance here (a class-string authorize would strip the instance and
            // call FeePolicy::collect with only the user).
            $this->authorize('collect', $fee);

            // Skip if already paid
            if ($fee->payments()->whereNull('deleted_at')->exists()) {
                continue;
            }

            $fee->payments()->create([
                'amount_paid'  => $fee->amount,
                'paid_at'      => $collectionDate,
                'collected_by' => auth()->id(),
                'created_by'   => auth()->id(),
            ]);

            AuditLog::record(AuditLog::ACTION_FEE_COLLECTED, $fee, [
                'amount' => $fee->amount,
                'paid_at' => $collectionDate->toDateString(),
            ]);
        }
    });

    foreach ($studentIds as $sid) {
        $this->reportCache->forget((int) $sid);
    }

    return redirect()
        ->back()
        ->with('success', 'Fee collected successfully');
}

}
