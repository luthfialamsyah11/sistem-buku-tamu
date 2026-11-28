<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Meeting;
use App\Models\Room;
use Illuminate\Http\Request;

class RoomController extends Controller
{
    public function index()
    {
        return response()->json([
            'success' => true,
            'data' => Room::orderBy('room_name')->get(),
        ]);
    }

    public function store(Request $request)
    {
        $data = $this->validated($request);
        $data['capacity'] = $data['capacity'] ?? 10;

        $room = Room::create($data);

        return response()->json([
            'success' => true,
            'message' => 'Ruangan berhasil ditambahkan',
            'data' => $room,
        ], 201);
    }

    public function update(Request $request, Room $room)
    {
        $data = $this->validated($request);
        $data['capacity'] = $data['capacity'] ?? $room->capacity ?? 10;

        $room->update($data);

        return response()->json([
            'success' => true,
            'message' => 'Ruangan berhasil diperbarui',
            'data' => $room,
        ]);
    }

    public function destroy(Room $room)
    {
        $hasActiveMeetings = Meeting::where('room_id', $room->id)
            ->whereDate('meeting_date', '>=', now()->toDateString())
            ->whereIn('status', ['pending', 'approved'])
            ->exists();

        if ($hasActiveMeetings) {
            return response()->json([
                'success' => false,
                'message' => 'Ruangan tidak dapat dihapus karena masih memiliki jadwal rapat aktif',
            ], 422);
        }

        if (Meeting::where('room_id', $room->id)->exists()) {
            return response()->json([
                'success' => false,
                'message' => 'Ruangan memiliki riwayat rapat sehingga tidak dapat dihapus. Ubah status ruangan menjadi Perbaikan jika tidak ingin digunakan lagi.',
            ], 422);
        }

        $room->delete();

        return response()->json([
            'success' => true,
            'message' => 'Ruangan berhasil dihapus',
        ]);
    }

    private function validated(Request $request): array
    {
        return $request->validate([
            'room_name' => 'required|string|max:100',
            'location' => 'required|string|max:150',
            'capacity' => 'nullable|integer|min:1|max:10000',
            'facilities' => 'nullable|string|max:1000',
            'status' => 'required|in:available,maintenance',
        ]);
    }
}
