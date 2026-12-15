import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localizeCarbonBadge } from '../src/lib/carbon.ts';

test('official results retain the existing Chinese and English presentation', () => {
  assert.deepEqual(localizeCarbonBadge('0.12g of CO2/view', 'Cleaner than 87% of pages tested', 'zh'), {
    value: '0.12 g CO₂ / 次', caption: '比 87% 的已测试页面更清洁', busy: false,
  });
  assert.deepEqual(localizeCarbonBadge('0.12g of CO2/view', 'Cleaner than 87% of pages tested', 'en'), {
    value: '0.12 g CO₂ / view', caption: 'Cleaner than 87% of pages tested', busy: false,
  });
});

test('a measurement arriving after the translated loading caption replaces that caption', () => {
  assert.equal(localizeCarbonBadge('0.12g of CO2/view', '每次访问的估算碳排放Cleaner than 87% of pages tested', 'zh').caption, '比 87% 的已测试页面更清洁');
});

test('zero and small positive emissions keep their existing formatting', () => {
  assert.equal(localizeCarbonBadge('0g of CO2/view', 'Cleaner than 0% of pages tested', 'zh').value, '0.00 g CO₂ / 次');
  assert.equal(localizeCarbonBadge('0.003g of CO2/view', 'Cleaner than 99.5% of pages tested', 'en').value, '<0.01 g CO₂ / view');
});

test('official loading and failure states retain existing messages in both languages', () => {
  assert.deepEqual(localizeCarbonBadge('Measuring CO2…', '', 'zh'), {
    value: '测量中…', caption: '每次访问的估算碳排放', busy: true,
  });
  assert.deepEqual(localizeCarbonBadge('No Result', '', 'zh'), {
    value: '暂不可用', caption: '暂未取得测量结果', busy: false,
  });
  assert.deepEqual(localizeCarbonBadge('No Result', '', 'en'), {
    value: 'Unavailable', caption: 'Measurement is temporarily unavailable', busy: false,
  });
});

test('malformed official results never appear as valid measurements', () => {
  for (const value of ['', 'undefined', 'NaN', '-1', 'Infinity']) {
    assert.equal(localizeCarbonBadge(`${value}g of CO2/view`, 'Cleaner than 80% of pages tested', 'zh').value, '暂不可用');
  }
  assert.equal(localizeCarbonBadge('0.12g of CO2/view', 'Cleaner than 101% of pages tested', 'zh').value, '暂不可用');
});

test('already translated text is left alone so observing the DOM cannot trigger a rewrite loop', () => {
  for (const value of ['测量中…', '暂不可用', '0.12 g CO₂ / 次', '0.12 g CO₂ / view']) {
    assert.equal(localizeCarbonBadge(value, '', 'zh'), null);
  }
});
