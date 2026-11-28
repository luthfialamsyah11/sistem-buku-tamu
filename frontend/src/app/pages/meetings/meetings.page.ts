import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonicModule, MenuController } from '@ionic/angular/lazy';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { MEETING_STATUS, Meeting, MeetingStatus, Room } from '../../core/models';
import { UiService } from '../../core/ui.service';
import { SHARED_PIPES, todayStr } from '../../shared/pipes';

@Component({
  selector: 'app-meetings',
  imports: [FormsModule, IonicModule, ...SHARED_PIPES],
  templateUrl: './meetings.page.html',
  styles: `
    .filter-date-wrap {
      display: flex;
      align-items: center;
      gap: 8px;
      width: 100%;
      box-sizing: border-box;

      @media (min-width: 520px) {
        width: auto;
        flex-shrink: 0;
      }
    }

    .date-input {
      flex: 1;
      display: flex;
      align-items: center;
      height: 38px;
      border-radius: 12px;
      border: 1.5px solid #e2e8f0;
      background: #f8fafc;
      padding: 0 12px;
      margin: 0;
      font-size: 13px;
      font-weight: 600;
      font-family: inherit;
      color: var(--ion-text-color);
      outline: none;
      -webkit-appearance: none;
      appearance: none;
      transition: border-color 0.16s ease, box-shadow 0.16s ease, background-color 0.16s ease;

      &::-webkit-date-and-time-value {
        text-align: left;
        margin: 0;
        display: inline-flex;
        align-items: center;
      }

      &::-webkit-datetime-edit {
        display: inline-flex;
        align-items: center;
        padding: 0;
      }

      &:focus {
        border-color: #15803d;
        background: #ffffff;
        box-shadow: 0 0 0 3px rgba(21, 128, 61, 0.12);
      }

      @media (min-width: 520px) {
        width: 168px;
        flex: 0 0 168px;
      }

      @media (min-width: 768px) {
        height: 42px;
        width: 185px;
        flex: 0 0 185px;
      }
    }

    .room-schedule-count {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 11px;
      color: #15803d;
      background: #dcf3e0;
      padding: 2px 8px;
      border-radius: 6px;
      font-weight: 600;
      margin-top: 4px;
    }
  `,
})
export class MeetingsPage implements OnInit {
  private api = inject(ApiService);
  private ui = inject(UiService);
  private menuCtrl = inject(MenuController);
  readonly auth = inject(AuthService);

  private isMeetingsLoading = false;
  private isRoomsLoading = false;
  private isSaving = false;
  private isRoomSaving = false;

  ngOnInit() {
    const cachedMeetings = this.api.peek<Meeting[]>('/meetings');
    if (cachedMeetings) {
      this.rawMeetings.set(cachedMeetings);
    }
    const cachedRooms = this.api.peek<Room[]>('/rooms');
    if (cachedRooms) {
      this.rooms.set(cachedRooms);
    }
    this.load();
  }

  openMenu() {
    if (this.auth.isDesktop) {
      this.auth.toggleDesktopSidebar();
    } else {
      this.menuCtrl.toggle('admin-menu');
    }
  }

  readonly statusMap = MEETING_STATUS;
  readonly activeSegment = signal<'meetings' | 'rooms'>('meetings');

  readonly rooms = signal<Room[]>([]);
  readonly roomModalOpen = signal(false);
  readonly editingRoomId = signal<number | null>(null);
  roomSearchInput = '';
  roomStatusFilterInput = '';
  readonly roomSearch = signal('');
  readonly roomStatusFilter = signal('');
  roomForm = this.emptyRoomForm();

  readonly rawMeetings = signal<Meeting[]>([]);
  readonly modalOpen = signal(false);
  readonly editingId = signal<number | null>(null);
  readonly search = signal('');
  readonly dateFilter = signal('');
  readonly statusFilter = signal('');
  form = this.emptyForm();

