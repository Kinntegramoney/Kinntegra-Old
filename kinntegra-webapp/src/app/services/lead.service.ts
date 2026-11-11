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
export class LeadService {

  constructor(private http: HttpClient) { }

  GetLeadList(): Observable<any> {
    const httpAuthOptions = {
      headers: new HttpHeaders({
        'Content-Type': 'application/json',
        'x-access-token': AppGlobalService.CurrentSession,
        'X-Timezone-Offset': AppGlobalService.ClientTimeZone.GetTimezoneOffset()
      })
    };

    return this.http.get<any>(environment.BASE_API_URL + '/api/lead/leadlist', httpAuthOptions);
  }

  GetLeadIntroductionList(): Observable<any> {
    const httpAuthOptions = {
      headers: new HttpHeaders({
        'Content-Type': 'application/json',
        'x-access-token': AppGlobalService.CurrentSession,
        'X-Timezone-Offset': AppGlobalService.ClientTimeZone.GetTimezoneOffset()
      })
    };

    return this.http.get<any>(environment.BASE_API_URL + '/api/lead/leadintroductionlist', httpAuthOptions);
  }

  GetLeadComprehensiveList(): Observable<any> {
    const httpAuthOptions = {
      headers: new HttpHeaders({
        'Content-Type': 'application/json',
        'x-access-token': AppGlobalService.CurrentSession,
        'X-Timezone-Offset': AppGlobalService.ClientTimeZone.GetTimezoneOffset()
      })
    };

    return this.http.get<any>(environment.BASE_API_URL + '/api/lead/leadcomprehensivelist', httpAuthOptions);
  }

  GetLeadAccountList(): Observable<any> {
    const httpAuthOptions = {
      headers: new HttpHeaders({
        'Content-Type': 'application/json',
        'x-access-token': AppGlobalService.CurrentSession,
        'X-Timezone-Offset': AppGlobalService.ClientTimeZone.GetTimezoneOffset()
      })
    };

    return this.http.get<any>(environment.BASE_API_URL + '/api/lead/leadaccountlist', httpAuthOptions);
  }

  GetLeadListPaged(page: number, pageSize: number, search: string, sortBy: string, sortDir: string): Observable<any> {
    const httpAuthOptions = {
      headers: new HttpHeaders({
        'Content-Type': 'application/json',
        'x-access-token': AppGlobalService.CurrentSession,
        'X-Timezone-Offset': AppGlobalService.ClientTimeZone.GetTimezoneOffset()
      })
    };
    const qs = `?page=${page}&pageSize=${pageSize}&search=${encodeURIComponent(search || '')}&sortBy=${encodeURIComponent(sortBy || '')}&sortDir=${sortDir || 'asc'}`;
    return this.http.get<any>(environment.BASE_API_URL + '/api/lead/leadlist/paged' + qs, httpAuthOptions);
  }

  GetLeadIntroductionListPaged(page: number, pageSize: number, search: string, sortBy: string, sortDir: string): Observable<any> {
    const httpAuthOptions = {
      headers: new HttpHeaders({
        'Content-Type': 'application/json',
        'x-access-token': AppGlobalService.CurrentSession,
        'X-Timezone-Offset': AppGlobalService.ClientTimeZone.GetTimezoneOffset()
      })
    };
    const qs = `?page=${page}&pageSize=${pageSize}&search=${encodeURIComponent(search || '')}&sortBy=${encodeURIComponent(sortBy || '')}&sortDir=${sortDir || 'asc'}`;
    return this.http.get<any>(environment.BASE_API_URL + '/api/lead/leadintroductionlist/paged' + qs, httpAuthOptions);
  }

  GetLeadComprehensiveListPaged(page: number, pageSize: number, search: string, sortBy: string, sortDir: string): Observable<any> {
    const httpAuthOptions = {
      headers: new HttpHeaders({
        'Content-Type': 'application/json',
        'x-access-token': AppGlobalService.CurrentSession,
        'X-Timezone-Offset': AppGlobalService.ClientTimeZone.GetTimezoneOffset()
      })
    };
    const qs = `?page=${page}&pageSize=${pageSize}&search=${encodeURIComponent(search || '')}&sortBy=${encodeURIComponent(sortBy || '')}&sortDir=${sortDir || 'asc'}`;
    return this.http.get<any>(environment.BASE_API_URL + '/api/lead/leadcomprehensivelist/paged' + qs, httpAuthOptions);
  }


  GetLeadById(id: any): Observable<any> {
    const httpAuthOptions = {
      headers: new HttpHeaders({
        'Content-Type': 'application/json',
        'x-access-token': AppGlobalService.CurrentSession,
        'X-Timezone-Offset': AppGlobalService.ClientTimeZone.GetTimezoneOffset()
      })
    };

    return this.http.get<any>(environment.BASE_API_URL + '/api/lead/leadbyid/' + encodeURIComponent(id), httpAuthOptions);
  }


  SaveLead(inputData: any): Observable<any> {
    const httpAuthOptions = {
      headers: new HttpHeaders({
        'Content-Type': 'application/json',
        'x-access-token': AppGlobalService.CurrentSession,
        'X-Timezone-Offset': AppGlobalService.ClientTimeZone.GetTimezoneOffset()
      })
    };

    return this.http.post<any>(environment.BASE_API_URL + '/api/lead/savelead', inputData, httpAuthOptions);
  }

  DeleteLead(inputData: any): Observable<any> {
    const httpAuthOptions = {
      headers: new HttpHeaders({
        'Content-Type': 'application/json',
        'x-access-token': AppGlobalService.CurrentSession,
        'X-Timezone-Offset': AppGlobalService.ClientTimeZone.GetTimezoneOffset()
      })
    };

    return this.http.post<any>(environment.BASE_API_URL + '/api/lead/deletelead', inputData, httpAuthOptions);
  }
}
