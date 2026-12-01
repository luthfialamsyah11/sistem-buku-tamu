import { Component, inject } from '@angular/core';
import { Location, NgTemplateOutlet } from '@angular/common';
import { Router } from '@angular/router';
import { IonicModule, MenuController } from '@ionic/angular/lazy';
import { AuthService } from './core/auth.service';
import { UiService } from './core/ui.service';
import { SHARED_PIPES } from './shared/pipes';

@Component({
  selector: 'app-root',
  imports: [IonicModule, NgTemplateOutlet, ...SHARED_PIPES],
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss'],
})
export class AppComponent {
  readonly auth = inject(AuthService);
  private ui = inject(UiService);
  private router = inject(Router);
  private location = inject(Location);
  private menuCtrl = inject(MenuController);

  isLoginPage(): boolean {
    const url = this.location.path() || this.router.url;
    return url.includes('/login');
  }

  isActive(path: string): boolean {
    const url = this.location.path() || this.router.url;
    return url.includes(path);
  }

  roleLabel(): string {
    if (this.auth.isAdmin()) return 'Administrator';
    if (this.auth.isResepsionis()) return 'Resepsionis';
    if (this.auth.isSekretaris()) return 'Sekretaris';
    return 'Pengguna';
  }

  async closeMenu() {
    await this.menuCtrl.close('admin-menu');
  }

  async navigate(path: string, closeDrawer = false) {
    if (closeDrawer) {
      await this.menuCtrl.close('admin-menu');
    }
    this.router.navigateByUrl(path);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('app-tab-select', { detail: path }));
    }
  }

  async logout() {
    const ok = await this.ui.confirm('Keluar Akun', 'Yakin ingin keluar dari aplikasi?', 'Keluar');
    if (!ok) return;
    await this.menuCtrl.close('admin-menu');
    await this.auth.logout();
  }
}
