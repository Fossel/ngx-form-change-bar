import { Injectable, signal } from '@angular/core';

export interface Product {
  name: string;
  price: string;
  stock: string;
  glaze: string;
  shipping: string;
  description: string;
  visible: boolean;
}

/** Stand-in for a backend: keeps the last saved product while you switch pages. */
@Injectable({ providedIn: 'root' })
export class ProductStore {
  readonly product = signal<Product>({
    name: 'Morning mug',
    price: '24',
    stock: '18',
    glaze: 'Cobalt',
    shipping: 'Parcel',
    description: 'Hand thrown, holds 300 ml and is dishwasher safe.',
    visible: true,
  });
  /** Only the first visit starts with a few unsaved changes, like in a real session. */
  demoChangesShown = false;

  save(product: Product): Promise<void> {
    // This is where an HTTP request would normally go.
    return new Promise((resolve) =>
      setTimeout(() => {
        this.product.set(product);
        resolve();
      }, 600),
    );
  }
}
