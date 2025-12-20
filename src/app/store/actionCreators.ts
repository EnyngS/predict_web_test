
import { clearUser, setUser } from '../../entities/user/model/userSlice';
import { toggleEnabled, setEnabled, setStrategy, setConfidenceThreshold } from '../../features/prediction/model/predictionSlice';

export const actionCreators = {
  setUser, 
  clearUser,
  toggleEnabled, setEnabled, setStrategy, setConfidenceThreshold
};
