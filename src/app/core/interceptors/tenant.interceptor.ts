import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { TenantService } from '../services/tenant.service';
export const tenantInterceptor: HttpInterceptorFn = (req,next) => {
  const tenants=inject(TenantService);
  return next(req.clone({setHeaders:{'X-Tenant-Id':tenants.selectedTenantId()}}));
};
