import MaterialIcon from '../common/MaterialIcon';
import { memo } from 'react';
import styles from './RecurringSelector.module.css';

interface NumberStepperProps {
  value: number | '';
  onChange: (next: number | '') => void;
  min?: number;
  max?: number;
  placeholder?: string;
  allowEmpty?: boolean;
  compact?: boolean;
}

export const NumberStepper = memo(function NumberStepper({
  value,
  onChange,
  min = 1,
  max = 365,
  placeholder,
  allowEmpty = false,
  compact = false,
}: NumberStepperProps) {
  const numericVal = value === '' ? null : Number(value);

  const handleDecrement = () => {
    if (numericVal === null) return;
    if (allowEmpty && numericVal <= min) {
      onChange('');
      return;
    }
    onChange(Math.max(min, numericVal - 1));
  };

  const handleIncrement = () => {
    if (numericVal === null) {
      onChange(min);
      return;
    }
    onChange(Math.min(max, numericVal + 1));
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/[^0-9]/g, '');
    if (raw === '') {
      onChange(allowEmpty ? '' : min);
      return;
    }
    const parsed = parseInt(raw, 10);
    if (!isNaN(parsed)) {
      onChange(Math.min(max, Math.max(allowEmpty ? 1 : min, parsed)));
    }
  };

  const canDecrement = numericVal !== null && (allowEmpty || numericVal > min);
  const canIncrement = numericVal === null || numericVal < max;

  return (
    <div className={`${styles.stepper} ${compact ? styles.stepperCompact : ''}`}>
      <button
        type="button"
        className={styles.stepperBtn}
        onClick={handleDecrement}
        disabled={!canDecrement}
        aria-label="Giảm"
        title="Giảm"
      >
        <MaterialIcon icon="Remove" size={16} />
      </button>
      <input
        type="text"
        inputMode="numeric"
        className={styles.stepperInput}
        value={value}
        placeholder={placeholder}
        onChange={handleInputChange}
      />
      <button
        type="button"
        className={styles.stepperBtn}
        onClick={handleIncrement}
        disabled={!canIncrement}
        aria-label="Tăng"
        title="Tăng"
      >
        <MaterialIcon icon="Add" size={16} />
      </button>
    </div>
  );
});
