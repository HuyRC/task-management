import MaterialIcon from './MaterialIcon';
import { useTranslation } from 'react-i18next';
import { checkPasswordStrength } from '../../utils/password';

interface PasswordStrengthMeterProps {
  password: string;
}

export function PasswordStrengthMeter({ password }: PasswordStrengthMeterProps) {
  const { t } = useTranslation();
  if (!password) return null;

  const result = checkPasswordStrength(password);

  const levelColor =
    result.level === 'strong'
      ? '#10b981'
      : result.level === 'medium'
        ? '#f59e0b'
        : '#ef4444';

  const levelLabel =
    result.level === 'strong'
      ? t('account.pw_strength_strong', 'Mạnh')
      : result.level === 'medium'
        ? t('account.pw_strength_medium', 'Trung bình')
        : t('account.pw_strength_weak', 'Yếu');

  const rules = [
    { ok: result.minLength, label: t('account.pw_rule_len', 'Ít nhất 8 ký tự') },
    { ok: result.hasLower, label: t('account.pw_rule_lower', 'Chữ thường (a-z)') },
    { ok: result.hasUpper, label: t('account.pw_rule_upper', 'Chữ hoa (A-Z)') },
    { ok: result.hasNumber, label: t('account.pw_rule_number', 'Số (0-9)') },
    { ok: result.hasSpecial, label: t('account.pw_rule_special', 'Ký tự đặc biệt (!@#$...)') },
  ];

  const activeBars = result.level === 'strong' ? 3 : result.level === 'medium' ? 2 : 1;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '4px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <div style={{ display: 'flex', gap: '4px', flex: 1 }}>
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              style={{
                height: '4px',
                flex: 1,
                borderRadius: '999px',
                background: idx <= activeBars ? levelColor : 'var(--color-border)',
                transition: 'background 0.2s ease',
              }}
            />
          ))}
        </div>
        <span style={{ fontSize: '11px', fontWeight: 600, color: levelColor }}>
          {levelLabel}
        </span>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 12px' }}>
        {rules.map((r) => (
          <span
            key={r.label}
            style={{
              fontSize: '11px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              color: r.ok ? '#10b981' : 'var(--color-text-muted)',
              fontWeight: r.ok ? 600 : 400,
            }}
          >
            <span role="img" aria-label={t(r.ok ? 'account.pw_rule_met' : 'account.pw_rule_unmet')}>
              <MaterialIcon icon={r.ok ? 'Check' : 'RadioButtonUnchecked'} size={12} />
            </span>
            <span>{r.label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
