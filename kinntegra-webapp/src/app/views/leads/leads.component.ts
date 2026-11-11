import { Component, OnInit } from '@angular/core';
import { NgbDropdown, NgbDropdownModule, NgbModal, NgbModalOptions, NgbModule, NgbNavModule } from '@ng-bootstrap/ng-bootstrap';
import { HeaderRightTemplateComponent } from '../../templates/header-right-template/header-right-template.component';
import { NewLeadModalComponent } from '../../templates/new-lead-modal/new-lead-modal.component';
import { ColumnMode, SelectionType, NgxDatatableModule } from '@swimlane/ngx-datatable';
import { CommonModule } from '@angular/common';
import { LeadFilterModalComponent } from '../../templates/lead-filter-modal/lead-filter-modal.component';
import { LeadService } from '../../services/lead.service';
import { map } from 'rxjs';
import { HttpClientModule } from '@angular/common/http';
import { Router } from '@angular/router';
import { DeleteConfirmationDialogComponent } from '../../templates/delete-confirmation-dialog/delete-confirmation-dialog.component';
import { ActionConfirmationDialogComponent } from '../../templates/action-confirmation-dialog/action-confirmation-dialog.component';
import { AlertDialogComponent } from '../../templates/alert-dialog/alert-dialog.component';
import { Apperrormessage } from '../../models/apperrormessage';
import { AppCryptoService } from '../../services/app-crypto.service';
import { FormsModule } from '@angular/forms';
import date from 'date-and-time';
import { AnimationLoader, AnimationOptions, LottieComponent, provideLottieOptions } from 'ngx-lottie';
import { AnimationItem } from 'lottie-web';
import { ClientService } from '../../services/client.service';
import { AppGlobalService } from '../../services/app-global.service';


@Component({
  selector: 'app-leads',
  standalone: true,
  imports: [HeaderRightTemplateComponent, NgbNavModule, NgxDatatableModule, NgbDropdown, CommonModule, FormsModule, NgbDropdownModule, HttpClientModule, NgbModule, LottieComponent],
  templateUrl: './leads.component.html',
  styleUrl: './leads.component.scss',
  providers: [
    provideLottieOptions({
      player: () => import(/* webpackChunkName: 'lottie-web' */ 'lottie-web'),
    }),
    AnimationLoader, LeadService, AppCryptoService, ClientService]
})
export class LeadsComponent implements OnInit {
  appErrors!: Apperrormessage[];
  ColumnMode = ColumnMode;
  SelectionType = SelectionType;

  objLeads: any = [];
  objLeadsAll: any = [];
  objLeadsIntroduction: any = [];
  objLeadsIntroductionAll: any = [];
  objLeadsComprehensive: any = [];
  objLeadsComprehensiveAll: any = [];
  objLeadsAccount: any = [];
  objLeadsAccountAll: any = [];
  // Accounts tab server-side pagination state
  accountsPage: number = 1;
  accountsPageSize: number = 10;
  accountsTotal: number = 0;
  accountsSortBy: string = 'ClientName';
  accountsSortDir: string = 'asc';
  accountsSearchDebounceHandle: any = null;
  // Leads tab server-side pagination state
  leadsPage: number = 1;
  leadsPageSize: number = 10;
  leadsTotal: number = 0;
  leadsSortBy: string = 'LeadDate';
  leadsSortDir: string = 'asc';
  leadsSearchDebounceHandle: any = null;
  // Introduction tab server-side pagination state
  introPage: number = 1;
  introPageSize: number = 10;
  introTotal: number = 0;
  introSortBy: string = 'LeadDate';
  introSortDir: string = 'asc';
  introSearchDebounceHandle: any = null;
  // Comprehensive tab server-side pagination state
  compPage: number = 1;
  compPageSize: number = 10;
  compTotal: number = 0;
  compSortBy: string = 'LeadDate';
  compSortDir: string = 'asc';
  compSearchDebounceHandle: any = null;
  objSearchKeyword: string = '';
  activeTab: number = 1;
  AssociateId: any;

  lottieOptions: AnimationOptions = {
    path: 'assets/lottiefiles/workinprogress.json',
  };

  constructor(
    private modalService: NgbModal,
    private leadService: LeadService,
    private router: Router,
    private appCryptoService: AppCryptoService,
    private clientService: ClientService,
  ) { }

  ngOnInit(): void {
    this.AssociateId = AppGlobalService.CurrentAssociate;
    this.getLeads();
    this.getLeadsIntroduction();
    this.getLeadsComprehensive();
    this.getLeadsAccount();
  }

