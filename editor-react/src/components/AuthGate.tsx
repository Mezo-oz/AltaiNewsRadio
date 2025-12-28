/**
 * AuthGate Component
 * 
 * Wraps the editor and handles authentication.
 * Fail closed - shows error on unauthorized access.
 */

import { ReactNode } from 'react';
import { useAuth } from '../hooks/useAuth';
import { LoginForm } from './LoginForm';

interface AuthGateProps {
  children: ReactNode;
}

export function AuthGate({ children }: AuthGateProps) {
  const { user, isAdmin, loading, error, signIn, signOut } = useAuth();

  // Loading state
  if (loading) {
    return (
      <div className="auth-loading">
        <div className="spinner" />
        <p>Authenticating...</p>
      </div>
    );
  }

  // Error state (fail closed)
  if (error) {
    return (
      <div className="auth-error">
        <h2>⛔ Access Denied</h2>
        <p>{error}</p>
        <button onClick={() => window.location.reload()}>Try Again</button>
      </div>
    );
  }

  // Not signed in
  if (!user || !isAdmin) {
    return <LoginForm onSignIn={signIn} />;
  }

  // Authorized
  return (
    <>
      <div className="auth-header">
        <span className="user-email">{user.email}</span>
        <button onClick={signOut} className="sign-out-btn">
          Sign Out
        </button>
      </div>
      {children}
    </>
  );
}
