import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideFormChangeBar } from 'ngx-form-change-bar';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // App-wide defaults for all change bars.
    provideFormChangeBar({ saveShortcut: true, warnOnLeave: true }),
  ],
};