  getLeads() {
    this.leadService.GetLeadListPaged(
      this.leadsPage,
      this.leadsPageSize,
      this.objSearchKeyword || '',
      this.leadsSortBy,
      this.leadsSortDir
    ).subscribe((result: any) => {
      if (result && result.Status) {
        const mapped = (result.Data || []).map((item: any) => {
          const fn = (item.FirstName || '').charAt(0);
          const ln = (item.LastName || '').charAt(0);
          const ClientInitials = `${fn}${ln}`;
          const ClientName = `${item.FirstName || ''} ${item.LastName || ''}`.trim();
          return { ...item, ClientInitials, ClientName };
        });
        this.objLeads = mapped;
        this.objLeadsAll = mapped;
        this.leadsTotal = result.TotalCount || 0;
      } else {
        this.objLeads = [];
        this.objLeadsAll = [];
        this.leadsTotal = 0;
      }
    });
  }

  onLeadsPage(event: any): void {
    const nextPage = (event && typeof event.offset === 'number') ? (event.offset + 1) : 1;
    if (nextPage === this.leadsPage) return;
    this.leadsPage = nextPage;
    this.getLeads();
  }

  getLeadsIntroduction() {
    this.leadService.GetLeadIntroductionListPaged(
      this.introPage,
      this.introPageSize,
      this.objSearchKeyword || '',
      this.introSortBy,
      this.introSortDir
    ).subscribe((result: any) => {
      if (result && result.Status) {
        const mapped = (result.Data || []).map((item: any) => {
          const name = (item.FamilyName || '').toUpperCase().replace('& FAMILY', '').trim();
          const nameArray = name.split(' ');
          const firstInitial = nameArray[0] ? nameArray[0].charAt(0) : '';
          const lastInitial = nameArray.length > 1 ? nameArray[nameArray.length - 1].charAt(0) : '';
          const ClientInitials = `${firstInitial}${lastInitial}`;
          const ClientName = `${item.FamilyName || ''}`;
          return { ...item, ClientInitials, ClientName };
        });
        this.objLeadsIntroduction = mapped;
        this.objLeadsIntroductionAll = mapped;
        this.introTotal = result.TotalCount || 0;
      } else {
        this.objLeadsIntroduction = [];
        this.objLeadsIntroductionAll = [];
        this.introTotal = 0;
      }
    });
  }

  onIntroPage(event: any): void {
    const nextPage = (event && typeof event.offset === 'number') ? (event.offset + 1) : 1;
    if (nextPage === this.introPage) return;
    this.introPage = nextPage;
    this.getLeadsIntroduction();
  }

  getLeadsComprehensive() {
    this.leadService.GetLeadComprehensiveListPaged(
      this.compPage,
      this.compPageSize,
      this.objSearchKeyword || '',
      this.compSortBy,
      this.compSortDir
    ).subscribe((result: any) => {
      if (result && result.Status) {
        const mapped = (result.Data || []).map((item: any) => {
          const name = (item.FamilyName || '').toUpperCase().replace('& FAMILY', '').trim();
          const nameArray = name.split(' ');
          const firstInitial = nameArray[0] ? nameArray[0].charAt(0) : '';
          const lastInitial = nameArray.length > 1 ? nameArray[nameArray.length - 1].charAt(0) : '';
          const ClientInitials = `${firstInitial}${lastInitial}`;
          const ClientName = `${item.FamilyName || ''}`;
          return { ...item, ClientInitials, ClientName };
        });
        this.objLeadsComprehensive = mapped;
        this.objLeadsComprehensiveAll = mapped;
        this.compTotal = result.TotalCount || 0;
      } else {
        this.objLeadsComprehensive = [];
        this.objLeadsComprehensiveAll = [];
        this.compTotal = 0;
      }
    });
  }

  onCompPage(event: any): void {
    const nextPage = (event && typeof event.offset === 'number') ? (event.offset + 1) : 1;
    if (nextPage === this.compPage) return;
    this.compPage = nextPage;
    this.getLeadsComprehensive();
  }

