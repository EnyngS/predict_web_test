import {  useDispatch, useSelector, type TypedUseSelectorHook } from 'react-redux';

// import { actionCreators } from '../slices/actionCreators';
import { bindActionCreators } from '@reduxjs/toolkit';
import { useMemo } from 'react';
import type { AppDispatch, RootState } from '../../../app/store';
import { actionCreators } from '../../../app/store/actionCreators';
// import type { AppDispatch, RootState } from '../AppStore';

export const useAppDispatch = () => useDispatch<AppDispatch>();
export const useAppState: TypedUseSelectorHook<RootState> = useSelector;

export const useActions = () => {
    const dispatch = useAppDispatch();
    return useMemo(() => bindActionCreators(actionCreators, dispatch), [dispatch]);
};

