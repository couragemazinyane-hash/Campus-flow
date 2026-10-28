import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatCurrency,
  formatRange,
  sanitizeInput,
  convertBetweenCurrencies,
  DEFAULT_RATES,
} from './campusflow-logic';

test('formatCurrency formats USD correctly', () => {
  assert.equal(formatCurrency(0, 'USD'), 'Free / Custom');
  assert.equal(formatCurrency(15, 'USD'), '$15');
  assert.equal(formatCurrency(19.99, 'USD', DEFAULT_RATES, 2), '$19.99');
});

test('formatCurrency formats ZMW correctly', () => {
  assert.equal(formatCurrency(1, 'ZMW', { usdToZmw: 27000, usdToZar: 18.5 }), 'K27,000');
  assert.equal(formatCurrency(2, 'ZMW', { usdToZmw: 27000, usdToZar: 18.5 }), 'K54,000');
});

test('formatCurrency formats ZAR correctly', () => {
  assert.equal(formatCurrency(10, 'ZAR', { usdToZmw: 27000, usdToZar: 18.5 }), 'R185');
});

test('formatRange formats price bounds', () => {
  assert.equal(formatRange(0, 10, 'USD'), 'Free / Custom');
  assert.equal(formatRange(10, 20, 'USD'), '$10 – $20');
});

test('sanitizeInput escapes HTML tags and prevents script injection', () => {
  const dirty = '<script>alert("xss")</script>';
  const clean = sanitizeInput(dirty);
  assert.equal(clean.includes('<script>'), false);
  assert.equal(clean, '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
});

test('convertBetweenCurrencies handles round trips', () => {
  const usd = 100;
  const zmw = convertBetweenCurrencies(usd, 'USD', 'ZMW');
  assert.equal(zmw, 2700000);
  const backToUsd = convertBetweenCurrencies(zmw, 'ZMW', 'USD');
  assert.equal(backToUsd, 100);
});
