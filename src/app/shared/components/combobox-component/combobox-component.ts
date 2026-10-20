import {
  Component,
  ElementRef,
  HostListener,
  computed,
  effect,
  inject,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FormValueControl } from '@angular/forms/signals';

@Component({
  selector: 'app-combobox-component',
  imports: [FormsModule],
  templateUrl: './combobox-component.html',
  styleUrl: './combobox-component.css',
})
export class ComboboxComponent<T extends Object> implements FormValueControl<string> {
  private static nextInstanceId = 0;
  readonly listboxId = `combobox-options-${++ComboboxComponent.nextInstanceId}`;

  private readonly elementRef = inject(ElementRef<HTMLElement>);

  // Lista completa de opciones
  items = input.required<T[]>();

  // Campo que se muestra como texto visible (ej: 'name')
  campoTexto = input.required<keyof T>();

  // Campo que se usa como valor real, el que viaja al form (ej: 'id')
  campoValor = input.required<keyof T>();

  placeholder = input<string>('Buscar...');

  // Requerido por FormValueControl: se sincroniza automáticamente con el FieldTree
  // vía [formField]. También sirve para two-way binding manual: [(value)]
  value = model<string>('');

  termino = signal('');
  abierto = signal(false);
  indiceActivo = signal(-1);

  private readonly inputBusqueda = viewChild<ElementRef<HTMLInputElement>>('inputBusqueda');

  opcionesFiltradas = computed(() => {
    const texto = this.termino().trim().toLowerCase();
    const lista = this.items();
    if (!texto) return lista;
    return lista.filter((item) => this.textoDe(item).toLowerCase().includes(texto));
  });

  // La etiqueta ya NO se deriva buscando en items() en cada render (eso es lo
  // que fallaba: si la búsqueda no encontraba coincidencia, se caía al
  // placeholder). Se fija directo en seleccionar(), y solo se resincroniza
  // por effect() cuando el valor cambia desde afuera (ej. al editar un
  // registro existente que ya trae un id precargado).
  private readonly etiquetaInterna = signal('');
  seleccionado = computed(() => this.value() !== '');
  etiquetaSeleccionada = computed(() => this.etiquetaInterna());

  constructor() {
    effect(() => {
      const valorActual = this.value();
      const item = this.items().find((i) => this.valorDe(i) === valorActual);
      // Importante: solo COMPLETA la etiqueta cuando encuentra coincidencia.
      // Nunca la borra por su cuenta (ni si value() está vacío, ni si no
      // encuentra el item). Así este effect no puede pisar lo que
      // seleccionar() o limpiar() ya fijaron explícitamente, aunque el
      // eco del two-way binding con [formField] tarde un ciclo en asentarse.
      if (item) this.etiquetaInterna.set(this.textoDe(item));
    });
  }

  textoDe(item: T): string {
    return String(item[this.campoTexto()]);
  }

  valorDe(item: T): string {
    return String(item[this.campoValor()]);
  }

  optionId(index: number): string {
    return `${this.listboxId}-option-${index}`;
  }

  onSearchTermChange(term: string): void {
    this.termino.set(term);
    this.indiceActivo.set(-1);
  }

  abrir(): void {
    this.abierto.set(true);
    this.termino.set('');
    this.indiceActivo.set(-1);
    queueMicrotask(() => this.inputBusqueda()?.nativeElement.focus());
  }

  onControlKeydown(event: KeyboardEvent): void {
    if (['Enter', ' ', 'ArrowDown'].includes(event.key)) {
      event.preventDefault();
      if (!this.abierto()) this.abrir();
    } else if (event.key === 'Escape') {
      this.abierto.set(false);
    }
  }

  seleccionar(item: T): void {
    this.etiquetaInterna.set(this.textoDe(item));
    this.value.set(this.valorDe(item));
    this.abierto.set(false);
    this.termino.set('');
    queueMicrotask(() => this.focusControl());
  }

  // mousedown en vez de click: si usáramos (click), el navegador le quita el
  // foco al input (blur) ANTES de que el click llegue a dispararse, lo que
  // puede romper la selección. preventDefault() evita ese blur, así el
  // input nunca pierde el foco a mitad de camino y la selección es estable.
  onOpcionMousedown(event: MouseEvent, item: T): void {
    event.preventDefault();
    this.seleccionar(item);
  }

  limpiar(event: Event): void {
    event.stopPropagation();
    this.etiquetaInterna.set('');
    this.value.set('');
    this.termino.set('');
  }

  onKeydown(event: KeyboardEvent): void {
    if (['ArrowDown', 'ArrowUp', 'Enter', 'Escape'].includes(event.key)) {
      event.stopPropagation();
    }

    const opciones = this.opcionesFiltradas();
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        this.indiceActivo.update((i) => Math.min(i + 1, opciones.length - 1));
        break;
      case 'ArrowUp':
        event.preventDefault();
        this.indiceActivo.update((i) => Math.max(i - 1, 0));
        break;
      case 'Enter': {
        event.preventDefault();
        const activo = opciones[this.indiceActivo()];
        if (activo) this.seleccionar(activo);
        break;
      }
      case 'Escape':
        this.abierto.set(false);
        queueMicrotask(() => this.focusControl());
        break;
    }
  }

  @HostListener('document:click', ['$event'])
  onClickFuera(event: MouseEvent): void {
    if (!this.elementRef.nativeElement.contains(event.target as Node)) {
      this.abierto.set(false);
    }
  }

  private focusControl(): void {
    const control = this.elementRef.nativeElement.querySelector('.control') as HTMLElement | null;
    control?.focus();
  }
}
