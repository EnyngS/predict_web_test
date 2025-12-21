
import { clearUser, setUser } from '../../features/auth/model/userSlice';
import { login, logout } from '../../features/auth/model/authSlice';
import { toggleEnabled, setEnabled, setStrategy, setConfidenceThreshold } from '../../features/prediction/model/predictionSlice';

export const actionCreators = {
  setUser, 
  clearUser,
  toggleEnabled, setEnabled, setStrategy, setConfidenceThreshold,
  login, logout
};
