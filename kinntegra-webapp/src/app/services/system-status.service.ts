import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { environment } from '../../environments/environment';

export interface ModuleFeedStatus {
  ready: boolean;
  usingYesterdayData: boolean;
  estimatedReadyBy: string | null;    // ISO IST
  expectedReadyByIst: string;         // "HH:mm"
  lastFeedSuccess: string | null;     // ISO IST
  pendingFeeds: string[];
}

export interface FeedStatusResponse {
  now: string;
  buy: ModuleFeedStatus;
  sell: ModuleFeedStatus;
}

@Injectable({ providedIn: 'root' })
export class SystemStatusService {
  constructor(private http: HttpClient) {}

  GetFeedStatus(): Observable<{ Status: boolean; Message: string; Data: FeedStatusResponse }> {
    return this.http.get<any>(environment.BASE_API_URL + '/api/appscheduler/feedstatus', {
      headers: new HttpHeaders({ 'Content-Type': 'application/json' })
    });
  }
}
