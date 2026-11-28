import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonicModule, MenuController } from '@ionic/angular/lazy';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { IT_SUPPORT_STATUS, MEETING_STATUS, StatusInfo, VISITOR_STATUS } from '../../core/models';
import { SHARED_PIPES, greeting } from '../../shared/pipes';

@Component({
  selector: 'app-dashboard',
  imports: [IonicModule, RouterLink, ...SHARED_PIPES],
  templateUrl: './dashboard.page.html',
  styleUrls: ['./dashboard.page.scss'],
})
export class DashboardPage implements OnInit {
  private api = inject(ApiService);
  private menuCtrl = inject(MenuController);
  readonly auth = inject(AuthService);

  readonly sapaan = greeting();
  readonly itStatus: Record<string, StatusInfo> = IT_SUPPORT_STATUS;
  readonly visitorStatus = VISITOR_STATUS;
  readonly meetingStatus = MEETING_STATUS;
  readonly data = signal<any>(null);
  readonly animStats = signal({
    visitors_today: 0,
    visitors_active: 0,
    meetings_pending: 0,
    rooms_available: 0,
    it_supports_pending: 0,
    it_supports_in_progress: 0,
    it_supports_resolved: 0,
  });
  private isLoading = false;
  private lastLoadTime = 0;
  private animFrameId = 0;

  openMenu() {
    if (this.auth.isDesktop) {
      this.auth.toggleDesktopSidebar();
    } else {
      this.menuCtrl.toggle('admin-menu');
    }
  }

  ngOnInit() {
    const cached = this.api.peek<any>('/dashboard');
    if (cached) {
      this.data.set(cached);
      this.setImmediateNumbers(cached);
    }
    this.load();
  }

  async load(force = false) {
    if (!this.auth.isLoggedIn) return;
    const cached = this.api.peek<any>('/dashboard');
    if (cached && !this.data()) {
      this.data.set(cached);
      this.setImmediateNumbers(cached);
    }
    const now = Date.now();
    if (!force && (this.isLoading || (this.data() && now - this.lastLoadTime < 3000))) {
      return;
    }
    this.isLoading = true;
    try {
      const hadData = !!this.data();
      const res = await this.api.get<any>('/dashboard');
      this.data.set(res.data);
      if (hadData) {
        this.setImmediateNumbers(res.data);
      } else {
        this.animateNumbers(res.data);
      }
      this.lastLoadTime = Date.now();
    } catch { } finally {
      this.isLoading = false;
    }
  }

  private setImmediateNumbers(d: any) {
    if (!d) return;
    this.animStats.set({
      visitors_today: Number(d.visitors_today ?? 0),
      visitors_active: Number(d.visitors_active ?? 0),
      meetings_pending: Number(d.meetings_pending ?? 0),
      rooms_available: Number(d.rooms_available ?? 0),
      it_supports_pending: Number(d.it_supports_pending ?? 0),
      it_supports_in_progress: Number(d.it_supports_in_progress ?? 0),
      it_supports_resolved: Number(d.it_supports_resolved ?? 0),
    });
  }

  private animateNumbers(d: any) {
    if (!d) return;
    const targets = {
      visitors_today: Number(d.visitors_today ?? 0),
      visitors_active: Number(d.visitors_active ?? 0),
      meetings_pending: Number(d.meetings_pending ?? 0),
      rooms_available: Number(d.rooms_available ?? 0),
      it_supports_pending: Number(d.it_supports_pending ?? 0),
      it_supports_in_progress: Number(d.it_supports_in_progress ?? 0),
      it_supports_resolved: Number(d.it_supports_resolved ?? 0),
    };

    if (typeof window === 'undefined' || typeof requestAnimationFrame === 'undefined') {
      this.animStats.set(targets);
      return;
    }

    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
    }

    const duration = 620;
    const startTime = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      this.animStats.set({
        visitors_today: Math.round(targets.visitors_today * eased),
        visitors_active: Math.round(targets.visitors_active * eased),
        meetings_pending: Math.round(targets.meetings_pending * eased),
        rooms_available: Math.round(targets.rooms_available * eased),
        it_supports_pending: Math.round(targets.it_supports_pending * eased),
        it_supports_in_progress: Math.round(targets.it_supports_in_progress * eased),
        it_supports_resolved: Math.round(targets.it_supports_resolved * eased),
      });
      if (t < 1) {
        this.animFrameId = requestAnimationFrame(step);
      }
    };

    this.animFrameId = requestAnimationFrame(step);
  }

  async refresh(ev: CustomEvent) {
    await this.load(true);
    (ev.target as HTMLIonRefresherElement).complete();
  }
}
