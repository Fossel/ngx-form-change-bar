import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideFormChangeBar } from 'ngx-form-change-bar';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // App-weite Standardwerte für alle Änderungsleisten.
    provideFormChangeBar({ saveShortcut: true, warnOnLeave: true }),
  ],
};
