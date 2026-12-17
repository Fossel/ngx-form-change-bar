import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withHashLocation } from '@angular/router';
import { provideFormChangeBar } from 'ngx-form-change-bar';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // Hash URLs so the demo also works on static hosting such as GitHub Pages.
    provideRouter(routes, withHashLocation()),
    // App-wide defaults for all change bars.
    provideFormChangeBar({ saveShortcut: true, historyShortcuts: true, warnOnLeave: true }),
  ],
};
