<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Meeting;
use App\Models\User;
use App\Models\Visitor;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class UserController extends Controller
{
    public function index(Request $request)
    {
        $users = User::query()
            ->when($request->search, function ($q, $s) {
                $escaped = addcslashes(trim((string) $s), '%_\\');
                $q->where(fn ($w) => $w->where('name', 'like', "%{$escaped}%")
                    ->orWhere('nip', 'like', "%{$escaped}%")
                    ->orWhere('department', 'like', "%{$escaped}%"));
            })
            ->orderBy('nip')
            ->get();

        return response()->json([
            'success' => true,
            'data' => $users,
        ]);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'nip' => ['required', 'string', 'max:6', 'regex:/^[0-9]{1,6}$/', 'unique:users,nip'],
            'name' => 'required|string|max:150',
            'password' => 'required|string|min:6',
            'phone' => 'nullable|string|max:30',
            'department' => 'nullable|string|max:100',
            'role' => 'required|in:admin,resepsionis,sekretaris',
        ]);

        $user = User::create($data);

        return response()->json([
            'success' => true,
            'message' => 'User berhasil ditambahkan',
            'data' => $user,
        ], 201);
    }

    public function update(Request $request, User $user)
    {
        $data = $request->validate([
            'nip' => ['required', 'string', 'max:6', 'regex:/^[0-9]{1,6}$/', Rule::unique('users')->ignore($user->id)],
            'name' => 'required|string|max:150',
            'password' => 'nullable|string|min:6',
            'phone' => 'nullable|string|max:30',
            'department' => 'nullable|string|max:100',
            'role' => 'required|in:admin,resepsionis,sekretaris',
        ]);

        if ($user->id === $request->user()->id && $data['role'] !== 'admin') {
            return response()->json([
                'success' => false,
                'message' => 'Tidak dapat mengubah role akun sendiri dari Admin',
            ], 422);
        }

        $shouldRevokeTokens = $user->id !== $request->user()->id
            && ($user->role !== $data['role'] || ! empty($data['password']));

        if (empty($data['password'])) {
            unset($data['password']);
        }

        $user->update($data);

        if ($shouldRevokeTokens) {
            $user->tokens()->delete();
        }

        return response()->json([
            'success' => true,
            'message' => 'User berhasil diperbarui',
            'data' => $user,
        ]);
    }

    public function destroy(Request $request, User $user)
    {
        $currentUserId = $request->user()->id;

        if ($user->id === $currentUserId) {
            return response()->json([
                'success' => false,
                'message' => 'Tidak bisa menghapus akun sendiri',
            ], 422);
        }

        DB::transaction(function () use ($user, $currentUserId) {
            Visitor::where('host_user_id', $user->id)->update(['host_user_id' => $currentUserId]);
            Visitor::where('created_by', $user->id)->update(['created_by' => $currentUserId]);
            Meeting::where('organizer_id', $user->id)->update(['organizer_id' => $currentUserId]);
            $user->tokens()->delete();
            $user->delete();
        });

        return response()->json([
            'success' => true,
            'message' => 'User berhasil dihapus',
        ]);
    }
}
