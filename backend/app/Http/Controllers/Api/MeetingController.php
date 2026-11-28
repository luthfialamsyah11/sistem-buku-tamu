<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Meeting;
use App\Models\Room;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class MeetingController extends Controller
{
    public function index(Request $request)
    {
        $meetings = Meeting::with(['room:id,room_name,location,capacity', 'organizer:id,name,department'])
            ->when($request->date, fn ($q, $date) => $q->whereDate('meeting_date', $date))
            ->when($request->status, fn ($q, $status) => $q->where('status', $status))
            ->when($request->room_id, fn ($q, $room) => $q->where('room_id', $room))
            ->when($request->boolean('mine'), fn ($q) => $q->where('organizer_id', $request->user()->id))
            ->when($request->search, function ($q, $s) {
                $escaped = addcslashes(trim((string) $s), '%_\\');
                $q->where('title', 'like', "%{$escaped}%");
            })
            ->orderByDesc('meeting_date')
            ->orderBy('start_time')
            ->get();

        return response()->json([
            'success' => true,
            'data' => $meetings,
        ]);
    }

    public function store(Request $request)
    {
        $user = $request->user();
        $data = $this->validated($request);
        $data['participant_count'] = $data['participant_count'] ?? 1;

        return DB::transaction(function () use ($data, $user) {
            $room = Room::lockForUpdate()->find($data['room_id']);
            if (! $room || $room->status === 'maintenance') {
                return response()->json([
                    'success' => false,
                    'message' => 'Ruangan sedang dalam perbaikan dan tidak dapat digunakan',
                ], 422);
            }

            if ($data['participant_count'] > $room->capacity) {
                return $this->overCapacity($room);
            }

            if (Meeting::isBentrok($data['room_id'], $data['meeting_date'], $data['start_time'], $data['end_time'])) {
                return $this->bentrok();
            }

            $data['organizer_id'] = $user->id;
            $data['status'] = 'approved';

            $meeting = Meeting::create($data);

            return response()->json([
                'success' => true,
                'message' => 'Jadwal rapat berhasil dibuat',
                'data' => $meeting->load(['room:id,room_name,location', 'organizer:id,name']),
            ], 201);
        });
    }

    public function update(Request $request, Meeting $meeting)
    {
        if ($meeting->status === 'completed') {
            return response()->json([
                'success' => false,
                'message' => 'Jadwal rapat yang sudah selesai tidak dapat diedit',
            ], 422);
        }

        $data = $this->validated($request);

        return DB::transaction(function () use ($data, $meeting) {
            $room = Room::lockForUpdate()->find($data['room_id']);
            if (! $room || ($room->status === 'maintenance' && (int) $data['room_id'] !== (int) $meeting->room_id)) {
                return response()->json([
                    'success' => false,
                    'message' => 'Ruangan sedang dalam perbaikan dan tidak dapat digunakan',
                ], 422);
            }

            $participants = $data['participant_count'] ?? $meeting->participant_count;
            if ($participants > $room->capacity) {
                return $this->overCapacity($room);
            }

            if (Meeting::isBentrok($data['room_id'], $data['meeting_date'], $data['start_time'], $data['end_time'], $meeting->id)) {
                return $this->bentrok();
            }

            $meeting->update($data);

            return response()->json([
                'success' => true,
                'message' => 'Jadwal rapat berhasil diperbarui',
                'data' => $meeting->load(['room:id,room_name,location', 'organizer:id,name']),
            ]);
        });
    }

    public function updateStatus(Request $request, Meeting $meeting)
    {
        if ($meeting->status === 'completed') {
            return response()->json([
                'success' => false,
                'message' => 'Status rapat yang sudah selesai tidak dapat diubah',
            ], 422);
        }

        $request->validate([
            'status' => 'required|in:pending,approved,rejected,completed,cancelled',
        ]);

        $meeting->update(['status' => $request->status]);

        $label = [
            'pending' => 'dikembalikan ke pending',
            'approved' => 'disetujui',
            'rejected' => 'ditolak',
            'completed' => 'ditandai selesai',
            'cancelled' => 'dibatalkan',
        ][$request->status];

        return response()->json([
            'success' => true,
            'message' => "Rapat berhasil {$label}",
            'data' => $meeting->load(['room:id,room_name,location', 'organizer:id,name']),
        ]);
    }

    public function destroy(Request $request, Meeting $meeting)
    {
        $meeting->delete();

        return response()->json([
            'success' => true,
            'message' => 'Jadwal rapat berhasil dihapus',
        ]);
    }

    private function validated(Request $request): array
    {
        if (is_string($request->start_time) && strlen($request->start_time) > 5) {
            $request->merge(['start_time' => substr($request->start_time, 0, 5)]);
        }
        if (is_string($request->end_time) && strlen($request->end_time) > 5) {
            $request->merge(['end_time' => substr($request->end_time, 0, 5)]);
        }

        return $request->validate([
            'title' => 'required|string|max:200',
            'description' => 'nullable|string|max:2000',
            'room_id' => 'required|exists:rooms,id',
            'meeting_date' => 'required|date',
            'start_time' => 'required|date_format:H:i',
            'end_time' => 'required|date_format:H:i|after:start_time',
            'participant_count' => 'nullable|integer|min:1|max:10000',
        ]);
    }

    private function overCapacity(Room $room)
    {
        return response()->json([
            'success' => false,
            'message' => "Jumlah peserta melebihi kapasitas ruangan {$room->room_name} ({$room->capacity} orang)",
        ], 422);
    }

    private function bentrok()
    {
        return response()->json([
            'success' => false,
            'message' => 'Jadwal bentrok, ruangan sudah dipakai di jam tersebut',
        ], 422);
    }
}