  readonly meetings = computed(() => {
    const q = this.search().toLowerCase().trim();
    const d = this.dateFilter();
    const st = this.statusFilter();
    return this.rawMeetings().filter((m) => {
      const matchQ =
        !q ||
        m.title.toLowerCase().includes(q) ||
        (m.description?.toLowerCase().includes(q) ?? false) ||
        (m.room?.room_name?.toLowerCase().includes(q) ?? false) ||
        (m.organizer?.name?.toLowerCase().includes(q) ?? false);
      const matchD = !d || m.meeting_date === d;
      const matchSt = !st || m.status === st;
      return matchQ && matchD && matchSt;
    });
  });

  readonly filteredRooms = computed(() => {
    const q = this.roomSearch().toLowerCase().trim();
    const st = this.roomStatusFilter();
    return this.rooms().filter((r) => {
      const matchQ =
        !q ||
        r.room_name.toLowerCase().includes(q) ||
        r.location.toLowerCase().includes(q) ||
        (r.facilities?.toLowerCase().includes(q) ?? false);
      const matchSt = !st || r.status === st;
      return matchQ && matchSt;
    });
  });

  emptyForm() {
    return {
      title: '',
      room_id: 0,
      meeting_date: todayStr(),
      start_time: '09:00',
      end_time: '10:30',
      description: '',
    };
  }

  emptyRoomForm() {
    return {
      room_name: '',
      location: '',
      facilities: '',
      status: 'available' as 'available' | 'maintenance',
    };
  }

  clearDate() {
    this.dateFilter.set('');
  }

  async load(silent = false) {
    if (!this.auth.isLoggedIn) return;
    const cachedMeetings = this.api.peek<Meeting[]>('/meetings');
    if (cachedMeetings && this.rawMeetings().length === 0) {
      this.rawMeetings.set(cachedMeetings);
    }
    const cachedRooms = this.api.peek<Room[]>('/rooms');
    if (cachedRooms && this.rooms().length === 0) {
      this.rooms.set(cachedRooms);
    }
    if (silent && (this.modalOpen() || this.roomModalOpen())) return;
    if (this.isMeetingsLoading) return;
    this.isMeetingsLoading = true;
    try {
      const [meetingsRes] = await Promise.all([
        this.api.get<Meeting[]>('/meetings'),
        this.loadRooms(),
      ]);
      this.rawMeetings.set(meetingsRes.data);
    } catch (err) {
      if (!silent && this.auth.isLoggedIn) this.ui.error(err);
    } finally {
      this.isMeetingsLoading = false;
    }
  }

  async refresh(ev: CustomEvent) {
    if (this.activeSegment() === 'meetings') {
      await this.load(false);
    } else {
      await this.loadRooms();
    }
    (ev.target as HTMLIonRefresherElement).complete();
  }

  openForm(item?: Meeting) {
    if (item) {
      if (item.status === 'completed') {
        this.ui.toast('Jadwal rapat yang sudah selesai tidak dapat diedit', 'warning');
        return;
      }
      this.editingId.set(item.id);
      this.form = {
        title: item.title,
        room_id: item.room_id,
        meeting_date: item.meeting_date,
        start_time: item.start_time.substring(0, 5),
        end_time: item.end_time.substring(0, 5),
        description: item.description ?? '',
      };
    } else {
      this.editingId.set(null);
      this.form = this.emptyForm();
      const firstAvailable = this.rooms().find((r) => r.status === 'available');
      if (firstAvailable) {
        this.form.room_id = firstAvailable.id;
      }
    }
    this.modalOpen.set(true);
  }

  async save() {
    if (this.isSaving) return;
    if (!this.form.title.trim()) {
      return this.ui.toast('Judul rapat wajib diisi', 'warning');
    }
    if (!this.form.room_id) {
      return this.ui.toast('Pilih ruang rapat yang tersedia terlebih dahulu', 'warning');
    }
    if (!this.form.meeting_date || !this.form.start_time || !this.form.end_time) {
      return this.ui.toast('Tanggal dan jam rapat wajib diisi', 'warning');
    }
    if (this.form.end_time <= this.form.start_time) {
      return this.ui.toast('Jam selesai harus lebih besar dari jam mulai', 'warning');
    }

    this.isSaving = true;
    try {
      const id = this.editingId();
      const payload = {
        ...this.form,
        title: this.form.title.trim(),
        description: this.form.description.trim(),
        participant_count: 1,
      };
      const res = id
        ? await this.api.put<Meeting>(`/meetings/${id}`, payload)
        : await this.api.post<Meeting>('/meetings', payload);

      this.ui.toast(res.message || 'Jadwal berhasil disimpan', 'success');
      this.modalOpen.set(false);
      this.load();
    } catch (err) {
      this.ui.error(err);
    } finally {
      this.isSaving = false;
    }
  }

