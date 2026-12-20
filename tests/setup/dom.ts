import { cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';

// Component tests share one DOM. Unmount after each test so queries stay clean.
afterEach(() => {
  cleanup();
});
