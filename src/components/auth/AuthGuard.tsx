import React, { useState, useEffect, ReactNode } from 'react';
import { useAuthStore, entraConVecchioRicordami } from '../../stores/authStore';
import { SplashScreen } from './SplashScreen';
import { Login } from '../../pages/Login';
import { FirstUserRegistration } from '../../pages/FirstUserRegistration';

interface AuthGuardProps {
  children: ReactNode;
}

export const AuthGuard: React.FC<AuthGuardProps> = ({ children }) => {
  const { isAuthenticated, checkIfUsersExist, verifySession, clearError } = useAuthStore();
  const [showSplash, setShowSplash] = useState(true);
  const [isVerifying, setIsVerifying] = useState(true);
  const [usersExist, setUsersExist] = useState(false);

  useEffect(() => {
    const verify = async () => {
      setIsVerifying(true);

      // Verifica se esistono utenti nel sistema
      const exist = await checkIfUsersExist();
      setUsersExist(exist);
      if (exist) {
        // Sessione ricordata ("Ricordami"): si entra senza riscrivere la password
        if (useAuthStore.getState().sessionToken) await verifySession();
        // "Ricordami" della 0.7: si entra da soli un'ultima volta; se non va, il login parte pulito
        else if (!(await entraConVecchioRicordami(useAuthStore.getState().login).catch(() => false))) clearError();
      }

      setIsVerifying(false);
    };

    verify();
  }, [checkIfUsersExist, verifySession, clearError]);

  useEffect(() => {
    // Un minimo breve evita il lampo dell'avvio; prima l'attesa fissa era di 3,5 s
    const minSplashTime = setTimeout(() => setShowSplash(false), 600);
    return () => clearTimeout(minSplashTime);
  }, []);

  // Mostra lo splash durante la verifica
  if (showSplash || isVerifying) {
    return <SplashScreen />;
  }

  // Se autenticato, mostra l'app (priorità massima)
  if (isAuthenticated) {
    return <>{children}</>;
  }

  // Se non esistono utenti, mostra form registrazione primo utente
  if (!usersExist) {
    return <FirstUserRegistration />;
  }

  // Se non autenticato, mostra login
  return <Login />;
};
