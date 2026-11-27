import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAmount, parseDate, parseMerchant, parseReceipt } from './receiptParser.js';

const TODAY = new Date('2026-11-22T00:00:00Z');
const SAMPLE = `SPICE GARDEN RESTAURANT
GSTIN: 29ABCDE1234F1Z5
Tel 9876543210
Date: 05/11/2026  Time 20:41
Butter Naan   2   120.00
Paneer Tikka  1   280.00
Sub Total        400.00
CGST 2.5%         10.00
SGST 2.5%         10.00
Grand Total      420.00
Thank you`;

test('full receipt: grand total, date and merchant', () => {
  assert.deepEqual(parseReceipt(SAMPLE, { today: TODAY }), { amount: 420, amountSource: 'total line', date: '2026-11-05', merchant: 'SPICE GARDEN RESTAURANT' });
});

test('amount: Rs prefix and thousands separators', () => assert.equal(parseAmount('Total: Rs. 1,250.00').amount, 1250));
test('amount: Indian digit grouping', () => assert.equal(parseAmount('Net Payable  1,25,000.50').amount, 125000.5));
test('amount: sub total and tax lines are not the total', () => assert.equal(parseAmount('Sub Total 900.00\nGST 18% 162.00\nTotal 1062.00').amount, 1062));
test('amount: a plain Total line ignoring item counts', () => assert.equal(parseAmount('Total items 4\nTotal 560.00').amount, 560));
test('amount: wrapped onto the next line', () => assert.equal(parseAmount('Amount Due\n349.00').amount, 349));
test('amount: ignores phone numbers and dates', () => assert.equal(parseAmount('Tel 9876543210\n05/11/2026\nTotal 99.00').amount, 99));
test('amount: falls back to the largest decimal amount', () => assert.deepEqual(parseAmount('Tea 20.00\nSamosa 45.50\nCash 100.00'), { amount: 100, source: 'largest amount' }));
test('amount: nothing usable gives null', () => assert.deepEqual(parseAmount('Thank you\nVisit again'), { amount: null, source: null }));
test('amount: zero is never returned', () => assert.equal(parseAmount('Total 0.00').amount, null));

test('date formats', () => {
  assert.equal(parseDate('2026-11-05', TODAY), '2026-11-05');
  assert.equal(parseDate('5 Nov 2026', TODAY), '2026-11-05');
  assert.equal(parseDate('Nov 5, 2026', TODAY), '2026-11-05');
  assert.equal(parseDate('05-11-26', TODAY), '2026-11-05');
  assert.equal(parseDate('05.11.2026', TODAY), '2026-11-05');
});
test('date: dd/mm is preferred, mm/dd used only when dd/mm is impossible', () => {
  assert.equal(parseDate('03/04/2026', TODAY), '2026-04-03');
  assert.equal(parseDate('11/18/2026', TODAY), '2026-11-18');
});
test('date: impossible, far-future and ancient dates are rejected', () => {
  assert.equal(parseDate('31/02/2026', TODAY), null);
  assert.equal(parseDate('01/01/2030', TODAY), null);
  assert.equal(parseDate('01/01/1999', TODAY), null);
});

test('merchant: skips headers and number-heavy lines', () => {
  assert.equal(parseMerchant('TAX INVOICE\n12345 67890\nCity Mart Superstore\nBill no 22'), 'City Mart Superstore');
  assert.equal(parseMerchant('1234\n5678'), null);
});

test('amount: words that merely look like a month are not treated as dates', () => {
  assert.equal(parseAmount('Sub Total 900.00\nGST 18% 162.00\nTotal 1062.00').amount, 1062);
  assert.equal(parseDate('Item 12\nMar 5 2026 and May 31, 2026', TODAY), '2026-03-05');
});

test('empty or missing text never throws', () => {
  assert.deepEqual(parseReceipt('', { today: TODAY }), { amount: null, amountSource: null, date: null, merchant: null });
  assert.deepEqual(parseReceipt(undefined, { today: TODAY }), { amount: null, amountSource: null, date: null, merchant: null });
});
