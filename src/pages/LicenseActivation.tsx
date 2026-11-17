import { AuthScreen } from './Login';
import React, { useState } from 'react';
import { CheckCircle, AlertCircle, Clock, CalendarDays, Crown, Infinity } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { licenseService } from '../services/license';

type LicensePlan = {
  id: string;
  label: string;
  description: string;
  icon: React.ReactNode;
  durataMesi?: number;
};

const plans: LicensePlan[] = [
  {
    id: 'trial',
    label: 'Prova',
    description: '1 mese gratuito',
    icon: <Clock size={24} />,
    durataMesi: 1,
  },
  {
    id: 'monthly',
    label: 'Mensile',
    description: 'Rinnovo ogni mese',
    icon: <CalendarDays size={24} />,
    durataMesi: 1,
  },
  {
    id: 'annual',
    label: 'Annuale',
    description: '12 mesi',
    icon: <Crown size={24} />,
    durataMesi: 12,
  },
  {
    id: 'lifetime',
    label: 'A vita',
    description: 'Nessuna scadenza',
    icon: <Infinity size={24} />,
  },
];

export const LicenseActivation: React.FC = () => {
  const [selectedPlan, setSelectedPlan] = useState<string>('annual');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleActivate = async () => {
    setError(null);
    setLoading(true);

    try {
      const plan = plans.find(p => p.id === selectedPlan)!;

      // Genera la chiave internamente e attivala
      const generated = await licenseService.generateLicenseKey(plan.id, plan.durataMesi);
      await licenseService.activateLicense(generated.key);

      setSuccess(true);
      setTimeout(async () => {
        try { const { relaunch } = await import('@tauri-apps/plugin-process'); await relaunch(); } catch { window.location.reload(); }
      }, 1500);
    } catch (err: any) {
      setError(err.message || 'Errore durante l\'attivazione');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthScreen>
      <div className="text-center mb-7">
        <h1 className="text-[26px] font-bold" style={{ letterSpacing: '-0.02em' }}>Attiva la licenza</h1>
        <p className="text-sm mt-1" style={{ color: 'var(--color-text-secondary)' }}>Scegli la durata della licenza.</p>
      </div>
      {success ? (
        <div role="status" className="text-center py-4">
          <CheckCircle size={44} className="mx-auto mb-3" style={{ color: 'var(--color-success)' }} aria-hidden />
          <p className="text-[17px] font-semibold">Licenza attivata</p>
          <p className="text-sm mt-1" style={{ color: 'var(--color-text-muted)' }}>Riavvio in corso…</p>
        </div>
      ) : (
        <div className="space-y-5">
          <div role="radiogroup" aria-label="Durata della licenza" className="grid grid-cols-2 gap-2">
            {plans.map((plan) => {
              const scelto = selectedPlan === plan.id;
              return (
                <button
                  key={plan.id}
                  type="button"
                  role="radio"
                  aria-checked={scelto}
                  onClick={() => setSelectedPlan(plan.id)}
                  disabled={loading}
                  className="relative p-3.5 rounded-2xl text-left transition-colors disabled:opacity-50"
                  style={{
                    background: scelto ? 'color-mix(in srgb, var(--color-primary) 12%, var(--card-bg))' : 'var(--card-bg)',
                    boxShadow: scelto ? 'inset 0 0 0 2px var(--color-primary)' : 'inset 0 0 0 1px var(--glass-border)',
                  }}
                >
                  <div className="mb-1.5" style={{ color: scelto ? 'var(--color-primary)' : 'var(--color-text-muted)' }}>{plan.icon}</div>
                  <p className="text-sm font-semibold">{plan.label}</p>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>{plan.description}</p>
                </button>
              );
            })}
          </div>
          {error && (
            <div role="alert" className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium" style={{ background: 'color-mix(in srgb, var(--color-danger) 12%, var(--card-bg))', color: 'var(--color-danger)' }}>
              <AlertCircle size={16} className="shrink-0 mt-0.5" aria-hidden />
              {error}
            </div>
          )}
          <Button type="button" size="lg" className="w-full" onClick={handleActivate} loading={loading}>
            {loading ? 'Attivazione…' : 'Attiva'}
          </Button>
        </div>
      )}
    </AuthScreen>
  );
};
