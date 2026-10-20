import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';

import { AcceptInvitation } from './accept-invitation';

describe('AcceptInvitation', () => {
  let component: AcceptInvitation;
  let fixture: ComponentFixture<AcceptInvitation>;
  let http: HttpTestingController;
  const token = 'a'.repeat(64);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AcceptInvitation],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ token }) } },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AcceptInvitation);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    component.ngOnInit();
    http.expectOne((request) => request.url.endsWith(`/auth/invitations/${token}`)).flush({
      data: {
        email: 'member@example.test',
        company: { id: 'company-1', name: 'Empresa Demo' },
        role: { id: 'role-1', name: 'Operador' },
        expires_at: '2026-08-23T12:00:00Z',
      },
    });
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('accepts the invitation with matching passwords', () => {
    component.form.setValue({
      name: 'Miembro',
      password: 'password-seguro',
      passwordConfirmation: 'password-seguro',
    });
    component.onSubmit();

    const request = http.expectOne((candidate) => candidate.url.endsWith('/auth/invitations/accept'));
    expect(request.request.body).toEqual({
      token,
      name: 'Miembro',
      password: 'password-seguro',
      password_confirmation: 'password-seguro',
    });
    request.flush({
      user: { id: 'user-1', name: 'Miembro', email: 'member@example.test' },
    });
    expect(localStorage.getItem('auth_token')).toBeNull();
  });
});
