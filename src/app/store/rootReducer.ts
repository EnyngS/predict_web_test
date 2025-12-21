import { combineReducers } from '@reduxjs/toolkit';

import { authReducer } from '../../features/auth/model/authSlice';
import { predictionReducer } from '../../features/prediction/model/predictionSlice';
import { userReducer } from '../../features/auth/model/userSlice';
import { baseApi } from '../api/baseApi';

export const rootReducer = combineReducers({
  user: userReducer,
  auth: authReducer,
  prediction: predictionReducer,
  [baseApi.reducerPath]: baseApi.reducer,
});
