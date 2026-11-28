<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ItSupport;
use App\Models\Meeting;
use App\Models\Room;
use App\Models\Visitor;
use Illuminate\Http\Request;

class DashboardController extends Controller
{
    public function __invoke(Request $request)
    {
        $today = now()->toDateString();
        $isAdmin = $request->user()?->role === 'admin';

        return response()->json([
            'success' => true,
            'data' => [
                'visitors_today' => Visitor::whereDate('visit_date', $today)->count(),
                'visitors_active' => Visitor::where('status', 'checked_in')->count(),
                'meetings_today' => Meeting::whereDate('meeting_date', $today)->count(),
                'meetings_pending' => Meeting::where('status', 'pending')->count(),
                'rooms_available' => Room::where('status', 'available')->count(),
                'recent_visitors' => $isAdmin
                    ? []
                    : Visitor::with('host:id,name,department')->latest()->take(4)->get(),
                'today_meetings' => $isAdmin
                    ? []
                    : Meeting::with(['room:id,room_name,location', 'organizer:id,name'])
                        ->whereDate('meeting_date', $today)
                        ->whereIn('status', ['pending', 'approved'])
                        ->orderBy('start_time')
                        ->get(),
                'it_supports_pending' => $isAdmin ? ItSupport::where('status', 'pending')->count() : 0,
                'it_supports_in_progress' => $isAdmin ? ItSupport::where('status', 'in_progress')->count() : 0,
                'it_supports_resolved' => $isAdmin ? ItSupport::where('status', 'resolved')->count() : 0,
                'recent_it_supports' => $isAdmin
                    ? ItSupport::query()
                        ->select([
                            'id',
                            'reporter_name',
                            'department',
                            'report_date',
                            'category',
                            'damage_type',
                            'handled_by',
                            'status',
                        ])
                        ->orderByDesc('report_date')
                        ->orderByDesc('id')
                        ->take(6)
                        ->get()
                    : [],
            ],
        ]);
    }
}
