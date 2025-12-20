import type { RootState } from '../../../app/store';

export const selectUser = (state: RootState) => state.user;
export const selectUserName = (state: RootState) => state.user.name;
