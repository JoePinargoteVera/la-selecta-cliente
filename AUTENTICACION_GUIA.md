# Guía de Implementación - Sistema de Autenticación Angular 21

## 📋 Resumen de Cambios

Se ha implementado un sistema completo de autenticación para Angular 21 con las siguientes características:

### ✅ Características Implementadas

1. **Servicio Auth con Signals** (`auth.ts`)
   - Manejo de estado con signals (isLoading, isAuthenticated, currentUser, error, successMessage)
   - Métodos login/logout
   - Persistencia de token en localStorage
   - Recuperación automática del estado al iniciar

2. **Interceptores HTTP**
   - **AuthInterceptor**: Agrega el token Bearer a todas las solicitudes
   - **ErrorInterceptor**: Captura y maneja errores del backend

3. **Auth Guard** (`auth-guard.ts`)
   - Protege rutas privadas
   - Redirige a login si no está autenticado
   - Mantiene URL de retorno en queryParams

4. **Componente Login Mejorado**
   - Formulario reactivo con validaciones
   - Manejo de errores y mensajes de éxito
   - Estado de carga durante el login
   - Navegación automática al dashboard

5. **Servicio de Alertas** (`alert.service.ts`)
   - Gestión de alertas con signals
   - Métodos rápidos: success(), error(), warning(), info()
   - Auto-dismiss configurable

## 🚀 Cómo Usar

### 1. Agregar Auth Guard a las Rutas Protegidas

En `app.routes.ts`:

```typescript
import { authGuard } from './modules/auth/guards/auth-guard';

export const routes: Routes = [
  { path: 'login', component: LoginComponent },
  {
    path: 'dashboard',
    component: DashboardComponent,
    canActivate: [authGuard]
  },
  {
    path: 'admin',
    component: AdminComponent,
    canActivate: [authGuard]
  },
  // ... otras rutas
];
```

### 2. Agregar Alert Container al Layout Principal

En `app.html` o `app.component.ts`:

```html
<app-alert-container></app-alert-container>
<!-- El resto del contenido -->
<router-outlet></router-outlet>
```

O en el componente:

```typescript
import { AlertContainerComponent } from './shared/components/alert-container.component';

@Component({
  selector: 'app-root',
  imports: [
    CommonModule,
    RouterModule,
    AlertContainerComponent, // Agregar aquí
    // ... otros imports
  ],
  template: `
    <app-alert-container></app-alert-container>
    <router-outlet></router-outlet>
  `,
})
export class AppComponent {}
```

### 3. Usar el Servicio Auth en Componentes

```typescript
import { Auth } from './modules/auth/service/auth';

export class MyComponent {
  private authService = inject(Auth);

  // Verificar si está autenticado
  isLoggedIn = this.authService.isLoggedIn;

  // Obtener el usuario actual
  currentUser = this.authService.currentUser;

  // Logout
  logout() {
    this.authService.logout();
  }
}
```

### 4. Usar el Servicio de Alertas

```typescript
import { AlertService } from './shared/services/alert.service';

export class MyComponent {
  private alertService = inject(AlertService);

  handleSuccess() {
    this.alertService.success('Operación completada');
  }

  handleError() {
    this.alertService.error('Algo salió mal');
  }

  handleWarning() {
    this.alertService.warning('Ten cuidado');
  }

  handleInfo() {
    this.alertService.info('Información importante');
  }
}
```

## 📁 Estructura de Archivos

```
src/app/
├── modules/auth/
│   ├── components/
│   │   └── login/
│   │       ├── login.ts          (Componente mejorado)
│   │       └── login.html        (Template con validaciones)
│   ├── guards/
│   │   └── auth-guard.ts         (Guard para rutas protegidas)
│   ├── interceptors/
│   │   ├── auth.interceptor.ts   (Agrega token Bearer)
│   │   └── error.interceptor.ts  (Maneja errores)
│   ├── models/
│   │   └── auth.models.ts        (Interfaces)
│   └── service/
│       └── auth.ts               (Servicio principal)
├── shared/
│   ├── components/
│   │   └── alert-container.component.ts
│   └── services/
│       └── alert.service.ts
└── app.config.ts                  (Registra interceptores)
```

## 🔑 Endpoints Esperados del Backend

El servicio espera los siguientes endpoints:

### POST `/api/auth/login`

**Request:**
```json
{
  "email": "user@example.com",
  "password": "password123"
}
```

**Response (Success):**
```json
{
  "token": "eyJ0eXAiOiJKV1QiLCJhbGc...",
  "user": {
    "id": "user-uuid",
    "name": "John Doe",
    "email": "user@example.com",
    "roles": ["admin", "user"]
  },
  "message": "Sesión iniciada correctamente"
}
```

**Response (Error):**
```json
{
  "message": "Credenciales inválidas"
}
```

## 🛡️ Flujo de Autenticación

1. Usuario ingresa credenciales en login
2. Componente valida el formulario
3. Servicio Auth hace POST a `/api/auth/login`
4. AuthInterceptor agrega el token Bearer a futuras solicitudes
5. Si es exitoso:
   - Token y usuario se guardan en localStorage
   - Signals se actualizan
   - Alerta de éxito se muestra
   - Se redirige al dashboard
6. Si hay error:
   - ErrorInterceptor captura el mensaje
   - Alerta de error se muestra
   - Usuario permanece en login

## 📝 Validaciones del Formulario Login

- **Email**: Requerido + formato válido
- **Password**: Requerido + mínimo 6 caracteres

Mensajes de error personalizados se muestran al tocar el campo.

## 🔄 Manejo de Token Expirado

Si el token expira (error 401):
- ErrorInterceptor detecta el error
- Servicio Auth hace logout automático
- Usuario se redirige a login

## ⚙️ Configuración Necesaria

### Variables de Entorno (Opcional)

Puedes agregar a `environment.ts`:

```typescript
export const environment = {
  production: false,
  apiUrl: 'http://localhost:8000/api'
};
```

Luego actualizar el servicio:

```typescript
import { environment } from '../../../../environments/environment';

private readonly API_URL = environment.apiUrl;
```

## 🎯 Próximos Pasos (Recomendados)

1. Implementar refresh token en el backend
2. Agregar remember me funcional
3. Implementar 2FA si es necesario
4. Crear página de recuperación de contraseña
5. Agregar logout automático por inactividad
6. Implementar roles y permisos en el guard

## 🐛 Troubleshooting

### Error: "Cannot read property 'subscribe' of undefined"

Asegúrate de que el servicio auth esté correctamente inyectado:

```typescript
private authService = inject(Auth);
```

### Los alertas no aparecen

Verifica que `AlertContainerComponent` esté en el template principal:

```html
<app-alert-container></app-alert-container>
```

### CORS Error

Asegúrate de que el backend permita solicitudes desde `http://localhost:4200` durante desarrollo local:

```php
// En Laravel CORS middleware
'allowed_origins' => ['http://localhost:4200'],
```

## 📚 Referencias

- [Angular 21 Signals](https://angular.io/guide/signals)
- [Angular HttpInterceptor](https://angular.io/api/common/http/HttpInterceptor)
- [Angular Guards](https://angular.io/api/router/CanActivateFn)
