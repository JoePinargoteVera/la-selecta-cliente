import { Router, RouterOutlet } from '@angular/router';

export class Routing {
  router!: Router;

  irARuta(ruta : string): void {
    // 3. Usar router.navigate
    this.router.navigate([ruta]);
  }
}
