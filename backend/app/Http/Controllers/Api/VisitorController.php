<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Models\Visitor;
use Illuminate\Http\Request;

class VisitorController extends Controller
{
    public function index(Request $request)
    {
        $visitors = Visitor::with('host:id,name,department')
            ->when($request->status, fn ($q, $status) => $q->where('status', $status))
            ->when($request->search, function ($q, $s) {
                $escaped = addcslashes(trim((string) $s), '%_\\');
                $q->where(fn ($w) => $w->where('visitor_name', 'like', "%{$escaped}%")
                    ->orWhere('company', 'like', "%{$escaped}%")
                    ->orWhere('host_name', 'like', "%{$escaped}%")
                    ->orWhere('purpose', 'like', "%{$escaped}%"));
            })
            ->orderByDesc('visit_date')
            ->orderByDesc('id')
            ->get();

        return response()->json([
            'success' => true,
            'data' => $visitors,
        ]);
    }

    public function store(Request $request)
    {
        $data = $this->validated($request);
        $data['host_user_id'] = $this->resolveHostUserId($request, $data['host_name']);
        $data['created_by'] = $request->user()->id;
        $data['status'] = 'pending';

        $visitor = Visitor::create($data);

        return response()->json([
            'success' => true,
            'message' => 'Data tamu berhasil disimpan',
            'data' => $visitor->load('host:id,name,department'),
        ], 201);
    }

    public function update(Request $request, Visitor $visitor)
    {
        if ($visitor->status === 'checked_out') {
            return response()->json([
                'success' => false,
                'message' => 'Data tamu yang sudah selesai tidak dapat diedit',
            ], 422);
        }

        $data = $this->validated($request);
        $data['host_user_id'] = $this->resolveHostUserId($request, $data['host_name']);

        $visitor->update($data);

        return response()->json([
            'success' => true,
            'message' => 'Data tamu berhasil diperbarui',
            'data' => $visitor->load('host:id,name,department'),
        ]);
    }

    public function updateStatus(Request $request, Visitor $visitor)
    {
        if ($visitor->status === 'checked_out') {
            return response()->json([
                'success' => false,
                'message' => 'Status tamu yang sudah selesai tidak dapat diubah',
            ], 422);
        }

        $request->validate([
            'status' => 'required|in:pending,checked_in,checked_out,rejected',
        ]);

        $visitor->status = $request->status;

        if ($request->status === 'checked_in') {
            $visitor->check_in_time = now();
        }
        if ($request->status === 'checked_out') {
            $visitor->check_out_time = now();
        }

        $visitor->save();

        $label = [
            'pending' => 'menunggu',
            'checked_in' => 'check-in',
            'checked_out' => 'check-out',
            'rejected' => 'ditolak',
        ][$request->status];

        return response()->json([
            'success' => true,
            'message' => "Tamu berhasil di-{$label}",
            'data' => $visitor->load('host:id,name,department'),
        ]);
    }

    public function destroy(Request $request, Visitor $visitor)
    {
        $visitor->delete();

        return response()->json([
            'success' => true,
            'message' => 'Data tamu berhasil dihapus',
        ]);
    }

    private function validated(Request $request): array
    {
        return $request->validate([
            'visitor_name' => 'required|string|max:150',
            'visitor_email' => 'nullable|email|max:150',
            'visitor_phone' => 'required|string|max:30',
            'company' => 'nullable|string|max:150',
            'identity_number' => 'nullable|string|max:50',
            'host_name' => 'required|string|max:150',
            'purpose' => 'required|string|max:255',
            'visit_date' => 'required|date',
            'notes' => 'nullable|string|max:2000',
        ]);
    }

    private function resolveHostUserId(Request $request, string $hostName): int
    {
        $cleaned = trim($hostName);
        if (mb_strlen($cleaned) >= 3) {
            $escaped = addcslashes($cleaned, '%_\\');
            $matched = User::where('name', 'like', "%{$escaped}%")->first();
            if ($matched) {
                return $matched->id;
            }
        }

        return $request->user()->id;
    }
}
