// Moves the availability view between days. OWNER: Berfin.
// Props: date (YYYY-MM-DD) and onChange(nextDate).
import Button from '../../components/Button.jsx';
import { addDays, todayLocal } from '../../../shared/time.js';

export default function DayNavigator({ date, onChange }) {
  return (
    <div className="row" role="group" aria-label="Change availability day">
      <Button variant="secondary" icon="chevronLeft" onClick={() => onChange(addDays(date, -1))}>
        Previous day
      </Button>
      <Button variant="secondary" onClick={() => onChange(todayLocal())}>Today</Button>
      <Button variant="secondary" icon="chevronRight" onClick={() => onChange(addDays(date, 1))}>
        Next day
      </Button>
    </div>
  );
}
