import { Routes } from '@angular/router';
import { unsavedChangesGuard } from 'ngx-form-change-bar';
import { Orders } from './orders/orders';
import { ProductEditor } from './product-editor/product-editor';

export const routes: Routes = [
  {
    path: '',
    component: ProductEditor,
    canDeactivate: [unsavedChangesGuard],
    title: 'Edit product',
  },
  { path: 'orders', component: Orders, title: 'Orders' },
  { path: '**', redirectTo: '' },
];
