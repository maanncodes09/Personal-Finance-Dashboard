import { useRef, useState } from 'react';
import { parseReceipt } from '../utils/receiptParser';

const MAX_BYTES = 10 * 1024 * 1024;

// Reads a receipt photo in the browser (Tesseract.js, loaded only when used) and hands the guess to the parent.
// It never saves anything: the parent pre-fills a form the user must confirm.
export default function ReceiptScanner({ onResult }) {
  const input = useRef(null);
  const [state, setState] = useState({ phase: 'idle' });

  const scan = async (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) return setState({ phase: 'error', message: 'Please choose an image file (photo or screenshot of the receipt).' });
    if (file.size > MAX_BYTES) return setState({ phase: 'error', message: 'That image is over 10 MB. Try a smaller photo.' });
    setState({ phase: 'reading', progress: 0 });
    let worker;
    try {
      const { createWorker } = await import('tesseract.js');
      worker = await createWorker('eng', 1, { logger: (m) => m.status === 'recognizing text' && setState({ phase: 'reading', progress: Math.round(m.progress * 100) }) });
      const { data } = await worker.recognize(file);
      const found = parseReceipt(data.text);
      if (found.amount === null && !found.date && !found.merchant) {
        setState({ phase: 'error', message: 'Could not read anything useful from that image. Try a clearer, well-lit photo, or enter the details manually.' });
      } else {
        onResult(found);
        setState({ phase: 'done', found });
      }
    } catch {
      setState({ phase: 'error', message: 'Receipt scanning failed. Check your connection (the reader downloads language data on first use) or enter the details manually.' });
    } finally {
      await worker?.terminate();
      if (input.current) input.current.value = '';
    }
  };

  return (
    <div className="scanner">
      <input ref={input} id="receipt-file" type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => scan(e.target.files?.[0])} />
      <label htmlFor="receipt-file" className={`btn${state.phase === 'reading' ? ' disabled' : ''}`} aria-disabled={state.phase === 'reading'}>
        {state.phase === 'reading' ? `Reading receipt… ${state.progress || 0}%` : 'Scan a receipt'}
      </label>
      {state.phase === 'done' && (
        <p className="alert alert-warn" role="status">
          Filled in from the receipt: {[state.found.amount !== null && `amount ${state.found.amount}`, state.found.date && `date ${state.found.date}`, state.found.merchant && `description "${state.found.merchant}"`].filter(Boolean).join(', ')}.
          Automatic reading can be wrong, so please check every field before saving.
        </p>
      )}
      {state.phase === 'error' && <p className="form-alert" role="alert">{state.message}</p>}
    </div>
  );
}
