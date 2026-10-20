import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { APP_API, AUTH_ENDPOINTS } from '../../../core/constants/app.constants';

import { Auth } from './auth';

describe('Auth', () => {
  let service: Auth;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(Auth);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('shares concurrent current-user requests between route guards', () => {
    const users: string[] = [];
    service.me().subscribe((user) => users.push(user.id));
    service.me().subscribe((user) => users.push(user.id));

    http.expectOne(`${APP_API.BASE_URL}${AUTH_ENDPOINTS.ME}`).flush({
      data: { id: 'user-1', company_id: 'company-1', name: 'Admin', email: 'admin@example.test' },
    });

    expect(users).toEqual(['user-1', 'user-1']);
  });
});