  getLeadsAccount() {
    this.clientService.GetClientAccountListByAssociateIdPaged(
      this.AssociateId,
      this.accountsPage,
      this.accountsPageSize,
      this.objSearchKeyword || '',
      this.accountsSortBy,
      this.accountsSortDir
    ).subscribe((result: any) => {
      if (result && result.Status) {
        const mapped = (result.Data || []).map((item: any) => {
          let name = (item.FirstAccountHolderName || '').toUpperCase().trim();
          let nameArray = name.split(' ');
          let firstInitial = nameArray[0] ? nameArray[0].charAt(0) : '';
          let lastInitial = '';
          if (nameArray.length > 1) {
            lastInitial = nameArray[nameArray.length - 1].charAt(0);
          }
          const ClientInitials = `${firstInitial}${lastInitial}`;
          const ClientName = item.AccountHolderName + ((item.NomineeName != '') ? ' | Nom: ' + item.NomineeName : '') + ((item.GaurdianName != '') ? ' | GD: ' + item.GaurdianName : '');
          return { ...item, ClientInitials, ClientName };
        });
        this.objLeadsAccount = mapped;
        this.objLeadsAccountAll = mapped;
        this.accountsTotal = result.TotalCount || 0;
      } else {
        this.objLeadsAccount = [];
        this.objLeadsAccountAll = [];
        this.accountsTotal = 0;
      }
    });
  }

  // Called by ngx-datatable (externalPaging) when the user changes page.
  onAccountsPage(event: any): void {
    // ngx-datatable emits { count, pageSize, limit, offset } (0-based offset).
    const nextPage = (event && typeof event.offset === 'number') ? (event.offset + 1) : 1;
    if (nextPage === this.accountsPage) return;
    this.accountsPage = nextPage;
    this.getLeadsAccount();
  }

  onEditLead(row: any) {
    let ngbModalOptions: NgbModalOptions = {
      backdrop: 'static',
      keyboard: false,
      size: 'lg'
    };
    const modalRef = this.modalService.open(NewLeadModalComponent, ngbModalOptions);
    modalRef.componentInstance.leadId = row.Id;
    modalRef.componentInstance.mode = 'edit';
  }


  onDeleteLead(row: any) {
    let ngbModalOptions: NgbModalOptions = {
      backdrop: 'static',
      keyboard: false,
    };
    const modalRef = this.modalService.open(DeleteConfirmationDialogComponent, ngbModalOptions);

    var inputData = {
      Id: row.Id
    };

    modalRef.result.then(result => {
      if (result == true) {
        // this.isBusy = true;
        // this.isBusyDelete = true;
        this.leadService.DeleteLead(inputData).subscribe(
          (res) => {
            // this.isBusy = false;
            // this.isBusyDelete = false;
            const dialogRefC = this.modalService.open(ActionConfirmationDialogComponent, ngbModalOptions);
            dialogRefC.componentInstance.message = "Lead record delete successfully.";
            dialogRefC.result.then(result => {
              if (result == true) {
                this.modalService.dismissAll();
                this.router.routeReuseStrategy.shouldReuseRoute = () => false;
                this.router.onSameUrlNavigation = 'reload';
                this.router.navigate(['leads']);
              }
            });
          },
          (err) => {
            // this.isBusy = false;
            // this.isBusyDelete = false;
            this.modalService.dismissAll();
            this.appErrors = [];
            this.appErrors.push({ Title: err.error });
            const modalRef = this.modalService.open(AlertDialogComponent);
            modalRef.componentInstance.data = this.appErrors;
          }
        );
      }
    });

  }

  onNewLeadClick(): void {
    let ngbModalOptions: NgbModalOptions = {
      backdrop: 'static',
      keyboard: false,
      size: 'lg'
    };
    const modalRef = this.modalService.open(NewLeadModalComponent, ngbModalOptions);
    modalRef.componentInstance.leadId = '414E2B5048745659672B513D';
    modalRef.componentInstance.mode = 'create';
  }

  onFilterClick(): void {
    let ngbModalOptions: NgbModalOptions = {
      backdrop: 'static',
      keyboard: false,
      size: 'lg'
    };
    const modalRef = this.modalService.open(LeadFilterModalComponent, ngbModalOptions);
  }

  onProceedIntro(row: any) {
    this.router.routeReuseStrategy.shouldReuseRoute = () => false;
    this.router.onSameUrlNavigation = 'reload';
    this.router.navigate(['client-introduction/' + row.ClientId + '/' + row.Id + '/' + this.appCryptoService.ParamEncrypt('create')]);
  }

  onProceedDataGathering(row: any) {
    this.router.routeReuseStrategy.shouldReuseRoute = () => false;
    this.router.onSameUrlNavigation = 'reload';
    this.router.navigate(['client-introduction/' + row.ClientId + '/' + row.Id + '/' + this.appCryptoService.ParamEncrypt('create')]);
  }

