import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonicModule, ViewWillEnter } from '@ionic/angular/lazy';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { User } from '../../core/models';
import { UiService } from '../../core/ui.service';

@Component({
  selector: 'app-profile',
  imports: [FormsModule, IonicModule],
  templateUrl: './profile.page.html',
  styleUrls: ['./profile.page.scss'],
})
export class ProfilePage implements OnInit, ViewWillEnter {
  private api = inject(ApiService);
  private ui = inject(UiService);
  readonly auth = inject(AuthService);

  profile = { nip: '', name: '', phone: '', department: '' };
  pwd = { current_password: '', new_password: '' };
  readonly showCurrentPwd = signal(false);
  readonly showNewPwd = signal(false);
  private isSavingProfile = false;
  private isSavingPassword = false;

  ngOnInit() {
    this.syncForm();
    this.auth.refreshUser().then(() => this.syncForm());
  }

  ionViewWillEnter() {
    this.syncForm();
    this.auth.refreshUser().then(() => this.syncForm());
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

  sanitizeProfileNip(event?: any) {
    const raw = event?.target?.value ?? this.profile.nip ?? '';
    const clean = String(raw).replace(/\D/g, '').slice(0, 6);
    this.profile.nip = clean;
    if (event?.target) {
      event.target.value = clean;
    }
  }

  private syncForm() {
    const u = this.auth.user();
    if (u) {
      this.profile = {
        nip: u.nip ?? '',
        name: u.name,
        phone: u.phone ?? '',
        department: u.department ?? '',
      };
    }
  }

  async saveProfile() {
    if (this.isSavingProfile) return;
    this.sanitizeProfileNip();
    if (!this.profile.nip.trim() || this.profile.nip.length > 6) {
      this.ui.toast('NIP wajib diisi (maks. 6 angka)', 'warning');
      return;
    }
    if (!this.profile.name.trim()) {
      this.ui.toast('Nama lengkap wajib diisi', 'warning');
      return;
    }

    this.isSavingProfile = true;
    try {
      const payload = {
        ...this.profile,
        name: this.profile.name.trim(),
        phone: this.profile.phone.trim(),
        department: this.profile.department.trim(),
      };
      const res = await this.api.put<User>('/profile', payload);
      this.auth.setUser(res.data);
      this.ui.toast(res.message || 'Profil diperbarui', 'success');
    } catch (err) {
      this.ui.error(err);
    } finally {
      this.isSavingProfile = false;
    }
  }

  async changePassword() {
    if (this.isSavingPassword) return;
    if (!this.pwd.current_password) {
      this.ui.toast('Password lama wajib diisi', 'warning');
      return;
    }
    if (!this.pwd.new_password || this.pwd.new_password.length < 6) {
      this.ui.toast('Password baru minimal 6 karakter', 'warning');
      return;
    }

    this.isSavingPassword = true;
    try {
      const res = await this.api.put('/profile/password', this.pwd);
      this.pwd = { current_password: '', new_password: '' };
      this.ui.toast(res.message || 'Password diganti', 'success');
    } catch (err) {
      this.ui.error(err);
    } finally {
      this.isSavingPassword = false;
    }
  }
}
