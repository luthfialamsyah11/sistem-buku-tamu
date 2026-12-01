import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonicModule, MenuController, ViewWillEnter } from '@ionic/angular/lazy';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { Role, User } from '../../core/models';
import { UiService } from '../../core/ui.service';
import { SHARED_PIPES } from '../../shared/pipes';

@Component({
  selector: 'app-users',
  imports: [FormsModule, IonicModule, ...SHARED_PIPES],
  templateUrl: './users.page.html',
  styleUrls: ['./users.page.scss'],
})
export class UsersPage implements OnInit, OnDestroy, ViewWillEnter {
  private api = inject(ApiService);
  private ui = inject(UiService);
  private menuCtrl = inject(MenuController);
  readonly auth = inject(AuthService);

  readonly users = signal<User[]>([]);
  readonly modalOpen = signal(false);
  readonly editingId = signal<number | null>(null);
  readonly showPwd = signal(false);

  readonly search = signal('');
  readonly roleFilter = signal<'all' | Role>('all');

  form = this.emptyForm();
  private syncInterval: ReturnType<typeof setInterval> | null = null;
  private isSaving = false;

  readonly isFilterActive = computed(() => {
    return !!this.search().trim() || this.roleFilter() !== 'all';
  });

  readonly roleCounts = computed(() => {
    const all = this.users();
    return {
      all: all.length,
      admin: all.filter((u) => u.role === 'admin').length,
      resepsionis: all.filter((u) => u.role === 'resepsionis').length,
      sekretaris: all.filter((u) => u.role === 'sekretaris').length,
    };
  });

  readonly filteredUsers = computed(() => {
    const q = this.search().toLowerCase().trim();
    const role = this.roleFilter();

    return this.users().filter((u) => {
      const matchRole = role === 'all' || u.role === role;
      const matchQuery =
        !q ||
        u.name.toLowerCase().includes(q) ||
        u.nip.toLowerCase().includes(q) ||
        (u.department || '').toLowerCase().includes(q) ||
        (u.phone || '').toLowerCase().includes(q);
      return matchRole && matchQuery;
    });
  });

  ngOnInit() {
    const cached = this.api.peek<User[]>('/users');
    if (cached) {
      this.users.set(cached);
    }
    this.load();
    if (typeof window !== 'undefined') {
      this.syncInterval = setInterval(() => {
        if (!document.hidden && this.auth.isLoggedIn && !this.modalOpen()) {
          this.load(true);
        }
      }, 15000);
    }
  }

  ngOnDestroy() {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
    }
  }

  ionViewWillEnter() {
    this.load(true);
  }

  openMenu() {
    if (this.auth.isDesktop) {
      this.auth.toggleDesktopSidebar();
    } else {
      this.menuCtrl.toggle('admin-menu');
    }
  }

  roleLabel(role: Role): string {
    if (role === 'admin') return 'Admin';
    if (role === 'resepsionis') return 'Resepsionis';
    return 'Sekretaris';
  }

  isCurrentUser(u: User): boolean {
    return u.id === this.auth.user()?.id;
  }

  resetFilters() {
    this.search.set('');
    this.roleFilter.set('all');
  }

  emptyForm() {
    return {
      nip: '',
      name: '',
      password: '',
      phone: '',
      department: '',
      role: 'resepsionis' as Role,
    };
  }

  onlyNumbers(event: KeyboardEvent) {
    const allowed = ['Backspace', 'Delete', 'Tab', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter'];
    if (allowed.includes(event.key) || event.ctrlKey || event.metaKey) {
      return;
    }
    if (!/^[0-9]$/.test(event.key)) {
      event.preventDefault();
    }
  }

  sanitizeFormNip(event?: Event) {
    const target = event?.target as HTMLInputElement | null;
    const raw = target?.value ?? this.form.nip ?? '';
    const clean = String(raw).replace(/\D/g, '').slice(0, 6);
    this.form.nip = clean;
    if (target) {
      target.value = clean;
    }
  }

  async load(silent = false) {
    if (!this.auth.isLoggedIn) return;
    try {
      const res = await this.api.get<User[]>('/users');
      this.users.set(res.data || []);
    } catch (err) {
      if (!silent && this.auth.isLoggedIn) this.ui.error(err);
    }
  }

  openForm(item?: User) {
    this.showPwd.set(false);
    if (item) {
      this.editingId.set(item.id);
      this.form = {
        nip: item.nip,
        name: item.name,
        password: '',
        phone: item.phone ?? '',
        department: item.department ?? '',
        role: item.role,
      };
    } else {
      this.editingId.set(null);
      this.form = this.emptyForm();
    }
    this.modalOpen.set(true);
  }

  async save() {
    if (this.isSaving) return;
    this.sanitizeFormNip();
    if (!this.form.nip.trim() || this.form.nip.length > 6) {
      this.ui.toast('NIP wajib diisi (maks. 6 angka)', 'warning');
      return;
    }
    if (!this.form.name.trim()) {
      this.ui.toast('Nama pengguna wajib diisi', 'warning');
      return;
    }
    if (!this.editingId() && !this.form.password) {
      this.ui.toast('Password wajib diisi', 'warning');
      return;
    }
    if (this.form.password && this.form.password.length < 6) {
      this.ui.toast('Password minimal 6 karakter', 'warning');
      return;
    }

    this.isSaving = true;
    try {
      const id = this.editingId();
      const payload = {
        ...this.form,
        name: this.form.name.trim(),
        phone: this.form.phone.trim(),
        department: this.form.department.trim(),
      };
      const res = id
        ? await this.api.put<User>(`/users/${id}`, payload)
        : await this.api.post<User>('/users', payload);
      if (id && id === this.auth.user()?.id && res.data) {
        this.auth.setUser(res.data);
      }
      this.ui.toast(res.message || 'Tersimpan', 'success');
      this.modalOpen.set(false);
      this.load();
    } catch (err) {
      this.ui.error(err);
    } finally {
      this.isSaving = false;
    }
  }

  async remove(item: User) {
    const ok = await this.ui.confirm('Hapus Pengguna', `Hapus akun "${item.name}"?`);
    if (!ok) return;

    try {
      const res = await this.api.delete(`/users/${item.id}`);
      this.ui.toast(res.message || 'Pengguna dihapus', 'dark');
      this.load();
    } catch (err) {
      this.ui.error(err);
    }
  }
}
