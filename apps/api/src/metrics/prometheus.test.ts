import { describe, expect, it } from 'vitest';
import { renderMetrics } from './prometheus.js';

describe('renderMetrics', () => {
  it('renders help, type and labelled samples', () => {
    const text = renderMetrics([
      {
        name: 'vigil_monitor_up',
        help: '1 if the monitor answers',
        samples: [{ labels: { name: 'Shop', type: 'http' }, value: 1 }],
      },
      { name: 'vigil_incidents_open', help: 'Open incidents', samples: [{ value: 0 }] },
    ]);
    expect(text).toBe(
      [
        '# HELP vigil_monitor_up 1 if the monitor answers',
        '# TYPE vigil_monitor_up gauge',
        'vigil_monitor_up{name="Shop",type="http"} 1',
        '',
        '# HELP vigil_incidents_open Open incidents',
        '# TYPE vigil_incidents_open gauge',
        'vigil_incidents_open 0',
        '',
      ].join('\n'),
    );
  });

  it('escapes quotes, backslashes and newlines in label values', () => {
    const text = renderMetrics([
      { name: 'm', help: 'h', samples: [{ labels: { name: 'say "hi"\\\nbye' }, value: 1 }] },
    ]);
    expect(text).toContain('m{name="say \\"hi\\"\\\\\\nbye"} 1');
  });
});
