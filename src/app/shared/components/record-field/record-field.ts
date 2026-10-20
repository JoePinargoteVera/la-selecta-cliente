import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  contentChild,
  ElementRef,
  inject,
  input,
  output,
  Renderer2,
} from '@angular/core';
import { NgControl } from '@angular/forms';
import { AppIcon } from '../app-icon/app-icon';

let nextFieldId = 0;

@Component({
  selector: 'app-record-field',
  imports: [AppIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './record-field.html',
  styleUrl: './record-field.css',
})
export class RecordField {
  private readonly renderer = inject(Renderer2);
  private readonly control = contentChild<NgControl, ElementRef<HTMLElement>>(NgControl, {
    read: ElementRef,
  });
  readonly labelId = `record-field-${++nextFieldId}-label`;
  readonly hintId = `${this.labelId}-hint`;
  readonly errorId = `${this.labelId}-error`;
  readonly label = input.required<string>();
  readonly editable = input(false);
  readonly editing = input(false);
  readonly disabled = input(false);
  readonly error = input('');
  readonly hint = input('');
  readonly edit = output<void>();

  constructor() {
    // Associate the projected control with only its title; hints and select options
    // must not become part of the field's accessible name.
    afterRenderEffect({
      earlyRead: () => {
        const control = this.control()?.nativeElement;
        const hint = this.hint();
        const error = this.error();
        if (!control) return null;
        const describedBy = (control.getAttribute('aria-describedby') ?? '')
          .split(/\s+/)
          .filter((id) => id && id !== this.hintId && id !== this.errorId);
        if (hint) describedBy.push(this.hintId);
        if (error) describedBy.push(this.errorId);
        return { control, describedBy: describedBy.join(' ') };
      },
      write: (state) => {
        const field = state();
        if (!field) return;
        this.renderer.setAttribute(field.control, 'aria-labelledby', this.labelId);
        if (field.describedBy) {
          this.renderer.setAttribute(field.control, 'aria-describedby', field.describedBy);
        } else {
          this.renderer.removeAttribute(field.control, 'aria-describedby');
        }
      },
    });
  }
}
