import { createSlice } from '@reduxjs/toolkit';
import type { PayloadAction } from '@reduxjs/toolkit';

import type { RootState } from '../../../app/store';

export type PredictionStrategy = 'none' | 'prefetch-data' | 'prefetch-and-prerender';

export type PredictionState = {
  enabled: boolean;
  strategy: PredictionStrategy;
  confidenceThreshold: number;
};

const initialState: PredictionState = {
  enabled: false,
  strategy: 'none',
  confidenceThreshold: 0.5,
};

const slice = createSlice({
  name: 'prediction',
  initialState,
  reducers: {
    toggleEnabled(state) {
      state.enabled = !state.enabled;
    },
    setEnabled(state, action: PayloadAction<boolean>) {
      state.enabled = action.payload;
    },
    setStrategy(state, action: PayloadAction<PredictionStrategy>) {
      state.strategy = action.payload;
    },
    setConfidenceThreshold(state, action: PayloadAction<number>) {
      state.confidenceThreshold = action.payload;
    },
  },
});

export const { toggleEnabled, setEnabled, setStrategy, setConfidenceThreshold } =
  slice.actions;

export const predictionReducer = slice.reducer;

export const selectPrediction = (state: RootState) => state.prediction;
