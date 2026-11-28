import { AfterViewInit, Component, OnDestroy, OnInit, ViewChild, inject, signal } from '@angular/core';
import { Location } from '@angular/common';
import { NavigationEnd, Router } from '@angular/router';
import { IonicModule } from '@ionic/angular/lazy';
import { filter } from 'rxjs/operators';
import { AuthService } from '../../core/auth.service';
import { DashboardPage } from '../dashboard/dashboard.page';
import { VisitorsPage } from '../visitors/visitors.page';
import { MeetingsPage } from '../meetings/meetings.page';
import { AccountPage } from '../account/account.page';

@Component({
  selector: 'app-tabs',
  imports: [IonicModule, DashboardPage, VisitorsPage, MeetingsPage, AccountPage],
  templateUrl: './tabs.page.html',
  styleUrls: ['./tabs.page.scss'],
})
export class TabsPage implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('dashboardPage') dashboardPage?: DashboardPage;
  @ViewChild('visitorsPage') visitorsPage?: VisitorsPage;
  @ViewChild('meetingsPage') meetingsPage?: MeetingsPage;
  @ViewChild('accountPage') accountPage?: AccountPage;

  private router = inject(Router);
  private location = inject(Location);
  readonly auth = inject(AuthService);

  readonly tabs = ['beranda', 'tamu', 'rapat', 'akun'];
  readonly activeTab = signal(0);
  private syncInterval: any = null;

  private readonly onFocusSync = () => {
    if (!document.hidden && this.auth.isLoggedIn) {
      this.triggerTabRefresh(this.activeTab(), true);
    }
  };

  private readonly onTabSelectEvent = (e: Event) => {
    const customEvent = e as CustomEvent<string>;
    if (customEvent.detail) {
      this.syncFromUrl(customEvent.detail);
    }
  };

  ngOnInit() {
    this.syncFromUrl(this.location.path() || this.router.url);

    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => {
        this.syncFromUrl(e.urlAfterRedirects);
      });

    if (typeof window !== 'undefined') {
      window.addEventListener('focus', this.onFocusSync);
      window.addEventListener('app-tab-select', this.onTabSelectEvent);
      document.addEventListener('visibilitychange', this.onFocusSync);

      this.syncInterval = setInterval(() => {
        if (!document.hidden && this.auth.isLoggedIn) {
          this.triggerTabRefresh(this.activeTab(), true);
        }
      }, 20000);
    }
  }

  ngAfterViewInit() {
    this.triggerTabRefresh(this.activeTab(), true);
  }

  ngOnDestroy() {
    clearInterval(this.syncInterval);
    if (typeof window !== 'undefined') {
      window.removeEventListener('focus', this.onFocusSync);
      window.removeEventListener('app-tab-select', this.onTabSelectEvent);
      document.removeEventListener('visibilitychange', this.onFocusSync);
    }
  }

  selectTab(index: number) {
    if (index < 0 || index >= this.tabs.length) return;
    this.activeTab.set(index);
    this.location.replaceState(`/tabs/${this.tabs[index]}`);
    this.triggerTabRefresh(index, true);
  }

  private syncFromUrl(url: string) {
    const matched = this.tabs.findIndex((t) => url.includes(`/tabs/${t}`));
    if (matched < 0) return;
    this.selectTab(matched);
  }

  private triggerTabRefresh(index: number, silent = false) {
    if (index === 0) this.dashboardPage?.load();
    if (index === 1) this.visitorsPage?.load(silent);
    if (index === 2) this.meetingsPage?.load(silent);
    if (index === 3) this.accountPage?.load();
  }
}
