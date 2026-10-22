import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { HttpHeaders, HttpClient, HttpClientModule } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { AppGlobalService } from './app-global.service';

const httpOptions = {
  headers: new HttpHeaders({
    'Content-Type': 'application/json',
    'X-Timezone-Offset': AppGlobalService.ClientTimeZone.GetTimezoneOffset(),
  })
};

const httpxwwwOptions = {
  headers: new HttpHeaders({
    'Content-Type': 'application/x-www-form-urlencoded',
    'X-Timezone-Offset': AppGlobalService.ClientTimeZone.GetTimezoneOffset(),
  })
};

@Injectable({
  providedIn: 'root'
})
export class MismatchCasesService {

  constructor(private http: HttpClient) { }

  GetFeedMismatchedCasesByCaseCode(casecode: any): Observable<any> {
    const httpAuthOptions = {
      headers: new HttpHeaders({
        'Content-Type': 'application/json',
        'x-access-token': AppGlobalService.CurrentSession,
        'X-Timezone-Offset': AppGlobalService.ClientTimeZone.GetTimezoneOffset()
      })
    };

    return this.http.get<any>(environment.BASE_API_URL + '/api/mismatchcases/getbycasecode/' + encodeURIComponent(casecode), httpAuthOptions);
  }

  GetFeedTransactionUccFolioAssociateTag(): Observable<any> {
    const httpAuthOptions = {
      headers: new HttpHeaders({
        'Content-Type': 'application/json',
        'x-access-token': AppGlobalService.CurrentSession,
        'X-Timezone-Offset': AppGlobalService.ClientTimeZone.GetTimezoneOffset()
      })
    };

    return this.http.get<any>(environment.BASE_API_URL + '/api/mismatchcases/getassociatetag', httpAuthOptions);
  }

  UpdateFeedTransactionUccFolioSubBrokerCode(inputData: any): Observable<any> {
    const httpAuthOptions = {
      headers: new HttpHeaders({
        // 'Content-Type': 'application/json',
        'x-access-token': AppGlobalService.CurrentSession,
        'X-Timezone-Offset': AppGlobalService.ClientTimeZone.GetTimezoneOffset()
      })
    };

    return this.http.post<any>(environment.BASE_API_URL + '/api/mismatchcases/updateassociatecode', inputData, httpAuthOptions);
  }

  GetFeedTransactionUccFolioFamilyTag(): Observable<any> {
    const httpAuthOptions = {
      headers: new HttpHeaders({
        'Content-Type': 'application/json',
        'x-access-token': AppGlobalService.CurrentSession,
        'X-Timezone-Offset': AppGlobalService.ClientTimeZone.GetTimezoneOffset()
      })
    };

    return this.http.get<any>(environment.BASE_API_URL + '/api/mismatchcases/getfamilytag', httpAuthOptions);
  }

  GetNewFamilyList(feedid: any): Observable<any> {
    const httpAuthOptions = {
      headers: new HttpHeaders({
        'Content-Type': 'application/json',
        'x-access-token': AppGlobalService.CurrentSession,
        'X-Timezone-Offset': AppGlobalService.ClientTimeZone.GetTimezoneOffset()
      })
    };

    return this.http.get<any>(environment.BASE_API_URL + '/api/mismatchcases/getnewfamilylist/' + encodeURIComponent(feedid), httpAuthOptions);
  }

  GetFeedTransactionUccFolioFamilyMemberList(feedid: any, clientid: any): Observable<any> {
    const httpAuthOptions = {
      headers: new HttpHeaders({
        'Content-Type': 'application/json',
        'x-access-token': AppGlobalService.CurrentSession,
        'X-Timezone-Offset': AppGlobalService.ClientTimeZone.GetTimezoneOffset()
      })
    };

    return this.http.get<any>(environment.BASE_API_URL + '/api/mismatchcases/getfamilymembers/' + encodeURIComponent(feedid) + '/' + encodeURIComponent(clientid), httpAuthOptions);
  }

  UpdateFeedTransactionUccFolioFamilyTag(inputData: any): Observable<any> {
    const httpAuthOptions = {
      headers: new HttpHeaders({
        // 'Content-Type': 'application/json',
        'x-access-token': AppGlobalService.CurrentSession,
        'X-Timezone-Offset': AppGlobalService.ClientTimeZone.GetTimezoneOffset()
      })
    };

    return this.http.post<any>(environment.BASE_API_URL + '/api/mismatchcases/updatefamilyucc', inputData, httpAuthOptions);
  }

