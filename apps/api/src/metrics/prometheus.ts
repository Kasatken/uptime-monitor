export interface Sample {
  labels?: Record<string, string>;
  value: number;
}

export interface Metric {
  name: string;
  help: string;
  samples: Sample[];
}

const escapeLabel = (value: string) =>
  value.replaceAll('\\', '\\\\').replaceAll('\n', '\\n').replaceAll('"', '\\"');

const formatLabels = (labels: Record<string, string> = {}) => {
  const entries = Object.entries(labels);
  if (entries.length === 0) return '';
  return `{${entries.map(([key, value]) => `${key}="${escapeLabel(value)}"`).join(',')}}`;
};

/** Prometheus text exposition format, gauges only: no client library needed for this. */
export function renderMetrics(metrics: Metric[]): string {
  return `${metrics
    .map((metric) =>
      [
        `# HELP ${metric.name} ${metric.help}`,
        `# TYPE ${metric.name} gauge`,
        ...metric.samples.map(
          (sample) => `${metric.name}${formatLabels(sample.labels)} ${sample.value}`,
        ),
      ].join('\n'),
    )
    .join('\n\n')}\n`;
}
