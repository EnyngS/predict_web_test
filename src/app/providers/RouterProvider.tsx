import { BrowserRouter } from 'react-router-dom';
import type { PropsWithChildren } from 'react';

export const RouterProvider = ({ children }: PropsWithChildren) => (
  <BrowserRouter>{children}</BrowserRouter>
);