  async setStatus(m: Meeting, status: MeetingStatus) {
    try {
      const res = await this.api.patch<Meeting>(`/meetings/${m.id}/status`, { status });
      this.ui.toast(res.message || 'Status diperbarui', 'success');
      this.load();
    } catch (err) {
      this.ui.error(err);
    }
  }

  async remove(m: Meeting) {
    const ok = await this.ui.confirm('Hapus Rapat', `Hapus jadwal "${m.title}"?`);
    if (!ok) return;

    try {
      const res = await this.api.delete(`/meetings/${m.id}`);
      this.ui.toast(res.message || 'Jadwal dihapus', 'dark');
      this.load();
    } catch (err) {
      this.ui.error(err);
    }
  }

  async loadRooms() {
    if (!this.auth.isLoggedIn) return;
    if (this.isRoomsLoading) return;
    this.isRoomsLoading = true;
    try {
      const res = await this.api.get<Room[]>('/rooms');
      this.rooms.set(res.data);
    } catch {} finally {
      this.isRoomsLoading = false;
    }
  }

  openRoomForm(item?: Room) {
    if (item) {
      this.editingRoomId.set(item.id);
      this.roomForm = {
        room_name: item.room_name,
        location: item.location,
        facilities: item.facilities ?? '',
        status: item.status,
      };
    } else {
      this.editingRoomId.set(null);
      this.roomForm = this.emptyRoomForm();
    }
    this.roomModalOpen.set(true);
  }

  async saveRoom() {
    if (this.isRoomSaving) return;
    if (!this.roomForm.room_name.trim()) {
      return this.ui.toast('Nama ruangan wajib diisi', 'warning');
    }
    if (!this.roomForm.location.trim()) {
      return this.ui.toast('Lokasi ruangan wajib diisi', 'warning');
    }

    this.isRoomSaving = true;
    try {
      const id = this.editingRoomId();
      const payload = {
        ...this.roomForm,
        room_name: this.roomForm.room_name.trim(),
        location: this.roomForm.location.trim(),
        facilities: this.roomForm.facilities.trim(),
      };
      const res = id
        ? await this.api.put<Room>(`/rooms/${id}`, payload)
        : await this.api.post<Room>('/rooms', payload);

      this.ui.toast(res.message || 'Ruangan berhasil disimpan', 'success');
      this.roomModalOpen.set(false);
      await this.loadRooms();
    } catch (err) {
      this.ui.error(err);
    } finally {
      this.isRoomSaving = false;
    }
  }

  async toggleRoomStatus(r: Room) {
    const newStatus = r.status === 'available' ? 'maintenance' : 'available';
    try {
      const res = await this.api.put<Room>(`/rooms/${r.id}`, {
        room_name: r.room_name,
        location: r.location,
        facilities: r.facilities,
        status: newStatus,
      });
      this.ui.toast(
        newStatus === 'available' ? `"${r.room_name}" sekarang Tersedia` : `"${r.room_name}" ditandai Perbaikan`,
        'success'
      );
      this.loadRooms();
    } catch (err) {
      this.ui.error(err);
    }
  }

  async removeRoom(r: Room) {
    const ok = await this.ui.confirm('Hapus Ruangan', `Hapus "${r.room_name}"?`);
    if (!ok) return;

    try {
      const res = await this.api.delete(`/rooms/${r.id}`);
      this.ui.toast(res.message || 'Ruangan berhasil dihapus', 'dark');
      await this.loadRooms();
    } catch (err) {
      this.ui.error(err);
    }
  }

  getTodayMeetingCount(roomId: number): number {
    const today = todayStr();
    return this.meetings().filter((m) => m.room_id === roomId && m.meeting_date === today).length;
  }
}
