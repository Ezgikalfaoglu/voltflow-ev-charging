// "That time is taken" dialog. OWNER: Berfin.
// Opens when the server refuses a reservation (409 SLOT_UNAVAILABLE) and shows the alternatives
// the server sent. One click on an alternative books it.
// Props:
//   open          show the dialog or not
//   message       why the time was refused (the message of the server)
//   alternatives  [{ chargerId, chargerLabel, start, end }], nearest first
//   busy          true while a booking request is running (the buttons cannot be pressed twice)
//   onPick(alternative)  the customer chose one
//   onClose       the customer closed the dialog to choose another time in the form
import Button from '../../components/Button.jsx';
import Modal from '../../components/Modal.jsx';
import { formatTimeRange } from '../../lib/format.js';

export default function AlternativesDialog({ open, message, alternatives = [], busy = false, onPick, onClose }) {
  return (
    <Modal
      open={open}
      title="That time is taken"
      onClose={onClose}
      footer={<Button variant="secondary" onClick={onClose} disabled={busy}>Choose another time</Button>}
    >
      <div className="stack">
        <p>{message}</p>

        {alternatives.length === 0 && <p className="muted">There is no free time near it on a charger with the same connector.</p>}

        {alternatives.length > 0 && (
          <>
            <p className="muted">These times are free. Choose one to book it now:</p>
            <ul className="list stack stack--sm" aria-label="Alternative times">
              {alternatives.map((alternative) => (
                <li key={`${alternative.chargerId} ${alternative.start}`}>
                  <Button variant="secondary" block icon="clock" disabled={busy} onClick={() => onPick(alternative)}>
                    Charger {alternative.chargerLabel} · {formatTimeRange(alternative.start, alternative.end)}
                  </Button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Modal>
  );
}
