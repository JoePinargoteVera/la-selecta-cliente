# La Selecta · Aplicación web

Sistema de una tercena y despensa, con Angular y CSS nativo. La identidad, los componentes compartidos y las capas de frontend y backend se documentan en [Rediseño y arquitectura](../docs/REDISENO_LA_SELECTA.md) y en [Sistema visual](../DESIGN.md).

La guía funcional completa está disponible en [Manual de usuario](docs/MANUAL_DE_USUARIO.md).

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 21.2.0.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. This HTTP setup is for local development only; use the TLS deployment configuration before exposing the application to a network.

The development API URL is `http://localhost:8000/api` (Laravel `php artisan serve`). Keep this local development server bound to localhost. See the [transport security guide](../facturacion-server/docs/transport-security.md) for the production HTTPS/TLS setup.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
