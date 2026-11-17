import React, { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { licenseService } from '../../services/license';
import { LicenseActivation } from '../../pages/LicenseActivation';

interface LicenseGuardProps {
  children: React.ReactNode;
}

export const LicenseGuard: React.FC<LicenseGuardProps> = ({ children }) => {
  const [isValid, setIsValid] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    checkLicense();
  }, []);

  const checkLicense = async () => {
    try {
      // Prima installazione: se non esistono utenti, bypassa il controllo licenza
      // per permettere la creazione del primo admin
      const usersExist = await invoke<boolean>('check_users_exist');
      if (!usersExist) {
        setIsValid(true);
        setLoading(false);
        return;
      }

      const valid = await licenseService.validateLicense();
      setIsValid(valid);
    } catch (error) {
      console.error('License validation failed:', error);
      setIsValid(false);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="app-shell min-h-screen flex items-center justify-center" data-tauri-drag-region>
        <p role="status" className="text-sm" style={{ color: 'var(--color-text-muted)' }}>Verifica della licenza…</p>
      </div>
    );
  }

  if (!isValid) {
    return <LicenseActivation />;
  }

  return <>{children}</>;
};