  onProceedAccountDataGathering(row: any) {
    this.router.routeReuseStrategy.shouldReuseRoute = () => false;
    this.router.onSameUrlNavigation = 'reload';
    this.router.navigate(['client-introduction/' + row.ClientId + '/' + row.LeadId + '/' + this.appCryptoService.ParamEncrypt('edit')]);
  }

  onProceedAccountOpening(row: any) {
    this.router.routeReuseStrategy.shouldReuseRoute = () => false;
    this.router.onSameUrlNavigation = 'reload';
    this.router.navigate(['client-introduction/' + row.ClientId + '/' + row.Id + '/' + this.appCryptoService.ParamEncrypt('create')]);
  }

  onProceedTransaction(row: any) { }

  onViewClientAccount(row: any) {
    this.router.routeReuseStrategy.shouldReuseRoute = () => false;
    this.router.onSameUrlNavigation = 'reload';
    this.router.navigate(['client-introduction/' + row.ClientId + '/' + row.LeadId + '/' + this.appCryptoService.ParamEncrypt('view')]);
  }

  onEditClientAccount(row: any) {
    this.router.routeReuseStrategy.shouldReuseRoute = () => false;
    this.router.onSameUrlNavigation = 'reload';
    this.router.navigate(['client-introduction/' + row.ClientId + '/' + row.LeadId + '/' + this.appCryptoService.ParamEncrypt('edit')]);
  }

  onEditClient(row: any) {
    this.router.routeReuseStrategy.shouldReuseRoute = () => false;
    this.router.onSameUrlNavigation = 'reload';
    this.router.navigate(['client-introduction/' + row.ClientId + '/' + row.Id + '/' + this.appCryptoService.ParamEncrypt('edit')]);
  }

  onDeleteClient(row: any) {
    console.log(row.ClientId);
    let ngbModalOptions: NgbModalOptions = {
      backdrop: 'static',
      keyboard: false,
    };
    const modalRef = this.modalService.open(DeleteConfirmationDialogComponent, ngbModalOptions);

    var inputData = {
      Id: row.ClientId
    };

    modalRef.result.then(result => {
      if (result == true) {
        this.clientService.DeleteClient(inputData).subscribe(
          (res) => {
            const dialogRefC = this.modalService.open(ActionConfirmationDialogComponent, ngbModalOptions);
            dialogRefC.componentInstance.message = "Client record delete successfully.";
            dialogRefC.result.then(result => {
              if (result == true) {
                this.modalService.dismissAll();
                this.router.routeReuseStrategy.shouldReuseRoute = () => false;
                this.router.onSameUrlNavigation = 'reload';
                this.router.navigate(['leads']);
              }
            });
          },
          (err) => {
            this.modalService.dismissAll();
            this.appErrors = [];
            this.appErrors.push({ Title: err.error });
            const modalRef = this.modalService.open(AlertDialogComponent);
            modalRef.componentInstance.data = this.appErrors;
          }
        );
      }
    });
  }

  searchClientRecord(): void {
    // Server-side search for all tabs: debounce then refetch page 1 of the active tab.
    switch (this.activeTab) {
      case 1:
        if (this.leadsSearchDebounceHandle) { clearTimeout(this.leadsSearchDebounceHandle); }
        this.leadsSearchDebounceHandle = setTimeout(() => {
          this.leadsPage = 1;
          this.getLeads();
        }, 300);
        break;
      case 2:
        if (this.introSearchDebounceHandle) { clearTimeout(this.introSearchDebounceHandle); }
        this.introSearchDebounceHandle = setTimeout(() => {
          this.introPage = 1;
          this.getLeadsIntroduction();
        }, 300);
        break;
      case 3:
        if (this.compSearchDebounceHandle) { clearTimeout(this.compSearchDebounceHandle); }
        this.compSearchDebounceHandle = setTimeout(() => {
          this.compPage = 1;
          this.getLeadsComprehensive();
        }, 300);
        break;
      case 4:
        if (this.accountsSearchDebounceHandle) { clearTimeout(this.accountsSearchDebounceHandle); }
        this.accountsSearchDebounceHandle = setTimeout(() => {
          this.accountsPage = 1;
          this.getLeadsAccount();
        }, 300);
        break;
    }
  }

  animationCreated(animationItem: AnimationItem): void {
  }
}
