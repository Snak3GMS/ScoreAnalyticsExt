/**
 * Manages Chart.js instances so previous charts are always destroyed before re-rendering.
 */
export class ChartManager {
  constructor() {
    this.charts = new Map();
  }

  /**
   * Destroys all active Chart.js instances and clears the container.
   * @param {HTMLElement | null} [container]
   */
  destroyAll(container = null) {
    for (const chart of this.charts.values()) {
      chart.destroy();
    }
    this.charts.clear();
    if (container) {
      container.replaceChildren();
    }
  }

  /**
   * Renders a horizontal bar chart into the given container.
   * @param {HTMLElement} container
   * @param {{ id: string, labels: string[], values: number[], datasetLabel: string }} options
   */
  renderHorizontalBar(container, { id, labels, values, datasetLabel }) {
    if (this.charts.has(id)) {
      this.charts.get(id).destroy();
      this.charts.delete(id);
    }

    container.replaceChildren();
    if (!labels.length) {
      return null;
    }

    const canvas = document.createElement('canvas');
    canvas.id = id;
    container.appendChild(canvas);

    const rowHeight = 26;
    const minHeight = 220;
    const computedHeight = Math.max(minHeight, labels.length * rowHeight + 60);
    container.style.height = `${computedHeight}px`;

    const ChartCtor = globalThis.Chart;
    if (typeof ChartCtor !== 'function') {
      return null;
    }

    const chart = new ChartCtor(canvas, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            indexAxis: 'y',
            label: datasetLabel,
            backgroundColor: 'rgba(24, 144, 255, 0.72)',
            borderColor: 'rgb(24, 144, 255)',
            borderWidth: 1,
            borderRadius: 4,
            data: values,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: true,
          },
        },
      },
    });

    this.charts.set(id, chart);
    return chart;
  }
}
