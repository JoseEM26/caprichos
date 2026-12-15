import '@testing-library/jest-dom/vitest';

import { configure } from '@testing-library/react';

// findBy*/waitFor esperan hasta 5 s (por defecto 1 s): evita falsos fallos por lentitud de la máquina o del CI
configure({ asyncUtilTimeout: 5000 });

// La URL no se arrastra entre pruebas (algunas vistas guardan filtros en ella)
import { afterEach } from 'vitest';
afterEach(() => {
  try {
    window.history.replaceState(null, '', '/');
    // El carrito también se respalda en localStorage: no se arrastra entre pruebas
    window.localStorage.clear();
  } catch {
    // entorno sin window
  }
});