  GetFeedTransactionUccFolioTransfer(page: number = 1, pageSize: number = 100, search: string = ''): Observable<any> {
    const httpAuthOptions = {
      headers: new HttpHeaders({
        'Content-Type': 'application/json',
        'x-access-token': AppGlobalService.CurrentSession,
        'X-Timezone-Offset': AppGlobalService.ClientTimeZone.GetTimezoneOffset()
      }),
      params: { page: String(page), pageSize: String(pageSize), search: search || '' }
    };

    return this.http.get<any>(environment.BASE_API_URL + '/api/mismatchcases/getfoliotransfer', httpAuthOptions);
  }

  GetFeedTransactionUccFolio(feedid: any): Observable<any> {
    const httpAuthOptions = {
      headers: new HttpHeaders({
        'Content-Type': 'application/json',
        'x-access-token': AppGlobalService.CurrentSession,
        'X-Timezone-Offset': AppGlobalService.ClientTimeZone.GetTimezoneOffset()
      })
    };

    return this.http.get<any>(environment.BASE_API_URL + '/api/mismatchcases/getfeed/' + encodeURIComponent(feedid), httpAuthOptions);
  }

  GetClientAccountTransfer(feedid: any): Observable<any> {
    const httpAuthOptions = {
      headers: new HttpHeaders({
        'Content-Type': 'application/json',
        'x-access-token': AppGlobalService.CurrentSession,
        'X-Timezone-Offset': AppGlobalService.ClientTimeZone.GetTimezoneOffset()
      })
    };

    return this.http.get<any>(environment.BASE_API_URL + '/api/mismatchcases/gettransferaccounts/' + encodeURIComponent(feedid), httpAuthOptions);
  }

  SaveClientFolioTransfer(inputData: any): Observable<any> {
    const httpAuthOptions = {
      headers: new HttpHeaders({
        // 'Content-Type': 'application/json',
        'x-access-token': AppGlobalService.CurrentSession,
        'X-Timezone-Offset': AppGlobalService.ClientTimeZone.GetTimezoneOffset()
      })
    };

    return this.http.post<any>(environment.BASE_API_URL + '/api/mismatchcases/savefoliotransfer', inputData, httpAuthOptions);
  }

  GetFeedTransactionMismatchUnits(): Observable<any> {
    const httpAuthOptions = {
      headers: new HttpHeaders({
        'Content-Type': 'application/json',
        'x-access-token': AppGlobalService.CurrentSession,
        'X-Timezone-Offset': AppGlobalService.ClientTimeZone.GetTimezoneOffset()
      })
    };

    return this.http.get<any>(environment.BASE_API_URL + '/api/mismatchcases/mismatchunits', httpAuthOptions);
  }

  SaveFeedTransactionMultiBroker(inputData: any): Observable<any> {
    const httpAuthOptions = {
      headers: new HttpHeaders({
        // 'Content-Type': 'application/json',
        'x-access-token': AppGlobalService.CurrentSession,
        'X-Timezone-Offset': AppGlobalService.ClientTimeZone.GetTimezoneOffset()
      })
    };

    return this.http.post<any>(environment.BASE_API_URL + '/api/mismatchcases/savemultibroker', inputData, httpAuthOptions);
  }

  // AUTO-MAP-ORPHAN-FOLIOS-2026-10
  GetAutoResolvableOrphanFolios(): Observable<any> {
    const httpAuthOptions = { headers: new HttpHeaders({ 'Content-Type':'application/json', 'x-access-token': AppGlobalService.CurrentSession, 'X-Timezone-Offset': AppGlobalService.ClientTimeZone.GetTimezoneOffset() }) };
    return this.http.get<any>(environment.BASE_API_URL + '/api/mismatchcases/autoresolvepreview', httpAuthOptions);
  }
  ApplyAutoResolveOrphanFolios(inputData: any): Observable<any> {
    const httpAuthOptions = { headers: new HttpHeaders({ 'Content-Type':'application/json', 'x-access-token': AppGlobalService.CurrentSession, 'X-Timezone-Offset': AppGlobalService.ClientTimeZone.GetTimezoneOffset() }) };
    return this.http.post<any>(environment.BASE_API_URL + '/api/mismatchcases/autoresolvecommit', inputData, httpAuthOptions);
  }
}
