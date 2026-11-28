<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ItSupport;
use Illuminate\Http\Request;

class ItSupportController extends Controller
{
    public function index(Request $request)
    {
        $items = ItSupport::query()
            ->when($request->status, fn ($q, $status) => $q->where('status', $status))
            ->when($request->category, fn ($q, $category) => $q->where('category', $category))
            ->when($request->search, function ($q, $s) {
                $escaped = addcslashes(trim((string) $s), '%_\\');
                $q->where(fn ($w) => $w->where('reporter_name', 'like', "%{$escaped}%")
                    ->orWhere('reporter_phone', 'like', "%{$escaped}%")
                    ->orWhere('department', 'like', "%{$escaped}%")
                    ->orWhere('damage_type', 'like', "%{$escaped}%")
                    ->orWhere('handled_by', 'like', "%{$escaped}%")
                    ->orWhere('complaint', 'like', "%{$escaped}%"));
            })
            ->orderByDesc('report_date')
            ->orderByDesc('id')
            ->get();

        return response()->json([
            'success' => true,
            'data' => $items,
        ]);
    }

    public function store(Request $request)
    {
        $data = $this->validated($request);
        $data['status'] = $data['status'] ?? 'pending';
        $data['handled_by'] = $this->resolveHandler($request, $data['status'], $data['handled_by'] ?? null);

        $item = ItSupport::create($data);

        return response()->json([
            'success' => true,
            'message' => 'Data komplain IT berhasil ditambahkan',
            'data' => $item,
        ], 201);
    }

    public function update(Request $request, ItSupport $itSupport)
    {
        if ($itSupport->status === 'resolved' && ! empty($itSupport->photo_after)) {
            return response()->json([
                'success' => false,
                'message' => 'Data komplain IT yang sudah selesai dan memiliki foto sesudah tidak dapat diedit',
            ], 422);
        }

        $data = $this->validated($request);
        if (empty($data['status'])) {
            unset($data['status']);
        }

        $status = $data['status'] ?? $itSupport->status;
        $data['handled_by'] = $this->resolveHandler($request, $status, $data['handled_by'] ?? null);

        $itSupport->update($data);

        return response()->json([
            'success' => true,
            'message' => 'Data komplain IT berhasil diperbarui',
            'data' => $itSupport,
        ]);
    }

    public function updateStatus(Request $request, ItSupport $itSupport)
    {
        if ($itSupport->status === 'resolved' && ! empty($itSupport->photo_after)) {
            return response()->json([
                'success' => false,
                'message' => 'Status komplain IT yang sudah selesai dan memiliki foto sesudah tidak dapat diubah',
            ], 422);
        }

        $request->validate([
            'status' => 'required|in:pending,in_progress,resolved,rejected',
            'handled_by' => 'nullable|string|max:150',
        ]);

        $handler = $request->filled('handled_by') ? $request->handled_by : $itSupport->handled_by;

        $itSupport->update([
            'status' => $request->status,
            'handled_by' => $this->resolveHandler($request, $request->status, $handler),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Status komplain berhasil diperbarui',
            'data' => $itSupport,
        ]);
    }

    public function destroy(ItSupport $itSupport)
    {
        $itSupport->delete();

        return response()->json([
            'success' => true,
            'message' => 'Data komplain IT berhasil dihapus',
        ]);
    }

    private function resolveHandler(Request $request, string $status, ?string $handler): ?string
    {
        $handler = $handler !== null ? trim($handler) : null;

        if (! empty($handler)) {
            return $handler;
        }

        if (in_array($status, ['in_progress', 'resolved'], true)) {
            return $request->user()?->name;
        }

        return null;
    }

    private function validated(Request $request): array
    {
        return $request->validate([
            'reporter_name' => 'required|string|max:150',
            'reporter_phone' => 'required|string|max:30',
            'department' => 'required|string|max:100',
            'complaint' => 'required|string|max:5000',
            'report_date' => 'required|date',
            'category' => 'required|in:hardware,software',
            'damage_type' => 'required|string|max:150',
            'handled_by' => 'nullable|string|max:150',
            'photo_before' => ['nullable', 'string', 'max:2097152', 'regex:/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+\/=\r\n]++$/'],
            'photo_after' => ['nullable', 'string', 'max:2097152', 'regex:/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+\/=\r\n]++$/'],
            'status' => 'nullable|in:pending,in_progress,resolved,rejected',
        ], [
            'photo_before.regex' => 'Format foto sebelum tidak valid. Gunakan gambar JPG, PNG, WEBP, atau GIF.',
            'photo_after.regex' => 'Format foto sesudah tidak valid. Gunakan gambar JPG, PNG, WEBP, atau GIF.',
            'photo_before.max' => 'Ukuran foto sebelum terlalu besar.',
            'photo_after.max' => 'Ukuran foto sesudah terlalu besar.',
        ]);
    }
}
