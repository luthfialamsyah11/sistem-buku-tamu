import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { ApiResponse } from './models';

type Params = Record<string, string | number | boolean | null | undefined>;

@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);
  private baseUrl = environment.apiUrl;
  private cache = new Map<string, ApiResponse<any>>();
  private inflight = new Map<string, Promise<ApiResponse<any>>>();

  peek<T>(path: string, params?: Params): T | null {
    const key = this.cacheKey(path, params);
    const hit = this.cache.get(key);
    return hit ? (hit.data as T) : null;
  }

  async get<T>(path: string, params?: Params): Promise<ApiResponse<T>> {
    const key = this.cacheKey(path, params);
    const existing = this.inflight.get(key);
    if (existing) {
      return existing as Promise<ApiResponse<T>>;
    }

    const reqPromise = firstValueFrom(
      this.http.get<ApiResponse<T>>(this.url(path), { params: this.toParams(params) }),
    )
      .then((res) => {
        if (res && res.success !== false) {
          this.cache.set(key, res);
        }
        return res;
      })
      .finally(() => {
        this.inflight.delete(key);
      });

    this.inflight.set(key, reqPromise);
    return reqPromise;
  }

  async post<T>(path: string, body: unknown = {}) {
    const res = await firstValueFrom(this.http.post<ApiResponse<T>>(this.url(path), body));
    this.invalidateCache();
    return res;
  }

  async put<T>(path: string, body: unknown) {
    const res = await firstValueFrom(this.http.put<ApiResponse<T>>(this.url(path), body));
    this.invalidateCache();
    return res;
  }

  async patch<T>(path: string, body: unknown) {
    const res = await firstValueFrom(this.http.patch<ApiResponse<T>>(this.url(path), body));
    this.invalidateCache();
    return res;
  }

  async delete<T>(path: string) {
    const res = await firstValueFrom(this.http.delete<ApiResponse<T>>(this.url(path)));
    this.invalidateCache();
    return res;
  }

  invalidateCache() {
    this.cache.clear();
  }

  private url(path: string) {
    return `${this.baseUrl}${path}`;
  }

  private cacheKey(path: string, params?: Params): string {
    const p = this.toParams(params).toString();
    return p ? `${path}?${p}` : path;
  }

  private toParams(params?: Params) {
    let httpParams = new HttpParams();
    Object.entries(params ?? {}).forEach(([key, value]) => {
      if (value !== null && value !== undefined && value !== '' && value !== false) {
        httpParams = httpParams.set(key, String(value));
      }
    });
    return httpParams;
  }
}
