import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { LEGACY_TOKEN_STORAGE_KEYS } from './app/core/constants/app.constants';

for (const key of Object.values(LEGACY_TOKEN_STORAGE_KEYS)) {
  localStorage.removeItem(key);
}

bootstrapApplication(App, appConfig)
  .catch((err) => console.error(err));
