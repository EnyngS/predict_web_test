import { createSlice } from '@reduxjs/toolkit';
import type { PayloadAction } from '@reduxjs/toolkit';

export type User = {
  id: string | null;
  name: string | null;
};

type UserState = User;

const initialState: UserState = {
  id: null,
  name: null,
};

const slice = createSlice({
  name: 'user',
  initialState,
  reducers: {
    setUser(state, action: PayloadAction<User | null>) {
      state.id = action.payload?.id ?? null;
      state.name = action.payload?.name ?? null;
    },
    clearUser(state) {
      state.id = null;
      state.name = null;
    },
  },
});

export const { setUser, clearUser } = slice.actions;
export const userReducer = slice.reducer;
