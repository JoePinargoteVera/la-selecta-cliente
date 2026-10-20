import { AbstractControl, FormGroup } from '@angular/forms';

export class FormHelper {
  
  static getErrorMessage(
    control: AbstractControl | null
  ): string {

    if (!control || !control.errors || !control.touched) {
      return '';
    }

    if (control.errors['required']) {
      return 'Este campo es obligatorio';
    }

    if (control.errors['minlength']) {
      return `Mínimo ${control.errors['minlength'].requiredLength} caracteres`;
    }

    if (control.errors['email']) {
      return 'Ingresa un correo válido';
    }

    return 'Campo inválido';
  }

  static markFormGroupTouched(form: FormGroup): void {
    Object.values(form.controls).forEach((control) => {
      control.markAsTouched();

      if (control instanceof FormGroup) {
        this.markFormGroupTouched(control);
      }
    });
  }
}