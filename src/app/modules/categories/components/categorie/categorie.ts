import { AppIcon } from '../../../../shared/components/app-icon/app-icon';
import { PaginateTableDirective } from '../../../../shared/directives/paginate-table.directive';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PERMISSIONS } from '../../../../core/constants/permissions.constants';
import { Auth } from '../../../auth/service/auth';
import { Category } from '../../models/category.model';
import { CategoryService } from '../../services/category';

type CategoryStatusFilter = 'all' | 'active' | 'inactive';

@Component({
  selector: 'app-categorie',
  imports: [AppIcon, PaginateTableDirective, RouterLink, RouterOutlet],
  templateUrl: './categorie.html',
  styleUrl: './categorie.css',
})
export class Categorie implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(Auth);
  private readonly categoryService = inject(CategoryService);

  readonly categories = this.categoryService.categories;
  readonly isLoading = this.categoryService.isLoading;
  readonly error = this.categoryService.error;
  readonly search = signal('');
  readonly status = signal<CategoryStatusFilter>('all');
  readonly canCreateCategory = computed(() => this.auth.hasPermission(PERMISSIONS.CATEGORIES_CREATE));
  readonly activeCount = computed(() => this.categories().filter((category) => category.active).length);
  readonly inactiveCount = computed(() => this.categories().length - this.activeCount());
  readonly classifiedProducts = computed(() =>
    this.categories().reduce((total, category) => total + (category.products_count ?? 0), 0),
  );
  readonly filteredCategories = computed(() => {
    const query = this.search().trim().toLocaleLowerCase('es-EC');
    const status = this.status();

    return this.categories().filter((category) => {
      const matchesStatus = status === 'all' || (status === 'active' ? category.active : !category.active);
      const haystack = `${this.getCategoryName(category)} ${this.getCategoryDescription(category)}`
        .toLocaleLowerCase('es-EC');
      return matchesStatus && (!query || haystack.includes(query));
    });
  });

  ngOnInit(): void {
    this.loadCategories();
  }

  loadCategories(): void {
    this.categoryService.list().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => undefined });
  }

  updateSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  setStatus(status: CategoryStatusFilter): void {
    this.status.set(status);
  }

  getCategoryName(category: Category): string {
    return this.resolveText(category, ['name']) || 'Sin nombre';
  }

  getCategoryDescription(category: Category): string {
    return this.resolveText(category, ['description']) || 'Sin descripción registrada';
  }

  getCategoryStatus(category: Category): string {
    return category.active ? 'Activa' : 'Inactiva';
  }

  getCategoryInitials(category: Category): string {
    return this.getCategoryName(category)
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word.charAt(0))
      .join('')
      .toUpperCase();
  }

  private resolveText(category: Category, keys: string[]): string | null {
    for (const key of keys) {
      const value = category[key];
      if (typeof value === 'string' && value.trim()) return value.trim();
    }
    return null;
  }
}
