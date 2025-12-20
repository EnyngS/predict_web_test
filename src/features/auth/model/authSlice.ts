import { createSlice } from '@reduxjs/toolkit';

import type { RootState } from '../../../app/store';

type AuthState = {
  isAuthenticated: boolean;
};

const initialState: AuthState = {
  isAuthenticated: false,
};

const slice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    login(state) {
      state.isAuthenticated = true;
    },
    logout(state) {
      state.isAuthenticated = false;
    },
  },
});

export const { login, logout } = slice.actions;
export const authReducer = slice.reducer;

export const selectIsAuthenticated = (state: RootState) => state.auth.isAuthenticated;
