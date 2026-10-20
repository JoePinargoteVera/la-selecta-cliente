import { Component, computed, effect, input, model, output } from '@angular/core';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-search-component',
  imports: [FormsModule],
  templateUrl: './search-component.html',
  styleUrl: './search-component.css',
})
export class SearchComponent<T extends Object> {
  // Lista completa que se va a filtrar (la pasa el componente padre)
  items = input.required<T[]>();

  // Campo del objeto sobre el que se busca (ej: 'nombre', 'descripcion')
  campoBusqueda = input.required<keyof T>();

  // Término de búsqueda, con soporte de two-way binding vía [(termino)]
  termino = model<string>('');

  // Emite el resultado filtrado cada vez que cambia
  resultado = output<T[]>();

  // Filtrado reactivo: se recalcula solo cuando cambian items() o termino()
  resultados = computed(() => {
    const texto = this.termino().trim().toLowerCase();
    const lista = this.items();

    if (!texto) return lista;

    const campo = this.campoBusqueda();
    return lista.filter((item) => String(item[campo]).toLowerCase().includes(texto));
  });

  constructor() {
    // Cada vez que cambia el resultado computado, lo emitimos hacia el padre
    effect(() => {
      this.resultado.emit(this.resultados());
    });
  }

  limpiar() {
    this.termino.set('');
  }
}
