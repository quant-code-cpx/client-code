import type { UserProfile } from 'src/api/user-manage';

// ----------------------------------------------------------------------

export type AuthState = {
  accessToken: string | null;
  userProfile: UserProfile | null;
  isLoading: boolean;
  mustChangePassword?: boolean;
  passwordChanged?: boolean;
};

export type AuthAction =
  | {
      type: 'AUTH_SUCCESS';
      accessToken: string;
      mustChangePassword?: boolean;
      userProfile: UserProfile | null;
    }
  | { type: 'AUTH_FAILURE' }
  | { type: 'SIGN_IN'; accessToken: string; mustChangePassword?: boolean }
  | { type: 'SIGN_OUT'; passwordChanged?: boolean }
  | { type: 'TOKEN_REFRESHED'; accessToken: string; mustChangePassword?: boolean }
  | { type: 'PROFILE_LOADED'; userProfile: UserProfile | null };

export function authReducer(state: AuthState, action: AuthAction): AuthState {
  switch (action.type) {
    case 'AUTH_SUCCESS':
      return {
        accessToken: action.accessToken,
        userProfile: action.userProfile,
        isLoading: false,
        mustChangePassword: action.mustChangePassword,
      };
    case 'AUTH_FAILURE':
      return { accessToken: null, userProfile: null, isLoading: false };
    case 'SIGN_IN':
      return {
        accessToken: action.accessToken,
        userProfile: null,
        isLoading: false,
        mustChangePassword: action.mustChangePassword,
      };
    case 'SIGN_OUT':
      return {
        accessToken: null,
        userProfile: null,
        isLoading: false,
        passwordChanged: action.passwordChanged,
      };
    case 'TOKEN_REFRESHED':
      return {
        ...state,
        passwordChanged: undefined,
        accessToken: action.accessToken,
        userProfile: action.mustChangePassword ? null : state.userProfile,
        mustChangePassword: action.mustChangePassword,
        isLoading: false,
      };
    case 'PROFILE_LOADED':
      return { ...state, userProfile: action.userProfile };
    default:
      return state;
  }
}
