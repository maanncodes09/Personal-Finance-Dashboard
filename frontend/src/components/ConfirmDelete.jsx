import Modal from './Modal';

export default function ConfirmDelete({ title, detail, busy, onCancel, onConfirm }) {
  return (
    <Modal title={title} onClose={onCancel}>
      <p className="muted">{detail}</p>
      <div className="modal-actions">
        <button type="button" className="btn" onClick={onCancel}>Keep it</button>
        <button type="button" className="btn btn-danger" disabled={busy} onClick={onConfirm}>{busy ? 'Deleting…' : 'Delete'}</button>
      </div>
    </Modal>
  );
}
